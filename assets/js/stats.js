/*
 * Character sheet: RuneScape, Steam and WoW come from Supabase (refreshed every 6 h by the
 * game-stats Edge Function). now.js holds the hand-edited WoW fallback and the reading shelf.
 */
(function () {
	"use strict";
	var now = window.NOW || {};

	// Public, read-only. Row-level security only allows SELECT on game_stats.
	var HANS_URL = "https://fotbvouyrrwuoyinrryw.supabase.co";
	var HANS_KEY = "sb_publishable_RXiIRWiyUSG887AJvP5XxQ_y4seOvRe";

	function $(id) { return document.getElementById(id); }
	function mk(tag, cls, text) {
		var el = document.createElement(tag);
		if (cls) el.className = cls;
		if (text != null) el.textContent = text;
		return el;
	}
	function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }
	function num(n) { return Number(n).toLocaleString("en-GB"); }
	function ago(iso) {
		var h = Math.round((Date.now() - Date.parse(iso)) / 36e5);
		return h < 1 ? "just now" : h < 48 ? h + " h ago" : Math.round(h / 24) + " days ago";
	}
	function bigs(host, items) {
		var row = mk("div", "big");
		items.forEach(function (it) {
			if (it[0] == null) return;
			var d = mk("div");
			d.appendChild(mk("b", it[2] || null, it[0]));
			d.appendChild(mk("span", null, it[1]));
			row.appendChild(d);
		});
		if (row.childNodes.length) host.appendChild(row);
	}
	function lost(host, what) {
		clear(host);
		host.appendChild(mk("p", "upd", "Connection lost. Please wait - attempting to reestablish. (" + what + " didn't load.)"));
	}

	// ---- RuneScape ----
	function runescape(host, row) {
		var d = row.data;
		clear(host);
		$("rs-title").textContent = d.game === "rs3" ? "RuneScape" : "Old School RuneScape";
		$("rs-sub").textContent = d.player + (d.maxed ? " · " + d.maxed + " skills at 99" : "");
		bigs(host, [
			[num(d.totalLevel), "Total level"],
			[d.combat, "Combat"],
			["+" + d.monthGain, "This month", "gain"]
		]);
		var ul = mk("ul", "skills");
		d.top.forEach(function (s) {
			var li = mk("li");
			li.appendChild(mk("b", null, s.name));
			li.appendChild(document.createTextNode(s.level));
			var bar = mk("div", "bar"), fill = mk("i");
			fill.style.width = Math.min(s.level, 99) / 99 * 100 + "%";
			bar.appendChild(fill);
			li.appendChild(bar);
			ul.appendChild(li);
		});
		host.appendChild(ul);
		host.appendChild(mk("p", "upd", (d.closest
			? "Next 99: " + d.closest.name + ", " + (d.closest.xpLeft / 1e6).toFixed(1) + "M XP to go · "
			: "") + "updated " + ago(row.updated_at)));
	}

	// ---- Steam ----
	function steam(host, row) {
		var d = row.data;
		clear(host);
		if (!d.recent.length) {
			host.appendChild(mk("p", "upd", "Nothing in the last two weeks. Touching grass, apparently."));
		} else {
			var ul = mk("ul", "games");
			d.recent.forEach(function (g) {
				var li = mk("li");
				if (g.icon) {
					var img = mk("img", "art");
					img.src = g.icon; img.alt = ""; img.loading = "lazy"; img.width = 42; img.height = 42;
					li.appendChild(img);
				} else li.appendChild(mk("span", "art"));
				var t = mk("span");
				t.appendChild(mk("span", "n", g.name));
				t.appendChild(mk("br"));
				t.appendChild(mk("span", "h", g.hours2w + " h"));
				li.appendChild(t);
				ul.appendChild(li);
			});
			host.appendChild(ul);
		}
		host.appendChild(mk("p", "upd", num(d.totalHours) + " h across " + d.gameCount + " games · updated " + ago(row.updated_at)));

		// The "Playing" strip follows Steam when there's something recent.
		var dd = document.querySelector('[data-now="playing"]');
		if (dd && now.playingFromSteam && d.recent.length) {
			dd.textContent = d.recent[0].name;
			dd.appendChild(mk("span", "auto", "via Steam"));
		}
	}

	// ---- WoW: Blizzard's API when the function got it, else hand-edited in now.js ----
	function wow(row) {
		var hand = now.wow || {}, api = (row && row.data) || {}, host = $("wow-body"), w = {};
		if (!host) return;
		["level", "itemLevel", "dungeons", "spec", "guild", "lastRun", "className", "faction"].forEach(function (k) {
			w[k] = api[k] != null ? api[k] : hand[k];
		});
		var sub = $("wow-sub"), bits = [w.className, w.faction].filter(Boolean);
		if (sub && bits.length) sub.textContent = bits.join(" · ");
		clear(host);
		bigs(host, [[w.level, "Level"], [w.itemLevel, "Item level"], [w.dungeons, "Dungeons"]]);
		var dl = mk("dl", "kv"), any = false;
		[["Spec", w.spec], ["Guild", w.guild], ["Last run", w.lastRun]].forEach(function (p) {
			if (!p[1]) return;
			any = true;
			dl.appendChild(mk("dt", null, p[0]));
			dl.appendChild(mk("dd", null, p[1]));
		});
		if (any) host.appendChild(dl);
		if (!host.childNodes.length) host.appendChild(mk("p", "upd", "Freshly rolled. Stats once there are some."));
		else host.appendChild(mk("p", "upd", row ? "Updated " + ago(row.updated_at) : "Updated by hand"));
	}

	// ---- Reading shelf (now.js) ----
	function shelf() {
		var host = $("shelf-list"), books = now.shelf || [];
		if (!host) return;
		clear(host);
		if (!books.length) { host.appendChild(mk("li", "empty", "Stocking the shelf. First book coming soon.")); return; }
		books.forEach(function (b) {
			var li = mk("li", b.done ? "done" : null), div = mk("div");
			div.appendChild(mk("span", "t", b.title));
			if (b.status) div.appendChild(mk("span", "a", " · " + b.status));
			if (b.take) div.appendChild(mk("p", "take", b.take));
			li.appendChild(div);
			host.appendChild(li);
		});
	}

	wow();
	shelf();

	var rsHost = $("rs-body"), stHost = $("steam-body");
	function rsLost() { $("rs-sub").textContent = "Hiscores unreachable"; lost(rsHost, "The hiscores"); }
	if (!rsHost || !window.fetch) return;
	fetch(HANS_URL + "/rest/v1/game_stats?select=source,data,updated_at", { headers: { apikey: HANS_KEY } })
		.then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
		.then(function (rows) {
			var by = {};
			rows.forEach(function (r) { by[r.source] = r; });
			if (by.runescape) runescape(rsHost, by.runescape); else rsLost();
			if (by.steam) steam(stHost, by.steam); else lost(stHost, "Steam");
			if (by.wow) wow(by.wow);
		})
		.catch(function () { rsLost(); lost(stHost, "Steam"); });
})();
