import type {
  DailyGameState,
  DailyPuzzle,
  GuessAttempt,
  TranscriptLine,
} from '../types/game';
import { formatShortDate } from './dateUtils';

export const MAX_EXTRA_LINES = 5;
export const MAX_ATTEMPTS = 3;
/** A Pause Point guess counts when it lands within this many minutes of the real minute mark. */
export const BONUS_TOLERANCE_MINUTES = 1;
export const SHARE_APP_URL = 'https://sixseasonsandaguess.com/';

export function createInitialGameState(puzzle: DailyPuzzle): DailyGameState {
  return {
    dateKey: puzzle.dateKey,
    puzzleNumber: puzzle.puzzleNumber,
    beforeCount: 0,
    afterCount: 0,
    attempts: [],
    status: 'playing',
    bonusGuess: null,
    bonusCorrect: null,
    completedAt: null,
  };
}

export function isBonusRoundPending(state: DailyGameState): boolean {
  return state.status !== 'playing' && state.bonusGuess === null;
}

export function isGameFullyCompleted(state: DailyGameState): boolean {
  return state.status !== 'playing' && state.bonusGuess !== null;
}

export function getExtraLinesUsed(state: DailyGameState): number {
  return state.beforeCount + state.afterCount;
}

export function getTotalLinesRevealed(state: DailyGameState): number {
  return 1 + getExtraLinesUsed(state);
}

export function canAddPreviousLine(state: DailyGameState, puzzle: DailyPuzzle): boolean {
  return (
    state.status === 'playing' &&
    getExtraLinesUsed(state) < MAX_EXTRA_LINES &&
    puzzle.startLineIndex - state.beforeCount - 1 >= 0
  );
}

export function canAddNextLine(state: DailyGameState, puzzle: DailyPuzzle): boolean {
  return (
    state.status === 'playing' &&
    getExtraLinesUsed(state) < MAX_EXTRA_LINES &&
    puzzle.startLineIndex + state.afterCount + 1 < puzzle.lines.length
  );
}

export function addPreviousLine(state: DailyGameState, puzzle: DailyPuzzle): DailyGameState {
  if (!canAddPreviousLine(state, puzzle)) return state;
  return { ...state, beforeCount: state.beforeCount + 1 };
}

export function addNextLine(state: DailyGameState, puzzle: DailyPuzzle): DailyGameState {
  if (!canAddNextLine(state, puzzle)) return state;
  return { ...state, afterCount: state.afterCount + 1 };
}

export function getRevealedLines(state: DailyGameState, puzzle: DailyPuzzle): TranscriptLine[] {
  const start = Math.max(0, puzzle.startLineIndex - state.beforeCount);
  const end = Math.min(puzzle.lines.length - 1, puzzle.startLineIndex + state.afterCount);
  return puzzle.lines.slice(start, end + 1);
}

export function getFullContextWindow(puzzle: DailyPuzzle): TranscriptLine[] {
  const start = Math.max(0, puzzle.startLineIndex - MAX_EXTRA_LINES);
  const end = Math.min(puzzle.lines.length - 1, puzzle.startLineIndex + MAX_EXTRA_LINES);
  return puzzle.lines.slice(start, end + 1);
}

/** Formats seconds as an "M:SS" episode timestamp (e.g. 754 → "12:34"). */
export function formatTimestamp(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = String(safe % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

export function getStartingLine(puzzle: DailyPuzzle): TranscriptLine | undefined {
  return puzzle.lines[puzzle.startLineIndex];
}

/** The minute mark (0-based, floored) when the day's starting line airs. */
export function getStartingLineMinute(puzzle: DailyPuzzle): number {
  return Math.floor((getStartingLine(puzzle)?.timeSeconds ?? 0) / 60);
}

/** Highest minute a player can pick in the Pause Point round for this episode. */
export function getMaxBonusMinute(puzzle: DailyPuzzle): number {
  const lastLine = puzzle.lines[puzzle.lines.length - 1];
  const runtime = Math.max(
    puzzle.episodeMeta.runtimeSeconds,
    lastLine?.timeSeconds ?? 0,
    getStartingLine(puzzle)?.timeSeconds ?? 0,
  );
  return Math.max(1, Math.floor(runtime / 60));
}

export function isTimestampGuessCorrect(guessMinute: number, puzzle: DailyPuzzle): boolean {
  return Math.abs(guessMinute - getStartingLineMinute(puzzle)) <= BONUS_TOLERANCE_MINUTES;
}

export interface SubmitGuessResult {
  nextState: DailyGameState;
  attempt?: GuessAttempt;
  error?: string;
}

export function submitGuess(
  state: DailyGameState,
  puzzle: DailyPuzzle,
  season: number,
  episode: number,
  episodeTitle: string,
  nowIso: string = new Date().toISOString(),
): SubmitGuessResult {
  if (state.status !== 'playing') {
    return { nextState: state, error: 'This study session is already over.' };
  }
  if (state.attempts.length >= MAX_ATTEMPTS) {
    return { nextState: state, error: 'All 3 attempts have been used.' };
  }
  const duplicate = state.attempts.some((a) => a.season === season && a.episode === episode);
  if (duplicate) {
    return {
      nextState: state,
      error: `You already guessed Season ${season}, Episode ${episode}. Pick another episode!`,
    };
  }

  const seasonCorrect = season === puzzle.season;
  const episodeCorrect = seasonCorrect && episode === puzzle.episode;
  const linesUsed = getTotalLinesRevealed(state);

  const attempt: GuessAttempt = {
    attemptNumber: state.attempts.length + 1,
    season,
    episode,
    episodeTitle,
    linesUsed,
    seasonCorrect,
    episodeCorrect,
  };

  const attempts = [...state.attempts, attempt];
  const won = seasonCorrect && episodeCorrect;
  const lost = !won && attempts.length >= MAX_ATTEMPTS;
  const status = won ? 'won' : lost ? 'lost' : 'playing';

  return {
    attempt,
    nextState: {
      ...state,
      attempts,
      status,
      completedAt: status !== 'playing' ? nowIso : null,
    },
  };
}

export interface SubmitBonusGuessResult {
  nextState: DailyGameState;
  bonusCorrect?: boolean;
  error?: string;
}

export function submitBonusGuess(
  state: DailyGameState,
  puzzle: DailyPuzzle,
  guessMinute: number,
  nowIso: string = new Date().toISOString(),
): SubmitBonusGuessResult {
  if (state.status === 'playing') {
    return {
      nextState: state,
      error: 'Finish guessing the episode before entering the bonus round.',
    };
  }
  if (state.bonusGuess !== null) {
    return {
      nextState: state,
      error: 'This session’s bonus round has already been completed.',
    };
  }

  const maxMinute = getMaxBonusMinute(puzzle);
  if (!Number.isInteger(guessMinute) || guessMinute < 0 || guessMinute > maxMinute) {
    return {
      nextState: state,
      error: `Pick a whole minute between 0 and ${maxMinute}.`,
    };
  }

  const bonusCorrect = isTimestampGuessCorrect(guessMinute, puzzle);

  return {
    bonusCorrect,
    nextState: {
      ...state,
      bonusGuess: guessMinute,
      bonusCorrect,
      completedAt: nowIso,
    },
  };
}

export function toItalicText(text: string): string {
  return text.replace(/[A-Za-z]/g, (ch) => {
    const code = ch.charCodeAt(0);
    if (code >= 65 && code <= 90) {
      return String.fromCodePoint(0x1d608 + (code - 65));
    }
    return String.fromCodePoint(0x1d622 + (code - 97));
  });
}

function unwrapSingleOuterQuotes(text: string): string {
  const match = text.match(/^(?:"([^"]+)"|“([^“”]+)”)$/);
  return (match?.[1] ?? match?.[2] ?? text).trim();
}

export function buildShareSummary(state: DailyGameState, puzzle?: DailyPuzzle | null): string {
  const maxLines = 1 + MAX_EXTRA_LINES;
  const outcome =
    state.status === 'won'
      ? `${state.attempts.length}/${MAX_ATTEMPTS} tries`
      : `X/${MAX_ATTEMPTS} tries`;

  const matchingPuzzle = puzzle && puzzle.puzzleNumber === state.puzzleNumber ? puzzle : null;
  const formattedDate = formatShortDate(matchingPuzzle?.dateKey ?? state.dateKey);
  const dateLabel = formattedDate ? ` · ${formattedDate}` : '';

  const header = `Six Seasons and a Guess #${state.puzzleNumber}${dateLabel} 🎓🎲 (${outcome})`;
  const lines: string[] = [header];

  const rawStartingLine = matchingPuzzle
    ? getStartingLine(matchingPuzzle)?.text.replace(/\s+/g, ' ').trim()
    : '';
  const cleanQuote = rawStartingLine ? unwrapSingleOuterQuotes(rawStartingLine) : '';

  const resultLines = state.attempts.map((a) => {
    const seasonBox = a.seasonCorrect ? '🟩' : '🟥';
    const epBox = a.episodeCorrect ? '🟩' : '🟥';
    return `Try ${a.attemptNumber}: 📼${a.linesUsed}/${maxLines} ${seasonBox}${epBox}`;
  });

  if (state.bonusCorrect !== null) {
    const bonusBox = state.bonusCorrect ? '🟩' : '🟥';
    resultLines.push(`Bonus (Pause Point): ⏱️${bonusBox}`);
  }

  if (cleanQuote) {
    lines.push('', `“${toItalicText(cleanQuote)}”`);
    if (resultLines.length > 0) {
      lines.push('');
    }
  }

  lines.push(...resultLines, '', SHARE_APP_URL);

  return lines.join('\n');
}
