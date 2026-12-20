// Builds the game's dataset from the raw sources saved by scripts/fetch-sources.mjs.
//
//   node scripts/build-dataset.mjs <sources-dir>
//
// Outputs:
// - src/data/episodes.json          episode credits for all 110 episodes
// - public/data/season-N.json       { [episode]: [text, startSeconds, scene][] }
// - public/data/puzzles.json        deterministic daily schedule of packed candidates
import fs from 'node:fs';
import path from 'node:path';

const sourcesDir = process.argv[2];
if (!sourcesDir) {
  console.error('Usage: node scripts/build-dataset.mjs <sources-dir>');
  process.exit(1);
}

const projectRoot = path.resolve(import.meta.dirname, '..');
const srtDir = path.join(sourcesDir, 'srt');
const wikiDir = path.join(sourcesDir, 'wikipedia');
const SEASON_COUNT = 6;

// ---------------------------------------------------------------------------
// Episode credits from Wikipedia wikitext
// ---------------------------------------------------------------------------

function stripRefs(value) {
  return value
    .replace(/<ref[^>]*\/>/g, '')
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, '')
    .replace(/\{\{efn[^}]*\}\}/gi, '');
}

function cleanWikiText(value) {
  return stripRefs(value)
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g, '$1')
    .replace(/'''?/g, '')
    .replace(/\{\{[^}]*\}\}/g, '')
    .replace(/<br\s*\/?>/gi, ' & ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitPeople(value) {
  const cleaned = cleanWikiText(value)
    .replace(/^Story by\s*:?\s*/i, '')
    .replace(/\s*Teleplay by\s*:?\s*/gi, ' & ')
    .replace(/\s*Story by\s*:?\s*/gi, ' & ');
  return [
    ...new Set(
      cleaned
        .split(/\s*(?:&|,| and )\s*/)
        .map((name) => name.trim())
        .filter(Boolean),
    ),
  ];
}

function readTemplateField(block, field) {
  const match = block.match(new RegExp(`\\|\\s*${field}\\s*=([\\s\\S]*?)(?=\\n\\s*\\||\\n\\}\\}$)`));
  return match ? match[1].trim() : '';
}

function parseAirDate(raw) {
  const match = raw.match(/\{\{Start date\|(\d{4})\|(\d{1,2})\|(\d{1,2})/i);
  if (!match) return '';
  const [, y, m, d] = match;
  return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
}

function parseViewers(raw) {
  const value = Number.parseFloat(cleanWikiText(raw));
  return Number.isFinite(value) ? value : null;
}

function parseSeasonEpisodes(season) {
  const wikitext = fs.readFileSync(path.join(wikiDir, `season-${season}.wikitext`), 'utf8');
  const blocks = wikitext.split(/\{\{Episode list(?:\/sublist)?/).slice(1);
  const episodes = [];
  for (const rawBlock of blocks) {
    const block = rawBlock.split(/\n\}\}/)[0] + '\n}}';
    const episodeInSeason = Number(cleanWikiText(readTemplateField(block, 'EpisodeNumber2')));
    if (!Number.isInteger(episodeInSeason) || episodeInSeason < 1) continue;
    episodes.push({
      season,
      episode: episodeInSeason,
      title: cleanWikiText(readTemplateField(block, 'Title')).replace(/^"|"$/g, ''),
      director: splitPeople(readTemplateField(block, 'DirectedBy')).join(', '),
      writers: splitPeople(readTemplateField(block, 'WrittenBy')),
      airDate: parseAirDate(readTemplateField(block, 'OriginalAirDate')),
      usViewers: parseViewers(readTemplateField(block, 'Viewers')),
    });
  }
  return episodes.sort((a, b) => a.episode - b.episode);
}

// ---------------------------------------------------------------------------
// Subtitle parsing
// ---------------------------------------------------------------------------

function parseTimestamp(value) {
  const match = value.match(/(\d{2}):(\d{2}):(\d{2})[,.](\d{3})/);
  if (!match) return null;
  const [, h, m, s, ms] = match.map(Number);
  return h * 3600 + m * 60 + s + ms / 1000;
}

function parseSrt(raw) {
  const cues = [];
  for (const block of raw.replace(/\r/g, '').split(/\n{2,}/)) {
    const rows = block.split('\n').filter((row) => row.trim().length > 0);
    const timingIdx = rows.findIndex((row) => row.includes('-->'));
    if (timingIdx === -1) continue;
    const [startRaw, endRaw] = rows[timingIdx].split('-->');
    const start = parseTimestamp(startRaw);
    const end = parseTimestamp(endRaw);
    if (start === null || end === null) continue;
    cues.push({ start, end, rows: rows.slice(timingIdx + 1) });
  }
  return cues;
}

// Speaker tags ("JEFF:", "DEAN PELTON:") would give the answer away and are
// only present on a small share of cues, so they are removed entirely.
const SPEAKER_TAG = /^(?:[A-Z][A-Z0-9 .'&-]{1,30}(?: \[[^\]]*\])?|\[[^\]]*\]):\s*/;

function stripRowPrefix(row) {
  return row
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/^\s*-\s*/, '')
    .replace(SPEAKER_TAG, '')
    .trim();
}

function cleanCueText(text) {
  return text
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\[[^\]]*$/, ' ')
    .replace(/\([A-Z][A-Z ,'-]+\)/g, ' ')
    .replace(/♪[^♪]*♪?/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const SENTENCE_END = /[.!?…"”')\]]$|--$/;
const SCENE_GAP_SECONDS = 4;
const LINE_JOIN_GAP_SECONDS = 1.5;
const MAX_LINE_CHARS = 260;

function buildLines(cues) {
  const lines = [];
  let current = null;
  let scene = 0;
  let previousEnd = null;

  const flush = () => {
    if (current && current.text.length > 0) {
      lines.push([current.text, Math.round(current.start), current.scene]);
    }
    current = null;
  };

  for (const cue of cues) {
    const gap = previousEnd === null ? 0 : cue.start - previousEnd;
    if (previousEnd !== null && gap >= SCENE_GAP_SECONDS) {
      flush();
      scene += 1;
    }
    previousEnd = cue.end;

    // A cue whose rows each start with a dash holds two speakers.
    const dualSpeaker = cue.rows.length > 1 && cue.rows.every((row) => /^\s*-/.test(row));
    const startsWithSpeakerTag = cue.rows.some((row) => SPEAKER_TAG.test(row.replace(/<[^>]+>/g, '').trim()));
    const segments = dualSpeaker
      ? cue.rows.map((row) => cleanCueText(stripRowPrefix(row)))
      : [cleanCueText(cue.rows.map(stripRowPrefix).join(' '))];

    segments.forEach((text, segmentIdx) => {
      if (!text) return;
      const forceNewLine =
        dualSpeaker ||
        (segmentIdx === 0 && startsWithSpeakerTag) ||
        !current ||
        SENTENCE_END.test(current.text) ||
        gap > LINE_JOIN_GAP_SECONDS ||
        current.text.length + text.length + 1 > MAX_LINE_CHARS;

      if (forceNewLine) {
        flush();
        current = { text, start: cue.start, scene };
      } else {
        current.text = `${current.text} ${text}`;
      }
    });
  }
  flush();
  return lines;
}

// ---------------------------------------------------------------------------
// Assemble dataset
// ---------------------------------------------------------------------------

const genericFiller =
  /^(yeah|yes|no|nope|okay|ok|oh|uh|um|what|who|why|hey|hi|hello|bye|thank you|thanks|sure|right|well|hmm|huh|really|good|great|nice|wait|stop|go|come on|cool|cool cool cool)[.!?,;\s]*$/i;

const episodesMeta = [];
const seasonFiles = new Map();
const rawCandidates = [];
const missingTranscripts = [];

for (let season = 1; season <= SEASON_COUNT; season++) {
  const seasonEpisodes = parseSeasonEpisodes(season);
  seasonFiles.set(season, {});

  for (const meta of seasonEpisodes) {
    const srtPath = path.join(
      srtDir,
      `${season}${String(meta.episode).padStart(2, '0')}.srt`,
    );
    const hasTranscript = fs.existsSync(srtPath);
    const lines = hasTranscript ? buildLines(parseSrt(fs.readFileSync(srtPath, 'utf8'))) : [];
    if (!hasTranscript) missingTranscripts.push(`S${season}E${meta.episode} ${meta.title}`);

    const runtimeSeconds = lines.length > 0 ? lines[lines.length - 1][1] : 0;
    episodesMeta.push({ ...meta, lineCount: lines.length, runtimeSeconds });
    if (lines.length > 0) {
      seasonFiles.get(season)[String(meta.episode)] = lines;
    }

    // Candidate starting lines always keep >= 5 lines on each side so players can
    // add up to 5 previous or next lines in any combination.
    for (let i = 5; i < lines.length - 5; i++) {
      const [text, , sceneIdx] = lines[i];
      const words = text.split(/\s+/);
      const sameSceneNeighbors =
        (lines[i - 1][2] === sceneIdx ? 1 : 0) + (lines[i + 1][2] === sceneIdx ? 1 : 0);
      if (
        text.length >= 35 &&
        text.length <= 220 &&
        words.length >= 7 &&
        sameSceneNeighbors >= 2 &&
        !genericFiller.test(text)
      ) {
        if (i >= 10_000) throw new Error(`Line index ${i} exceeds 9999 packing limit`);
        rawCandidates.push({
          season,
          episode: meta.episode,
          packed: season * 1_000_000 + meta.episode * 10_000 + i,
        });
      }
    }
  }
}

// Deterministic mulberry32 PRNG for a reproducible daily schedule across builds.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rng = mulberry32(20090917); // Community premiere date: 2009-09-17
const shuffled = [...rawCandidates];
for (let i = shuffled.length - 1; i > 0; i--) {
  const j = Math.floor(rng() * (i + 1));
  [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
}

// Spread out consecutive days so the same episode doesn't repeat in a 10-day window
// and the same season doesn't appear 3 days in a row.
for (let i = 1; i < shuffled.length; i++) {
  const recentEpisodes = new Set();
  for (let back = Math.max(0, i - 10); back < i; back++) {
    recentEpisodes.add(`${shuffled[back].season}-${shuffled[back].episode}`);
  }
  const prevTwoSameSeason =
    i >= 2 && shuffled[i - 1].season === shuffled[i - 2].season ? shuffled[i - 1].season : null;
  const conflict = (item) =>
    recentEpisodes.has(`${item.season}-${item.episode}`) ||
    (prevTwoSameSeason !== null && item.season === prevTwoSameSeason);

  if (conflict(shuffled[i])) {
    for (let swapIdx = i + 1; swapIdx < Math.min(shuffled.length, i + 60); swapIdx++) {
      if (!conflict(shuffled[swapIdx])) {
        [shuffled[i], shuffled[swapIdx]] = [shuffled[swapIdx], shuffled[i]];
        break;
      }
    }
  }
}

const srcDataDir = path.join(projectRoot, 'src', 'data');
const publicDataDir = path.join(projectRoot, 'public', 'data');
fs.mkdirSync(srcDataDir, { recursive: true });
fs.mkdirSync(publicDataDir, { recursive: true });

fs.writeFileSync(
  path.join(srcDataDir, 'episodes.json'),
  JSON.stringify(episodesMeta, null, 2) + '\n',
);
for (const [season, epMap] of seasonFiles.entries()) {
  fs.writeFileSync(path.join(publicDataDir, `season-${season}.json`), JSON.stringify(epMap));
}
fs.writeFileSync(
  path.join(publicDataDir, 'puzzles.json'),
  JSON.stringify(shuffled.map((c) => c.packed)),
);

console.log(
  `Built ${episodesMeta.length} episodes across ${seasonFiles.size} seasons with ${shuffled.length} daily puzzle candidates.`,
);
if (missingTranscripts.length > 0) {
  console.log(`Episodes without a transcript (guessable, never scheduled): ${missingTranscripts.join('; ')}`);
}
