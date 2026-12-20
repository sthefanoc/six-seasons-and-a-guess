# Six Seasons and a Guess

A daily *Community* dialogue guessing game inspired by Wordle. One line from Greendale lands on the study room table each day; name the season and episode in three tries. Six seasons and a guess.

## Gameplay Rules

- **One Daily Line:** Everyone gets the same line of dialogue, drawn from all 6 seasons (110 episodes) of *Community*.
- **Expand the Scene:** Stuck on one line? Reveal the **previous line** or **next line** from the episode, up to **5 extra lines** (6 lines total).
- **Subtitles Only:** Lines are shown the way subtitles show them: no character names and no timestamps, so you have to know the show, not the cast list.
- **3 Attempts:** On each attempt, pick both the **Season** and **Episode**. Every attempt logs how many lines you used and whether you got the **correct season** and **correct episode**.
- **Bonus Round ("Pause Point"):** After solving the episode or using all 3 attempts, guess the **minute** the starting line airs. Landing within **±1 minute** of the real subtitle timestamp scores the bonus.
- **Episode Report Card, Dual Streaks & Shareable Report:** After the bonus round you see the line timestamps, the episode credits (title, air date, director, writers, U.S. viewers), separate **Episode Streak** and **Pause Point Streak** trackers, and a Wordle-style shareable report. The report includes the puzzle date, the italicized starting line, the bonus outcome and an app link. It uses the native share sheet on mobile and falls back to the clipboard.
- **Course Catalog (Dec 1, 2026 – Present):** Browse past study sessions, or step backward and forward day by day, to play any previous puzzle back to Session `#001` (`2026-12-01`). Progress is saved per date and streaks are tracked in calendar order.
- **Installable PWA & ~9:00 AM Daily Reminders:** Install *Six Seasons and a Guess* to your home screen or desktop dock (`manifest.webmanifest` + offline-capable service worker) and opt into a ~9:00 AM local-time Web Push notification when each day's session opens.

## Tech Stack

- **React 19 + TypeScript + Vite**
- **Tailwind CSS v4**
- **Cloudflare Workers (Web Push RFC 8291/8292 + Cron Triggers + KV)**
- **Vitest + React Testing Library**
- Lazy-loaded per-season transcript bundles (`public/data/season-1.json` – `season-6.json`) with 17,527 filtered daily puzzle candidates

## Local Development

```bash
pnpm install
pnpm dev
```

## Scripts

- `pnpm dev`: start the local Vite dev server
- `pnpm test`: run unit and UI integration tests
- `pnpm typecheck`: run TypeScript type checking
- `pnpm build`: typecheck and create the production static bundle in `dist/`
- `pnpm data:fetch <dir>`: download the raw subtitle and episode-credit sources into `<dir>`
- `pnpm data:build <dir>`: rebuild `src/data/episodes.json` and `public/data/*.json` from `<dir>`
- `pnpm icons:generate`: regenerate PWA and notification PNG icons in `public/icons/`
- `pnpm push:generate-vapid`: generate a P-256 VAPID keypair for Cloudflare Web Push

## Rebuilding the Dataset

```bash
pnpm data:fetch .data-sources
pnpm data:build .data-sources
```

The build step merges subtitle cues into full lines and strips sound cues (`[♪♪♪]`) and SDH speaker tags (`JEFF:`). It keeps each line's start time (for the Pause Point round) and groups lines into scenes by subtitle gaps. Starting-line candidates must:

- have at least 5 lines on each side
- be 35–220 characters and at least 7 words long
- sit in the middle of a scene
- not be filler such as "Cool. Cool cool cool."

The daily order is a deterministic shuffle seeded with the series premiere date (`20090917`). It is spread out so the same episode never repeats within 10 days and no season appears 3 days in a row.

*Advanced Dungeons & Dragons* (S2E14) has no subtitle file in the source. You can still guess it, but it is never scheduled as a daily puzzle.

## Cloudflare Web Push Setup (~9:00 AM Daily Reminders)

1. Generate VAPID keys:
   ```bash
   pnpm push:generate-vapid
   ```
2. Create a Cloudflare KV namespace for push subscriptions and add its ID to `wrangler.jsonc` under `kv_namespaces` (`binding: "PUSH_SUBSCRIPTIONS"`).
3. Store the VAPID secrets on your Cloudflare Worker:
   ```bash
   npx wrangler secret put VAPID_PUBLIC_KEY
   npx wrangler secret put VAPID_PRIVATE_KEY
   ```
4. Deploy the static bundle and scheduled Worker. The `*/30 * * * *` cron checks each subscriber's IANA timezone and sends one notification per day during their 9:00 AM local hour:
   ```bash
   pnpm build && npx wrangler deploy
   ```

## Dataset Attribution

- Dialogue and timestamps adapted from the Netflix subtitle files collected in [`queerworm/transcripts`](https://github.com/queerworm/transcripts).
- Episode titles, air dates, directors, writers and U.S. viewership from the Wikipedia *Community* season articles ([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)).

*Six Seasons and a Guess* is an unofficial fan project. It is not affiliated with or endorsed by NBC, Sony Pictures Television, Yahoo!, or Harmonious Claptrap. *Community* and all related dialogue belong to their respective owners.
