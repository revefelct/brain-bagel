# Security

## What's in place
- **Database-enforced rules.** Row Level Security is on for every table. Points are recalculated in the database, so a modified client can't award itself a score.
- **Functions** are `security definer` with an empty `search_path` and explicit `execute` grants.
- **Input limits**: length checks on every text column, score ranges per game, scores only for today, and a daily cap on game suggestions.
- **No third-party scripts.** The Supabase client is vendored in `site/vendor/`, and a Content-Security-Policy (`netlify.toml`) only allows this site and the project's Supabase host.
- **The key in the client is the publishable key**, public by design. Access is controlled by RLS, not by hiding it.
- **Tests that fail**: `npm test` in `tests/` runs 123 score-reading cases and 22 database privacy checks (including "a stranger sees only themselves" and "signed-out visitors see nothing"). CI runs them on every push.

## Known limits
- `join_group` has no throttle on wrong invite codes. Codes are 8 characters from a 31-character alphabet (~8.5e11), so guessing is impractical, but a rate limit is on the list.
- Anyone with a group code can join. Owners can remove members.
- Score sharing relies on pasted text, so players can lie about their own result. That's inherent to the format.

## Reporting a problem
Open a private security advisory on this repo.
