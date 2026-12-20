import { beforeEach, describe, expect, it } from 'vitest';
import type { DailyPuzzle } from '../../types/game';
import {
  addNextLine,
  createInitialGameState,
  submitBonusGuess,
  submitGuess,
} from '../gameEngine';
import {
  createEmptyStats,
  getArchivePuzzleStatus,
  getEffectiveTimestampStreak,
  getEffectiveEpisodeStreak,
  loadAllPuzzleStates,
  loadDailyState,
  loadUserStats,
  reconcileScheduleMigration,
  recordCompletedGame,
  saveDailyState,
  saveUserStats,
} from '../storage';

function makePuzzle(dateKey: string, puzzleNumber: number): DailyPuzzle {
  return {
    puzzleNumber,
    dateKey,
    season: 2,
    episode: 1,
    startLineIndex: 1,
    episodeMeta: {
      season: 2,
      episode: 1,
      title: 'Anthropology 101',
      director: 'Joe Russo',
      writers: ['Dan Harmon'],
      airDate: '2010-09-23',
      usViewers: 5.01,
      lineCount: 3,
      runtimeSeconds: 1290,
    },
    // Starting line airs at 10:05 → Pause Point minute 10 (±1 accepted, max minute 21)
    lines: [
      { lineIndex: 0, text: 'Before quote.', timeSeconds: 598, scene: 0 },
      { lineIndex: 1, text: 'Pop pop!', timeSeconds: 605, scene: 0 },
      { lineIndex: 2, text: 'After quote.', timeSeconds: 611, scene: 0 },
    ],
  };
}

const CORRECT_MINUTE = 10;
const WRONG_MINUTE = 3;

describe('storage & independent streaks', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('persists and reloads multiple puzzle dates independently and migrates legacy single-day state', () => {
    // Seed legacy single-day key for Session #1 (Dec 01)
    const legacyPuzzle = makePuzzle('2026-12-01', 1);
    const legacyState = addNextLine(
      createInitialGameState(legacyPuzzle),
      legacyPuzzle,
    );
    window.localStorage.setItem(
      'sixseasons.dailyState.v1',
      JSON.stringify(legacyState),
    );

    // Save Dec 14's state without overwriting Dec 01
    const todayPuzzle = makePuzzle('2026-12-14', 14);
    let todayState = createInitialGameState(todayPuzzle);
    todayState = submitGuess(
      todayState,
      todayPuzzle,
      2,
      1,
      'Anthropology 101',
    ).nextState;
    saveDailyState(todayState);

    // Save an in-progress Dec 06 state as well
    const dec06Puzzle = makePuzzle('2026-12-06', 6);
    const dec06State = submitGuess(
      createInitialGameState(dec06Puzzle),
      dec06Puzzle,
      1,
      1,
      'Pilot',
    ).nextState;
    saveDailyState(dec06State);

    expect(loadDailyState('2026-12-01')?.afterCount).toBe(1);
    expect(loadDailyState('2026-12-14')?.status).toBe('won');
    expect(loadDailyState('2026-12-06')?.attempts).toHaveLength(1);
    expect(loadDailyState('2026-12-09')).toBeNull();
    expect(Object.keys(loadAllPuzzleStates()).sort()).toEqual([
      '2026-12-01',
      '2026-12-06',
      '2026-12-14',
    ]);
  });

  it('tracks episode streak and Pause Point streak independently and idempotently across days', () => {
    let stats = createEmptyStats();

    // Day 1 (2026-12-13): Win episode on 1st try, MISS Pause Point bonus
    const p1 = makePuzzle('2026-12-13', 13);
    let s1 = submitGuess(
      createInitialGameState(p1),
      p1,
      2,
      1,
      'Anthropology 101',
    ).nextState;
    // Record right after episode win (before bonus)
    stats = recordCompletedGame(stats, s1, p1);
    expect(stats.gamesPlayed).toBe(1);
    expect(stats.currentStreak).toBe(1);
    expect(stats.bonusPlayed).toBe(0);
    expect(stats.timestampStreak).toBe(0);

    // Now complete bonus round (missed: guessed minute 3 instead of minute 10)
    s1 = submitBonusGuess(s1, p1, WRONG_MINUTE).nextState;
    stats = recordCompletedGame(stats, s1, p1);
    // Recording again is idempotent
    stats = recordCompletedGame(stats, s1, p1);

    expect(stats.gamesPlayed).toBe(1);
    expect(stats.gamesWon).toBe(1);
    expect(stats.currentStreak).toBe(1);
    expect(stats.bonusPlayed).toBe(1);
    expect(stats.bonusWon).toBe(0);
    expect(stats.timestampStreak).toBe(0);

    // Day 2 (2026-12-14): LOSE episode (3 wrong tries), WIN Pause Point bonus!
    const p2 = makePuzzle('2026-12-14', 14);
    let s2 = createInitialGameState(p2);
    s2 = submitGuess(s2, p2, 1, 1, 'Pilot').nextState;
    s2 = submitGuess(s2, p2, 1, 2, 'Spanish 101').nextState;
    s2 = submitGuess(s2, p2, 1, 3, 'Introduction to Film').nextState;
    stats = recordCompletedGame(stats, s2, p2);

    s2 = submitBonusGuess(s2, p2, CORRECT_MINUTE).nextState;
    stats = recordCompletedGame(stats, s2, p2);

    expect(stats.gamesPlayed).toBe(2);
    expect(stats.gamesWon).toBe(1);
    expect(stats.currentStreak).toBe(0); // Episode streak reset
    expect(stats.maxStreak).toBe(1);
    expect(stats.bonusPlayed).toBe(2);
    expect(stats.bonusWon).toBe(1);
    expect(stats.timestampStreak).toBe(1); // Pause Point streak started!
    expect(stats.maxTimestampStreak).toBe(1);

    // Day 3 (2026-12-15): WIN episode on 2nd try AND WIN Pause Point bonus!
    const p3 = makePuzzle('2026-12-15', 15);
    let s3 = createInitialGameState(p3);
    s3 = submitGuess(s3, p3, 1, 1, 'Pilot').nextState;
    s3 = addNextLine(s3, p3);
    s3 = submitGuess(s3, p3, 2, 1, 'Anthropology 101').nextState;
    // One minute late still lands inside the ±1 minute Pause Point window
    s3 = submitBonusGuess(s3, p3, CORRECT_MINUTE + 1).nextState;
    expect(s3.bonusCorrect).toBe(true);
    stats = recordCompletedGame(stats, s3, p3);
    expect(stats.history['2026-12-15']?.bonusGuess).toBe(CORRECT_MINUTE + 1);

    expect(stats.gamesPlayed).toBe(3);
    expect(stats.gamesWon).toBe(2);
    expect(stats.currentStreak).toBe(1); // Episode streak restarted at 1
    expect(stats.maxStreak).toBe(1);
    expect(stats.timestampStreak).toBe(2); // Pause Point streak grew to 2!
    expect(stats.maxTimestampStreak).toBe(2);

    saveUserStats(stats);
    const reloaded = loadUserStats();
    expect(getEffectiveEpisodeStreak(reloaded, '2026-12-16')).toBe(1);
    expect(getEffectiveTimestampStreak(reloaded, '2026-12-16')).toBe(2);
    // Skipping a full day expires both effective streaks
    expect(getEffectiveEpisodeStreak(reloaded, '2026-12-17')).toBe(0);
    expect(getEffectiveTimestampStreak(reloaded, '2026-12-17')).toBe(0);
  });

  it('computes streaks chronologically when solving archived puzzles out of order without wiping today’s active streak', () => {
    let stats = createEmptyStats();

    // 1. Solve today (Dec 14, #14) first -> active streak = 1
    const dec14 = makePuzzle('2026-12-14', 14);
    let s14 = submitGuess(
      createInitialGameState(dec14),
      dec14,
      2,
      1,
      'Anthropology 101',
    ).nextState;
    s14 = submitBonusGuess(s14, dec14, CORRECT_MINUTE).nextState;
    stats = recordCompletedGame(stats, s14, dec14);
    expect(getEffectiveEpisodeStreak(stats, '2026-12-14')).toBe(1);
    expect(getEffectiveTimestampStreak(stats, '2026-12-14')).toBe(1);

    // 2. Solve Dec 01 (#1) and LOSE both episode and bonus -> today's active streak remains 1!
    const dec01 = makePuzzle('2026-12-01', 1);
    let s01 = createInitialGameState(dec01);
    s01 = submitGuess(s01, dec01, 1, 1, 'Pilot').nextState;
    s01 = submitGuess(s01, dec01, 1, 2, 'Spanish 101').nextState;
    s01 = submitGuess(s01, dec01, 1, 3, 'Introduction to Film').nextState;
    s01 = submitBonusGuess(s01, dec01, WRONG_MINUTE).nextState;
    stats = recordCompletedGame(stats, s01, dec01);

    expect(stats.gamesPlayed).toBe(2);
    expect(getEffectiveEpisodeStreak(stats, '2026-12-14')).toBe(1);
    expect(getEffectiveTimestampStreak(stats, '2026-12-14')).toBe(1);

    // 3. Solve Dec 12 (#12), then bridge the gap by solving Dec 13 (#13) -> streak becomes 3!
    const dec12 = makePuzzle('2026-12-12', 12);
    let s12 = submitGuess(
      createInitialGameState(dec12),
      dec12,
      2,
      1,
      'Anthropology 101',
    ).nextState;
    s12 = submitBonusGuess(s12, dec12, CORRECT_MINUTE).nextState;
    stats = recordCompletedGame(stats, s12, dec12);
    expect(getEffectiveEpisodeStreak(stats, '2026-12-14')).toBe(1);

    const dec13 = makePuzzle('2026-12-13', 13);
    let s13 = submitGuess(
      createInitialGameState(dec13),
      dec13,
      2,
      1,
      'Anthropology 101',
    ).nextState;
    s13 = submitBonusGuess(s13, dec13, CORRECT_MINUTE).nextState;
    stats = recordCompletedGame(stats, s13, dec13);

    expect(getEffectiveEpisodeStreak(stats, '2026-12-14')).toBe(3);
    expect(getEffectiveTimestampStreak(stats, '2026-12-14')).toBe(3);
    expect(stats.maxStreak).toBe(3);
    expect(stats.maxTimestampStreak).toBe(3);
  });

  it('resolves archive puzzle statuses and ignores stale pre-epoch-shift puzzleNumber entries', () => {
    const staleStats = createEmptyStats();
    staleStats.history['2026-12-14'] = {
      puzzleNumber: 348, // Stale number from an earlier Jan 01 epoch recorded on Dec 14
      won: true,
      attemptsUsed: 1,
      linesUsed: 1,
      season: 3,
      episode: 4,
      bonusAnswered: true,
      bonusCorrect: true,
      bonusGuess: 12,
    };

    expect(getArchivePuzzleStatus('2026-12-14', 14, staleStats, {})).toBe(
      'unsolved',
    );
    // A matching history record is reported directly
    expect(getArchivePuzzleStatus('2026-12-14', 348, staleStats, {})).toBe('won');

    const p14 = makePuzzle('2026-12-14', 14);
    // A fresh, untouched state falls through to history/unsolved
    expect(
      getArchivePuzzleStatus('2026-12-14', 14, staleStats, {
        '2026-12-14': createInitialGameState(p14),
      }),
    ).toBe('unsolved');

    const inProgress = addNextLine(createInitialGameState(p14), p14);
    expect(
      getArchivePuzzleStatus('2026-12-14', 14, staleStats, {
        '2026-12-14': inProgress,
      }),
    ).toBe('in_progress');

    const bonusPending = submitGuess(
      inProgress,
      p14,
      2,
      1,
      'Anthropology 101',
    ).nextState;
    expect(
      getArchivePuzzleStatus('2026-12-14', 14, staleStats, {
        '2026-12-14': bonusPending,
      }),
    ).toBe('bonus_pending');

    const completed = submitBonusGuess(bonusPending, p14, CORRECT_MINUTE).nextState;
    const updatedStats = recordCompletedGame(staleStats, completed, p14);
    expect(updatedStats.history['2026-12-14']?.puzzleNumber).toBe(14);
    expect(updatedStats.history['2026-12-14']?.bonusGuess).toBe(CORRECT_MINUTE);
    expect(
      getArchivePuzzleStatus('2026-12-14', 14, updatedStats, {
        '2026-12-14': completed,
      }),
    ).toBe('won');

    // Lost + bonus answered resolves to 'lost'; history with unanswered bonus is 'bonus_pending'
    const lostStats = createEmptyStats();
    lostStats.history['2026-12-10'] = {
      puzzleNumber: 10,
      won: false,
      attemptsUsed: 3,
      linesUsed: 6,
      season: 3,
      episode: 4,
      bonusAnswered: true,
      bonusCorrect: false,
      bonusGuess: 2,
    };
    lostStats.history['2026-12-11'] = {
      puzzleNumber: 11,
      won: true,
      attemptsUsed: 2,
      linesUsed: 3,
      season: 3,
      episode: 4,
      bonusAnswered: false,
      bonusCorrect: null,
      bonusGuess: null,
    };
    expect(getArchivePuzzleStatus('2026-12-10', 10, lostStats, {})).toBe('lost');
    expect(getArchivePuzzleStatus('2026-12-11', 11, lostStats, {})).toBe(
      'bonus_pending',
    );
  });

  it('normalizes saved states with legacy character bonus guesses and ignores malformed storage', () => {
    const puzzle = makePuzzle('2026-12-05', 5);
    let state = createInitialGameState(puzzle);
    state = submitGuess(state, puzzle, 2, 1, 'Anthropology 101').nextState;
    // Simulate a legacy save where bonusGuess was a character name string
    window.localStorage.setItem(
      'sixseasons.puzzleStates.v1',
      JSON.stringify({
        '2026-12-05': { ...state, bonusGuess: 'Abed', bonusCorrect: true },
        // Mismatched key/dateKey entries are dropped
        '2026-12-06': { ...state, dateKey: '2026-12-07' },
        // Structurally invalid entries are dropped
        '2026-12-08': { dateKey: '2026-12-08' },
      }),
    );

    const loaded = loadAllPuzzleStates();
    expect(Object.keys(loaded)).toEqual(['2026-12-05']);
    expect(loaded['2026-12-05']?.bonusGuess).toBeNull();
    expect(loaded['2026-12-05']?.status).toBe('won');

    window.localStorage.setItem('sixseasons.puzzleStates.v1', '{not json');
    window.localStorage.setItem('sixseasons.userStats.v1', '{not json');
    expect(loadAllPuzzleStates()).toEqual({});
    expect(loadUserStats()).toEqual(createEmptyStats());

    // Stats are persisted under the sixseasons namespace with merged defaults
    window.localStorage.setItem(
      'sixseasons.userStats.v1',
      JSON.stringify({ gamesPlayed: 4, attemptDistribution: { 1: 2 } }),
    );
    const merged = loadUserStats();
    expect(merged.gamesPlayed).toBe(4);
    expect(merged.timestampStreak).toBe(0);
    expect(merged.lastTimestampWonDateKey).toBeNull();
    expect(merged.attemptDistribution).toEqual({ 1: 2, 2: 0, 3: 0, missed: 0 });
    expect(merged.history).toEqual({});
  });

  it('migrates progress and history saved under an earlier Jan 01 epoch onto the Dec 01, 2026 schedule', () => {
    const oldJan01Puzzle = makePuzzle('2026-01-01', 1);
    let oldJan01State = submitGuess(
      createInitialGameState(oldJan01Puzzle),
      oldJan01Puzzle,
      2,
      1,
      'Anthropology 101',
    ).nextState;
    oldJan01State = submitBonusGuess(
      oldJan01State,
      oldJan01Puzzle,
      CORRECT_MINUTE,
    ).nextState;
    saveDailyState(oldJan01State);

    const oldJan13Puzzle = makePuzzle('2026-01-13', 13);
    let oldJan13State = submitGuess(
      createInitialGameState(oldJan13Puzzle),
      oldJan13Puzzle,
      2,
      1,
      'Anthropology 101',
    ).nextState;
    oldJan13State = submitBonusGuess(
      oldJan13State,
      oldJan13Puzzle,
      CORRECT_MINUTE,
    ).nextState;
    saveDailyState(oldJan13State);

    // Also seed a lower-progress legacy single-day entry for Session #1 to ensure completed state wins
    window.localStorage.setItem(
      'sixseasons.dailyState.v1',
      JSON.stringify(createInitialGameState(makePuzzle('2026-01-13', 1))),
    );

    let oldStats = recordCompletedGame(
      createEmptyStats(),
      oldJan01State,
      oldJan01Puzzle,
    );
    oldStats = recordCompletedGame(oldStats, oldJan13State, oldJan13Puzzle);
    saveUserStats(oldStats);

    const { states, stats } = reconcileScheduleMigration();
    expect(states['2026-01-01']).toBeUndefined();
    expect(states['2026-01-13']).toBeUndefined();
    expect(states['2026-12-01']?.puzzleNumber).toBe(1);
    expect(states['2026-12-01']?.dateKey).toBe('2026-12-01');
    expect(states['2026-12-01']?.bonusCorrect).toBe(true);
    expect(states['2026-12-01']?.bonusGuess).toBe(CORRECT_MINUTE);
    expect(states['2026-12-13']?.puzzleNumber).toBe(13);
    expect(states['2026-12-13']?.dateKey).toBe('2026-12-13');
    expect(stats.history['2026-01-01']).toBeUndefined();
    expect(stats.history['2026-01-13']).toBeUndefined();
    expect(stats.history['2026-12-01']?.puzzleNumber).toBe(1);
    expect(stats.history['2026-12-13']?.puzzleNumber).toBe(13);
    expect(stats.gamesPlayed).toBe(2);
    expect(stats.bonusWon).toBe(2);
    expect(getEffectiveEpisodeStreak(stats, '2026-12-19')).toBe(0);
    expect(getEffectiveEpisodeStreak(stats, '2026-12-14')).toBe(1);
    expect(getEffectiveTimestampStreak(stats, '2026-12-14')).toBe(1);

    // Migration persisted: legacy key cleared and a second pass is a no-op
    expect(window.localStorage.getItem('sixseasons.dailyState.v1')).toBeNull();
    expect(Object.keys(loadAllPuzzleStates()).sort()).toEqual([
      '2026-12-01',
      '2026-12-13',
    ]);
    const second = reconcileScheduleMigration();
    expect(Object.keys(second.states).sort()).toEqual(['2026-12-01', '2026-12-13']);
    expect(second.stats.gamesPlayed).toBe(2);
  });
});
