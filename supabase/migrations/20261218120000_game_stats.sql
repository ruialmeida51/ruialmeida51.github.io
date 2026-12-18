-- Character sheet on eyther.dev: game stats fetched by the game-stats Edge Function.
-- Run once (SQL editor or `supabase db push`). Secrets are NOT in here: see README.md.

-- Latest snapshot per source ('runescape', 'steam'). Public, read-only.
create table if not exists public.game_stats (
	source     text primary key,
	data       jsonb not null,
	updated_at timestamptz not null default now()
);
alter table public.game_stats enable row level security;
drop policy if exists "game_stats are public" on public.game_stats;
create policy "game_stats are public" on public.game_stats
	for select to anon, authenticated using (true);

-- One total level per day, to work out "levels gained this month". Private: no policies,
-- so only the function (service role) can read or write it.
create table if not exists public.game_level_history (
	source      text not null,
	day         date not null,
	total_level integer not null,
	primary key (source, day)
);
alter table public.game_level_history enable row level security;

-- Refresh every 6 hours. Reads the project URL and the cron secret from Vault.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

select cron.unschedule('game-stats') where exists (select 1 from cron.job where jobname = 'game-stats');
select cron.schedule(
	'game-stats',
	'17 */6 * * *',
	$$
	select net.http_post(
		url     := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/game-stats',
		headers := jsonb_build_object(
			'Content-Type', 'application/json',
			'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'game_stats_cron_secret')
		),
		body    := '{}'::jsonb,
		timeout_milliseconds := 20000
	);
	$$
);
