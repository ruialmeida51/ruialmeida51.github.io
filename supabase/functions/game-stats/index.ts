// game-stats: fetches RuneScape hiscores, Steam playtime and the WoW Forever character, saves them to public.game_stats.
// Called by pg_cron every 6 hours (see migrations). Deploy with --no-verify-jwt: the
// x-cron-secret header is the gate.
//
// Secrets (supabase secrets set ...):
//   CRON_SECRET     random string, same value as the Vault secret game_stats_cron_secret
//   RS_PLAYER       RuneScape display name
//   RS_GAME         "osrs" (default) or "rs3"
//   STEAM_API_KEY   from https://steamcommunity.com/dev/apikey
//   STEAM_ID        17-digit SteamID64, or the custom name from steamcommunity.com/id/<name>
//   BLIZZARD_CLIENT_ID, BLIZZARD_CLIENT_SECRET   from https://develop.battle.net (API Access)
//   WOW_CHARACTER   WoW Forever character as "name-surname", e.g. "roy-minem"
//   WOW_REGION      "eu" (default) or "us"
//   WOW_NAMESPACE   optional override, defaults to profile-forever-<region>
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by the platform.

import { createClient } from "jsr:@supabase/supabase-js@2";

const env = (k: string) => Deno.env.get(k) ?? "";
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));

const XP_99 = 13_034_431;

type Skill = { name: string; level: number; xp: number };

// RS3's hiscores have no JSON with names, only CSV in this order.
const RS3_SKILLS = [
	"Overall", "Attack", "Defence", "Strength", "Constitution", "Ranged", "Prayer", "Magic",
	"Cooking", "Woodcutting", "Fletching", "Fishing", "Firemaking", "Crafting", "Smithing",
	"Mining", "Herblore", "Agility", "Thieving", "Slayer", "Farming", "Runecrafting", "Hunter",
	"Construction", "Summoning", "Dungeoneering", "Divination", "Invention", "Archaeology", "Necromancy",
];

async function getText(url: string): Promise<string> {
	const r = await fetch(url, { headers: { "User-Agent": "eyther.dev character sheet" } });
	if (!r.ok) throw new Error(`${new URL(url).host} answered ${r.status}`);
	return r.text();
}

async function fetchSkills(player: string, game: string): Promise<Skill[]> {
	const name = encodeURIComponent(player);
	if (game === "rs3") {
		const csv = await getText(`https://secure.runescape.com/m=hiscore/index_lite.ws?player=${name}`);
		return csv.trim().split("\n").slice(0, RS3_SKILLS.length).map((line, i) => {
			const [, level, xp] = line.split(",").map(Number);
			return { name: RS3_SKILLS[i], level, xp };
		});
	}
	const json = JSON.parse(await getText(`https://secure.runescape.com/m=hiscore_oldschool/index_lite.json?player=${name}`));
	return json.skills.map((s: Skill) => ({ name: s.name, level: s.level, xp: s.xp }));
}

// Unranked skills come back as -1.
const clean = (s: Skill): Skill => ({ name: s.name, level: Math.max(s.level, 1), xp: Math.max(s.xp, 0) });

function osrsCombat(lv: Record<string, number>): number {
	const g = (k: string, d = 1) => lv[k] ?? d;
	const base = 0.25 * (g("Defence") + g("Hitpoints", 10) + Math.floor(g("Prayer") / 2));
	const melee = 0.325 * (g("Attack") + g("Strength"));
	const ranged = 0.325 * Math.floor(1.5 * g("Ranged"));
	const magic = 0.325 * Math.floor(1.5 * g("Magic"));
	return Math.floor(base + Math.max(melee, ranged, magic));
}

async function monthGain(source: string, total: number): Promise<number> {
	const today = new Date().toISOString().slice(0, 10);
	const monthStart = today.slice(0, 8) + "01";
	await db.from("game_level_history").upsert({ source, day: today, total_level: total });
	// Baseline: the last snapshot before this month, else the first one in it.
	const before = await db.from("game_level_history").select("total_level")
		.eq("source", source).lt("day", monthStart).order("day", { ascending: false }).limit(1);
	const first = await db.from("game_level_history").select("total_level")
		.eq("source", source).gte("day", monthStart).order("day", { ascending: true }).limit(1);
	const base = before.data?.[0]?.total_level ?? first.data?.[0]?.total_level ?? total;
	return Math.max(total - base, 0);
}

async function runescape() {
	const player = env("RS_PLAYER");
	const game = env("RS_GAME") === "rs3" ? "rs3" : "osrs";
	const all = (await fetchSkills(player, game)).map(clean);
	const overall = all.find((s) => s.name === "Overall")!;
	const skills = all.filter((s) => s.name !== "Overall");
	const lv = Object.fromEntries(skills.map((s) => [s.name, s.level]));

	const top = [...skills].sort((a, b) => b.xp - a.xp).slice(0, 6);
	const closest = skills.filter((s) => s.level < 99 && s.xp > 0)
		.sort((a, b) => a.xp - b.xp).pop(); // most XP among the ones still under 99

	return {
		game,
		player,
		totalLevel: overall.level,
		totalXp: overall.xp,
		combat: game === "osrs" ? osrsCombat(lv) : null,
		monthGain: await monthGain("runescape", overall.level),
		maxed: skills.filter((s) => s.level >= 99).length,
		top,
		closest: closest ? { name: closest.name, xpLeft: XP_99 - closest.xp } : null,
	};
}

async function steam() {
	const key = env("STEAM_API_KEY");
	let id = env("STEAM_ID");
	const api = "https://api.steampowered.com";
	if (!/^\d{17}$/.test(id)) {
		const v = JSON.parse(await getText(`${api}/ISteamUser/ResolveVanityURL/v1/?key=${key}&vanityurl=${encodeURIComponent(id)}`));
		if (v.response?.success !== 1) throw new Error("Steam couldn't resolve STEAM_ID");
		id = v.response.steamid;
	}
	const recent = JSON.parse(await getText(`${api}/IPlayerService/GetRecentlyPlayedGames/v1/?key=${key}&steamid=${id}&count=3`));
	const owned = JSON.parse(await getText(`${api}/IPlayerService/GetOwnedGames/v1/?key=${key}&steamid=${id}&include_played_free_games=1`));
	const games = (recent.response?.games ?? []).map((g: any) => ({
		name: g.name,
		hours2w: Math.round(g.playtime_2weeks / 6) / 10,
		icon: g.img_icon_url
			? `https://media.steampowered.com/steamcommunity/public/images/apps/${g.appid}/${g.img_icon_url}.jpg`
			: null,
	}));
	const ownedGames = owned.response?.games ?? [];
	return {
		recent: games,
		gameCount: owned.response?.game_count ?? ownedGames.length,
		totalHours: Math.round(ownedGames.reduce((n: number, g: any) => n + g.playtime_forever, 0) / 60),
	};
}

async function wow() {
	const region = env("WOW_REGION") || "eu";
	const namespace = env("WOW_NAMESPACE") || `profile-forever-${region}`;
	const basic = btoa(`${env("BLIZZARD_CLIENT_ID")}:${env("BLIZZARD_CLIENT_SECRET")}`);
	const t = await fetch("https://oauth.battle.net/token", {
		method: "POST",
		headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" },
		body: "grant_type=client_credentials",
	});
	if (!t.ok) throw new Error(`Battle.net login answered ${t.status}`);
	const token = (await t.json()).access_token;
	const slug = encodeURIComponent(env("WOW_CHARACTER").toLowerCase().trim().replace(/\s+/g, "-"));
	const r = await fetch(`https://${region}.api.blizzard.com/profile/wow/character/${slug}?namespace=${namespace}&locale=en_GB`, {
		headers: { Authorization: `Bearer ${token}` },
	});
	if (!r.ok) throw new Error(`Blizzard answered ${r.status} for ${slug} in ${namespace}`);
	const c = await r.json();
	return {
		name: c.name ?? null,
		level: c.level ?? null,
		itemLevel: c.equipped_item_level ?? c.average_item_level ?? null,
		className: c.character_class?.name ?? null,
		race: c.race?.name ?? null,
		faction: c.faction?.name ?? null,
		spec: c.active_spec?.name ?? null,
		guild: c.guild?.name ?? null,
	};
}

Deno.serve(async (req) => {
	if (!env("CRON_SECRET") || req.headers.get("x-cron-secret") !== env("CRON_SECRET")) {
		return new Response("Nope.", { status: 401 });
	}
	// Each source saves on its own, so one being down doesn't blank the other.
	const jobs: Record<string, () => Promise<unknown>> = {};
	if (env("RS_PLAYER")) jobs.runescape = runescape;
	if (env("STEAM_API_KEY") && env("STEAM_ID")) jobs.steam = steam;
	if (env("BLIZZARD_CLIENT_ID") && env("BLIZZARD_CLIENT_SECRET") && env("WOW_CHARACTER")) jobs.wow = wow;

	const result: Record<string, string> = {};
	for (const [source, job] of Object.entries(jobs)) {
		try {
			const data = await job();
			const { error } = await db.from("game_stats").upsert({ source, data, updated_at: new Date().toISOString() });
			result[source] = error ? `save failed: ${error.message}` : "ok";
		} catch (e) {
			result[source] = `fetch failed: ${(e as Error).message}`;
		}
	}
	return Response.json(result);
});
