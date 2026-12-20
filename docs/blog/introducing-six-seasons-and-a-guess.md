# Six Seasons and a Guess: rebuilding a daily quote game for Greendale

*How we took the engine behind "That's When She Said" (our daily* The Office *quote game), moved it to Greendale Community College, and why the bonus round had to change.*

---

## The pitch

Every day, one line of *Community* dialogue shows up on the study room table. You get **three tries** to name the **season and episode**. If one line isn't enough, you can reveal up to **five neighboring lines** from the scene, but every line you add goes into your score.

When the episode round ends, you play the **Pause Point** bonus round: *at what minute does that line air?*

It's Wordle for people who still say "six seasons and a movie."

## What carried over from the original

*That's When She Said* already had the hard parts in place, and we kept all of them:

| Feature | Status |
| --- | --- |
| Deterministic daily puzzle (same line for everyone, rolls over at local midnight) | ✅ unchanged |
| Expand context with previous/next lines (max 5 extra) | ✅ unchanged |
| 3 attempts with per-attempt season/episode feedback | ✅ unchanged |
| Archive of every past day with per-date progress | ✅ renamed **Course Catalog** |
| Two independent streaks + Wordle-style share card | ✅ second streak is now **Pause Point Streak** |
| Installable PWA + ~9:00 AM Web Push reminders (Cloudflare Worker + KV) | ✅ unchanged, rebranded |
| Voluntary Ko-fi tip jar | ✅ now buys chicken fingers from the Greendale cafeteria |

The game engine, storage layer, date math, PWA and push code were already show-agnostic, so most of the port was data and copy.

## The data problem: transcripts without names

The Office version used fan transcripts that tag every line with its speaker. That's what allowed the original to show **anonymized speakers** (`SPEAKER A`, `SPEAKER B`) and run a **"Who said it?"** bonus round.

For *Community*, we looked at every source we could find:

- **The Community fandom wiki** has speaker-tagged transcripts for only **28 of 110** episodes.
- **Kaggle and other GitHub collections** have plain subtitle text, with no speakers and no timestamps.
- **Forever Dreaming** has speaker-tagged transcripts, but the site sits behind bot protection. We don't scrape around that.

The best complete source turned out to be the Netflix subtitle files collected in [`queerworm/transcripts`](https://github.com/queerworm/transcripts). They cover **109 of 110 episodes** with **accurate timestamps**, but they have no reliable speaker labels.

We didn't want to guess or make up speaker names. Instead we redesigned around what the data actually gives us: timestamps.

## The new bonus round: Pause Point

> Pick the minute the starting line begins. Land within **±1 minute** of the real subtitle timestamp to score it.

It turns out to be a fun test of how well you know an episode. Is it in the cold open? Right before the tag? Mid-paintball?

The core logic is small:

```ts
export const BONUS_TOLERANCE_MINUTES = 1;

export function getStartingLineMinute(puzzle: DailyPuzzle): number {
  return Math.floor((getStartingLine(puzzle)?.timeSeconds ?? 0) / 60);
}

export function isTimestampGuessCorrect(guessMinute: number, puzzle: DailyPuzzle): boolean {
  return Math.abs(guessMinute - getStartingLineMinute(puzzle)) <= BONUS_TOLERANCE_MINUTES;
}
```

The input is a range slider linked to a number field. The slider is quick on a phone, and the number field works well with a keyboard and screen readers. It's capped at the episode's own runtime:

```ts
export function getMaxBonusMinute(puzzle: DailyPuzzle): number {
  const lastLine = puzzle.lines[puzzle.lines.length - 1];
  const runtime = Math.max(
    puzzle.episodeMeta.runtimeSeconds,
    lastLine?.timeSeconds ?? 0,
    getStartingLine(puzzle)?.timeSeconds ?? 0,
  );
  return Math.max(1, Math.floor(runtime / 60));
}
```

Timestamps stay hidden until the bonus is answered. After that, every revealed line shows its `M:SS` mark, so you can see exactly where the scene sits in the episode.

## Turning subtitles into dialogue lines

Subtitle cues aren't sentences. A single line of dialogue is often split across two or three cues:

```
5
00:00:05,380 --> 00:00:07,675
Many of you
are halfway through

6
00:00:07,675 --> 00:00:11,178
your first week here
at Greendale, and as your dean,
```

`scripts/build-dataset.mjs` puts them back together:

1. **Clean each cue.** Remove HTML tags, sound cues (`[♪♪♪]`, `[CELL PHONE CHIMES]`, including ones split across rows) and SDH speaker tags (`PELTON:`, `JEFF:`). Those tags only appear on some lines, and they'd give the answer away.
2. **Merge fragments.** Join a cue onto the previous line when that line didn't end in sentence punctuation and the gap is under 1.5 s.
3. **Split dual-speaker cues.** When every row of a cue starts with `-`, it holds two speakers and becomes two lines.
4. **Detect scenes.** A subtitle gap of 4 s or more starts a new scene. The UI shows a "Cut to" divider when you expand across it.
5. **Keep the start time** of each merged line (rounded to the second) for Pause Point.

Each season file stores compact tuples:

```json
{ "1": [["Good morning.", 3, 0], ["Many of you are halfway through your first week here at Greendale, and as your dean, I thought I would share a few thoughts of wisdom and inspiration.", 5, 0]] }
```

Puzzle candidates use the same filters as the original. Each one needs ≥5 lines on each side, 35–220 characters, ≥7 words, the middle of a scene, and no filler ("Cool. Cool cool cool." doesn't count). That leaves **17,527 candidates** from **41,692 lines**, enough for about 48 years of daily puzzles.

The schedule is a deterministic shuffle seeded with the series premiere date. It's spread out so an episode never repeats within 10 days and no season appears three days in a row:

```js
const rng = mulberry32(20090917); // Community premiere date: 2009-09-17
```

Episode credits come from the Wikipedia season articles: title, director, writers, air date and U.S. viewers. U.S. viewers replaced the original's IMDb rating badge. Season 6 shows **"Streamed on Yahoo! Screen"**, because it never had Nielsen numbers.

One gap remains: **S2E14 "Advanced Dungeons & Dragons"** has no subtitle file. You can still pick it as a guess, but it's never scheduled as the daily line.

## Re-theming: from Scranton to Greendale

| The Office | Community |
| --- | --- |
| Interoffice memo, Memo #042 | Study Room F transcript, **Session #042** |
| Dunder Mifflin navy & paper | **Greendale green & gold** |
| Coffee-mug "BOSS" icon | **Six-pip die**, for six seasons and the Remedial Chaos Theory die roll |
| Dundie Award / HR Incident File | **Streets Ahead · Dean's List** / **The Darkest Timeline** |
| Scranton Branch Filing Cabinet | **Greendale Course Catalog** |
| Regional Manager Tip | **Abed's Tip** ("Cool. Cool cool cool.") |
| ☕📎 share header | 🎓🎲 share header, 📼 lines used, ⏱️ Pause Point |

The share card looks like this:

```
Six Seasons and a Guess #19 · Dec 19, 2026 🎓🎲 (2/3 tries)

“𝘐 𝘩𝘢𝘵𝘦𝘥 𝘧𝘪𝘯𝘥𝘪𝘯𝘨 𝘵𝘩𝘦𝘴𝘦 𝘵𝘳𝘦𝘢𝘴𝘶𝘳𝘦𝘴...”

Try 1: 📼2/6 🟥🟥
Try 2: 📼4/6 🟩🟩
Bonus (Pause Point): ⏱️🟩

https://sixseasonsandaguess.com/
```

## Reproducibility

The whole dataset can be rebuilt from scratch:

```bash
pnpm data:fetch .data-sources   # subtitles + Wikipedia wikitext
pnpm data:build .data-sources   # episodes.json, season-N.json, puzzles.json
```

## What's next

- **Speaker-aware bonus rounds** for the 28 episodes with wiki transcripts, if we can find a fair way to mix the two bonus types.
- **A custom domain.** `sixseasonsandaguess.com` is a placeholder until DNS is set up.
- **Accessibility pass on the slider**, with real screen-reader testing on iOS VoiceOver.

*Six Seasons and a Guess is an unofficial fan project and isn't affiliated with NBC, Sony Pictures Television, Yahoo! or Harmonious Claptrap.*
