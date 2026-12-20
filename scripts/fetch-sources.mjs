// Downloads the raw inputs used by scripts/build-dataset.mjs into a local folder.
//
//   node scripts/fetch-sources.mjs <output-dir>
//
// - Subtitle transcripts (with timestamps) for every available Community episode,
//   from https://github.com/queerworm/transcripts (srt/community/*.srt).
// - Episode credits (title, director, writers, air date, U.S. viewers) from the
//   Wikipedia "Community season N" pages, saved as raw wikitext.
import fs from 'node:fs';
import path from 'node:path';

const outDir = process.argv[2];
if (!outDir) {
  console.error('Usage: node scripts/fetch-sources.mjs <output-dir>');
  process.exit(1);
}

const USER_AGENT = 'six-seasons-and-a-guess-dataset-builder/1.0';
const SRT_INDEX_URL =
  'https://api.github.com/repos/queerworm/transcripts/contents/srt/community';
const SRT_RAW_BASE =
  'https://raw.githubusercontent.com/queerworm/transcripts/master/srt/community';
const WIKI_API = 'https://en.wikipedia.org/w/api.php';
const SEASON_COUNT = 6;

async function fetchOk(url) {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) throw new Error(`GET ${url} failed with ${res.status}`);
  return res;
}

const srtDir = path.join(outDir, 'srt');
const wikiDir = path.join(outDir, 'wikipedia');
fs.mkdirSync(srtDir, { recursive: true });
fs.mkdirSync(wikiDir, { recursive: true });

const index = await (await fetchOk(SRT_INDEX_URL)).json();
const srtNames = index
  .map((entry) => entry.name)
  .filter((name) => /^\d{3}\.srt$/.test(name) || name === 'manifest.json');

for (const name of srtNames) {
  const body = await (await fetchOk(`${SRT_RAW_BASE}/${name}`)).text();
  fs.writeFileSync(path.join(srtDir, name), body);
}

for (let season = 1; season <= SEASON_COUNT; season++) {
  const params = new URLSearchParams({
    action: 'parse',
    page: `Community_season_${season}`,
    prop: 'wikitext',
    format: 'json',
    formatversion: '2',
  });
  const data = await (await fetchOk(`${WIKI_API}?${params}`)).json();
  fs.writeFileSync(path.join(wikiDir, `season-${season}.wikitext`), data.parse.wikitext);
}

console.log(
  `Saved ${srtNames.length} subtitle files and ${SEASON_COUNT} Wikipedia season pages to ${outDir}`,
);
