# ruialmeida51.github.io

My living CV: work, side projects, and the stuff I do off the clock. Live at [eyther.dev](https://eyther.dev).

Plain HTML/CSS/JS, no build step. The only exception is `/blog`, which GitHub Pages builds with Jekyll.

- `assets/js/now.js`: the "Currently" strip, the WoW card and the reading shelf (all edited by hand)
- `assets/js/stats.js` + `supabase/`: the Character sheet. See "Character sheet" below.
- `blog/`, `_layouts/`, `_posts/`, `_drafts/`, `_config.yml`: the hand-written blog (Jekyll, built by GitHub Pages). See `WRITING.md`.
- `assets/js/season.js`: date-based seasonal themes (edit the SEASONS table, preview with `?season=halloween`). `assets/js/secrets.js`: the hidden codes and the console (edit SECRETS).
- `index.html`: all other content

## Character sheet

RuneScape and Steam stats live in the `hans` Supabase project. The `game-stats` Edge Function fetches them every 6 hours (pg_cron) and saves them to `public.game_stats`, which the page reads with the public key. WoW and the reading shelf are hand-edited in `assets/js/now.js`.

One-time setup (from the repo root, with the Supabase CLI logged in and linked to `hans`):

1. Run `supabase/migrations/20261218120000_game_stats.sql` (SQL editor, or `supabase db push`).
2. Add two Vault secrets in the SQL editor:
   `select vault.create_secret('https://fotbvouyrrwuoyinrryw.supabase.co', 'project_url');`
   `select vault.create_secret('<random string>', 'game_stats_cron_secret');`
3. Set the function's secrets (same random string for CRON_SECRET):
   `supabase secrets set CRON_SECRET=<random string> RS_PLAYER=<name> RS_GAME=osrs STEAM_API_KEY=<key> STEAM_ID=<id or custom URL name>`
4. Deploy: `supabase functions deploy game-stats --no-verify-jwt`
5. Fill it once without waiting for cron:
   `curl -X POST https://fotbvouyrrwuoyinrryw.supabase.co/functions/v1/game-stats -H "x-cron-secret: <random string>"`

Steam needs the profile's "Game details" set to Public.
