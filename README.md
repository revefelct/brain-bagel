# Brain Bagel

[![tests](https://github.com/revefelct/brain-bagel/actions/workflows/ci.yml/badge.svg)](https://github.com/revefelct/brain-bagel/actions/workflows/ci.yml)

One place to play the daily puzzle games you and your friends already love, with a leaderboard for each friend group.

**Live: [brainbagel.app](https://brainbagel.app)**

<img src="docs/games.png" width="300" alt="The Brain Bagel game list on a phone">

## The problem
Friends play Wordle, MapTap, Bandle and a dozen others, then paste scores into a group chat where nobody can tell who won. Every game scores differently: guesses, points, passer rating, strokes against par.

## What it does
- Lists the games in one mobile-first scroll and opens each one on its own site
- Reads the result a player copies from a game's Share button and logs it, even when several results are pasted together
- Turns every game's score into 0 to 100 points, so different games can share one leaderboard
- Lets each group's creator pick the 1 to 5 games that count, and each player pin a main group
- Ranks friend groups by total, average, days won, streak or best day, from today to all time
- Shows scores only to people who share a group

## How it's built
| Part | Choice |
|---|---|
| Website | Plain HTML, CSS and JavaScript, no build step, hosted on Netlify |
| Accounts and scores | Supabase (Postgres), with sign-in by emailed code or link |
| Phone app | Expo wrapper, still a prototype |

```mermaid
flowchart LR
  P["Player pastes a result"] --> R["Game reader<br/>(site/js/games.js)"]
  R --> S["Score 0-100"]
  S --> F["Database function<br/>checks who, rejects impossible scores"]
  F --> D[("Postgres + row-level security")]
  D --> L["Friend-group leaderboards"]
```

Some decisions worth a look:
- **Reading scores** (`site/js/games.js`): games can't share results with other sites, so each game has a small reader for its share text. The readers handle odd spacing, thousands separators, group chats and old results, and refuse to guess when a paste is unclear.
- **The database decides** (`supabase/schema.sql`): browsers can't write scores or points directly. Every change goes through a function that checks who is asking, rejects impossible scores and recalculates the points. Row-level security keeps the rest closed.
- **Same rules in two places**: the website and the database both calculate points, and a test compares them across every game.

I set the product direction, scoring, design and testing, and built it with AI coding tools.

## Run it
Serve the `site` folder with any web server, such as `python3 -m http.server -d site`. To use your own database, run `supabase/schema.sql` in a new Supabase project and put its address and public key in `site/js/config.js`. With both left empty, the site runs in preview and keeps scores on your device.

The page for each game (such as `site/wordle-leaderboard/`), the sitemap and `robots.txt` are written by `node tools/pages.mjs`. Run it after adding a game: the points tables come from the same code that scores the site.

Tests: `cd tests && npm install && npm test` checks the score readers and the database. `python3 tests/final.py` and `python3 tests/pages.py` run the site in a browser and need Playwright.

## Limits
Scores are self-reported. The database rejects impossible ones but can't prove a score is real.

Brain Bagel isn't affiliated with or endorsed by any of the games it links to. Their names belong to their owners, and their screenshots are left out of this repository.

Security notes and known limits are in [SECURITY.md](SECURITY.md).
