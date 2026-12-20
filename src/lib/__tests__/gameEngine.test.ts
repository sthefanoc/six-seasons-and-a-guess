import { describe, expect, it } from 'vitest';
import type { DailyPuzzle } from '../../types/game';
import {
  BONUS_TOLERANCE_MINUTES,
  MAX_ATTEMPTS,
  MAX_EXTRA_LINES,
  SHARE_APP_URL,
  addNextLine,
  addPreviousLine,
  buildShareSummary,
  canAddNextLine,
  canAddPreviousLine,
  createInitialGameState,
  formatTimestamp,
  getExtraLinesUsed,
  getFullContextWindow,
  getMaxBonusMinute,
  getRevealedLines,
  getStartingLine,
  getStartingLineMinute,
  getTotalLinesRevealed,
  isBonusRoundPending,
  isGameFullyCompleted,
  isTimestampGuessCorrect,
  submitBonusGuess,
  submitGuess,
  toItalicText,
} from '../gameEngine';

// Starting line airs at 12:34 → minute mark 12. Runtime 21:30 → max pickable minute 21.
function createMockPuzzle(): DailyPuzzle {
  return {
    puzzleNumber: 1,
    dateKey: '2026-12-13',
    season: 3,
    episode: 4,
    startLineIndex: 5,
    episodeMeta: {
      season: 3,
      episode: 4,
      title: 'Remedial Chaos Theory',
      director: 'Jeff Melman',
      writers: ['Chris McKenna'],
      airDate: '2011-10-13',
      usViewers: 3.83,
      lineCount: 11,
      runtimeSeconds: 1290,
    },
    lines: [
      { lineIndex: 0, text: 'Line zero.', timeSeconds: 700, scene: 1 },
      { lineIndex: 1, text: 'Line one.', timeSeconds: 712, scene: 1 },
      { lineIndex: 2, text: 'Line two.', timeSeconds: 725, scene: 2 },
      { lineIndex: 3, text: 'Line three.', timeSeconds: 733, scene: 2 },
      { lineIndex: 4, text: 'Line four.', timeSeconds: 745, scene: 2 },
      {
        lineIndex: 5,
        text: 'Six seasons and a movie!',
        timeSeconds: 754,
        scene: 2,
      },
      { lineIndex: 6, text: 'Line six.', timeSeconds: 760, scene: 2 },
      { lineIndex: 7, text: 'Line seven.', timeSeconds: 768, scene: 2 },
      { lineIndex: 8, text: 'Line eight.', timeSeconds: 775, scene: 2 },
      { lineIndex: 9, text: 'Line nine.', timeSeconds: 790, scene: 2 },
      { lineIndex: 10, text: 'Line ten.', timeSeconds: 801, scene: 2 },
    ],
  };
}

describe('gameEngine', () => {
  it('starts with only the starting line revealed and no bonus round pending', () => {
    const puzzle = createMockPuzzle();
    const state = createInitialGameState(puzzle);

    expect(state).toMatchObject({
      dateKey: '2026-12-13',
      puzzleNumber: 1,
      beforeCount: 0,
      afterCount: 0,
      attempts: [],
      status: 'playing',
      bonusGuess: null,
      bonusCorrect: null,
      completedAt: null,
    });
    expect(state).not.toHaveProperty('speakerOrder');
    expect(getTotalLinesRevealed(state)).toBe(1);
    expect(getExtraLinesUsed(state)).toBe(0);
    expect(getRevealedLines(state, puzzle)).toHaveLength(1);
    expect(getRevealedLines(state, puzzle)[0].lineIndex).toBe(5);
    expect(getRevealedLines(state, puzzle)[0]).not.toHaveProperty('speaker');
    expect(getStartingLine(puzzle)?.text).toBe('Six seasons and a movie!');
    expect(isBonusRoundPending(state)).toBe(false);
    expect(isGameFullyCompleted(state)).toBe(false);
  });

  it('allows adding previous and next lines up to a maximum of 5 extra lines in transcript order', () => {
    const puzzle = createMockPuzzle();
    let state = createInitialGameState(puzzle);

    state = addPreviousLine(state, puzzle); // line 4
    state = addNextLine(state, puzzle); // line 6
    state = addNextLine(state, puzzle); // line 7
    state = addPreviousLine(state, puzzle); // line 3
    state = addNextLine(state, puzzle); // line 8

    expect(state.beforeCount + state.afterCount).toBe(MAX_EXTRA_LINES);
    expect(getTotalLinesRevealed(state)).toBe(6);
    expect(canAddPreviousLine(state, puzzle)).toBe(false);
    expect(canAddNextLine(state, puzzle)).toBe(false);
    expect(getRevealedLines(state, puzzle).map((l) => l.lineIndex)).toEqual([
      3, 4, 5, 6, 7, 8,
    ]);

    // Revealed lines remain chronologically ordered by airtime
    const times = getRevealedLines(state, puzzle).map((l) => l.timeSeconds);
    expect(times).toEqual([...times].sort((a, b) => a - b));

    // Attempting to add a 6th extra line is a no-op (same reference)
    const unchanged = addNextLine(state, puzzle);
    expect(unchanged).toBe(state);
    expect(getTotalLinesRevealed(unchanged)).toBe(6);

    // Full context window spans ±5 lines around the start
    expect(getFullContextWindow(puzzle).map((l) => l.lineIndex)).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
    ]);
  });

  it('stops revealing at transcript boundaries', () => {
    const puzzle: DailyPuzzle = { ...createMockPuzzle(), startLineIndex: 0 };
    let state = createInitialGameState(puzzle);
    expect(canAddPreviousLine(state, puzzle)).toBe(false);
    expect(addPreviousLine(state, puzzle)).toBe(state);

    const endPuzzle: DailyPuzzle = { ...createMockPuzzle(), startLineIndex: 10 };
    state = createInitialGameState(endPuzzle);
    expect(canAddNextLine(state, endPuzzle)).toBe(false);
    expect(addNextLine(state, endPuzzle)).toBe(state);
    expect(getFullContextWindow(endPuzzle).map((l) => l.lineIndex)).toEqual([
      5, 6, 7, 8, 9, 10,
    ]);
  });

  it('formats episode timestamps as M:SS and derives the Pause Point minute mark and range', () => {
    expect(formatTimestamp(0)).toBe('0:00');
    expect(formatTimestamp(9)).toBe('0:09');
    expect(formatTimestamp(754)).toBe('12:34');
    expect(formatTimestamp(754.9)).toBe('12:34');
    expect(formatTimestamp(3600)).toBe('60:00');
    expect(formatTimestamp(-12)).toBe('0:00');

    const puzzle = createMockPuzzle();
    expect(BONUS_TOLERANCE_MINUTES).toBe(1);
    expect(getStartingLineMinute(puzzle)).toBe(12);
    expect(getMaxBonusMinute(puzzle)).toBe(21);

    // Runtime metadata missing → falls back to the last transcript line
    const noRuntime: DailyPuzzle = {
      ...puzzle,
      episodeMeta: { ...puzzle.episodeMeta, runtimeSeconds: 0 },
    };
    expect(getMaxBonusMinute(noRuntime)).toBe(13);

    // Never below 1 minute, even for an empty/very short transcript
    const tiny: DailyPuzzle = {
      ...puzzle,
      startLineIndex: 0,
      episodeMeta: { ...puzzle.episodeMeta, runtimeSeconds: 0 },
      lines: [{ lineIndex: 0, text: 'Pop pop!', timeSeconds: 5, scene: 0 }],
    };
    expect(getMaxBonusMinute(tiny)).toBe(1);
    expect(getStartingLineMinute(tiny)).toBe(0);

    const empty: DailyPuzzle = { ...tiny, lines: [] };
    expect(getStartingLine(empty)).toBeUndefined();
    expect(getStartingLineMinute(empty)).toBe(0);
    expect(getMaxBonusMinute(empty)).toBe(1);
  });

  it('accepts Pause Point guesses within ±1 minute of the airing minute', () => {
    const puzzle = createMockPuzzle();
    expect(isTimestampGuessCorrect(11, puzzle)).toBe(true);
    expect(isTimestampGuessCorrect(12, puzzle)).toBe(true);
    expect(isTimestampGuessCorrect(13, puzzle)).toBe(true);
    expect(isTimestampGuessCorrect(10, puzzle)).toBe(false);
    expect(isTimestampGuessCorrect(14, puzzle)).toBe(false);
    expect(isTimestampGuessCorrect(0, puzzle)).toBe(false);
  });

  it('checks season and episode, unlocks Pause Point, and builds share summary with bonus outcome', () => {
    const puzzle = createMockPuzzle();
    let state = createInitialGameState(puzzle);

    // Cannot submit bonus guess while still playing episode round
    expect(submitBonusGuess(state, puzzle, 12).error).toMatch(/finish guessing/i);

    // Attempt 1: Wrong season (S2E4)
    const try1 = submitGuess(state, puzzle, 2, 4, 'Basic Rocket Science');
    expect(try1.error).toBeUndefined();
    expect(try1.attempt).toMatchObject({
      attemptNumber: 1,
      season: 2,
      episode: 4,
      episodeTitle: 'Basic Rocket Science',
      linesUsed: 1,
      seasonCorrect: false,
      episodeCorrect: false,
    });
    state = try1.nextState;
    expect(state.status).toBe('playing');
    expect(state.completedAt).toBeNull();

    // Add 2 extra lines before Attempt 2
    state = addPreviousLine(state, puzzle);
    state = addNextLine(state, puzzle);

    // Attempt 2: Right season (S3), wrong episode (E5)
    const try2 = submitGuess(state, puzzle, 3, 5, 'Horror Fiction in Seven Spooky Steps');
    expect(try2.attempt).toMatchObject({
      attemptNumber: 2,
      linesUsed: 3,
      seasonCorrect: true,
      episodeCorrect: false,
    });
    state = try2.nextState;
    expect(state.status).toBe('playing');

    // Duplicate guess does not consume the 3rd attempt
    const dup = submitGuess(state, puzzle, 3, 5, 'Horror Fiction in Seven Spooky Steps');
    expect(dup.error).toMatch(/already guessed Season 3, Episode 5/i);
    expect(dup.nextState.attempts).toHaveLength(2);

    // Attempt 3: Correct season and episode (S3E4)
    state = addNextLine(state, puzzle);
    const try3 = submitGuess(
      state,
      puzzle,
      3,
      4,
      'Remedial Chaos Theory',
      '2026-12-13T15:00:00.000Z',
    );
    state = try3.nextState;
    expect(state.status).toBe('won');
    expect(state.completedAt).toBe('2026-12-13T15:00:00.000Z');
    expect(state.attempts).toHaveLength(MAX_ATTEMPTS);
    expect(isBonusRoundPending(state)).toBe(true);
    expect(isGameFullyCompleted(state)).toBe(false);

    // Guessing after the episode round is over is rejected
    expect(submitGuess(state, puzzle, 1, 1, 'Pilot').error).toMatch(/already over/i);

    // Out-of-range, negative and fractional minutes do not burn the bonus guess
    for (const invalid of [22, -1, 12.5, Number.NaN]) {
      const invalidBonus = submitBonusGuess(state, puzzle, invalid);
      expect(invalidBonus.error).toBe('Pick a whole minute between 0 and 21.');
      expect(invalidBonus.nextState).toBe(state);
      expect(invalidBonus.nextState.bonusGuess).toBeNull();
    }

    // Upper bound is inclusive (but wrong here)
    expect(submitBonusGuess(state, puzzle, 21).bonusCorrect).toBe(false);

    // Valid bonus guess within tolerance (airing minute is 12)
    const validBonus = submitBonusGuess(state, puzzle, 13, '2026-12-13T15:01:00.000Z');
    expect(validBonus.error).toBeUndefined();
    expect(validBonus.bonusCorrect).toBe(true);
    state = validBonus.nextState;
    expect(state.bonusGuess).toBe(13);
    expect(state.bonusCorrect).toBe(true);
    expect(state.completedAt).toBe('2026-12-13T15:01:00.000Z');
    expect(isBonusRoundPending(state)).toBe(false);
    expect(isGameFullyCompleted(state)).toBe(true);

    // A second bonus submission is rejected
    const again = submitBonusGuess(state, puzzle, 12);
    expect(again.error).toMatch(/already been completed/i);
    expect(again.nextState).toBe(state);

    const share = buildShareSummary(state, puzzle);
    expect(share.split('\n')).toEqual([
      'Six Seasons and a Guess #1 · Dec 13, 2026 🎓🎲 (3/3 tries)',
      '',
      '“𝘚𝘪𝘹 𝘴𝘦𝘢𝘴𝘰𝘯𝘴 𝘢𝘯𝘥 𝘢 𝘮𝘰𝘷𝘪𝘦!”',
      '',
      'Try 1: 📼1/6 🟥🟥',
      'Try 2: 📼3/6 🟩🟥',
      'Try 3: 📼4/6 🟩🟩',
      'Bonus (Pause Point): ⏱️🟩',
      '',
      SHARE_APP_URL,
    ]);
    expect(SHARE_APP_URL).toBe('https://sixseasonsandaguess.com/');
  });

  it('transitions to Pause Point after 3 failed episode attempts and records a missed bonus in share text', () => {
    const puzzle = createMockPuzzle();
    let state = createInitialGameState(puzzle);

    state = submitGuess(state, puzzle, 1, 1, 'Pilot').nextState;
    state = submitGuess(state, puzzle, 2, 1, 'Anthropology 101').nextState;
    state = submitGuess(state, puzzle, 4, 1, 'History 101').nextState;

    expect(state.status).toBe('lost');
    expect(state.attempts).toHaveLength(3);
    expect(isBonusRoundPending(state)).toBe(true);

    // Two minutes off the airing minute (12) misses the ±1 tolerance
    const bonusRes = submitBonusGuess(state, puzzle, 14);
    expect(bonusRes.bonusCorrect).toBe(false);
    state = bonusRes.nextState;
    expect(state.bonusGuess).toBe(14);
    expect(isGameFullyCompleted(state)).toBe(true);

    const share = buildShareSummary(state, puzzle);
    expect(share).toContain('#1 · Dec 13, 2026');
    expect(share).toContain('(X/3 tries)');
    expect(share).toContain('\n\n“𝘚𝘪𝘹 𝘴𝘦𝘢𝘴𝘰𝘯𝘴 𝘢𝘯𝘥 𝘢 𝘮𝘰𝘷𝘪𝘦!”\n\n');
    expect(share).toContain('Bonus (Pause Point): ⏱️🟥');
    expect(share.endsWith(`\n\n${SHARE_APP_URL}`)).toBe(true);
  });

  it('accepts minute 0 as a valid Pause Point guess for a cold-open line', () => {
    const puzzle: DailyPuzzle = {
      ...createMockPuzzle(),
      startLineIndex: 0,
      lines: createMockPuzzle().lines.map((line) =>
        line.lineIndex === 0 ? { ...line, timeSeconds: 42 } : line,
      ),
    };
    let state = createInitialGameState(puzzle);
    state = submitGuess(state, puzzle, 3, 4, 'Remedial Chaos Theory').nextState;
    const res = submitBonusGuess(state, puzzle, 0);
    expect(res.error).toBeUndefined();
    expect(res.bonusCorrect).toBe(true);
    expect(res.nextState.bonusGuess).toBe(0);
    expect(isGameFullyCompleted(res.nextState)).toBe(true);
  });

  it('formats italic text cleanly and handles missing puzzle or pre-quoted starting lines in share summary', () => {
    expect(toItalicText('Cool. Cool cool cool. 100% Señor!')).toBe(
      '𝘊𝘰𝘰𝘭. 𝘊𝘰𝘰𝘭 𝘤𝘰𝘰𝘭 𝘤𝘰𝘰𝘭. 100% 𝘚𝘦ñ𝘰𝘳!',
    );

    const puzzle = createMockPuzzle();
    let state = createInitialGameState(puzzle);
    state = submitGuess(state, puzzle, 3, 4, 'Remedial Chaos Theory').nextState;
    state = submitBonusGuess(state, puzzle, 12).nextState;

    // Without puzzle (or mismatched puzzleNumber), keeps state date and omits quote line cleanly
    const withoutPuzzle = buildShareSummary(state);
    expect(withoutPuzzle.split('\n')).toEqual([
      'Six Seasons and a Guess #1 · Dec 13, 2026 🎓🎲 (1/3 tries)',
      'Try 1: 📼1/6 🟩🟩',
      'Bonus (Pause Point): ⏱️🟩',
      '',
      SHARE_APP_URL,
    ]);

    const mismatchedPuzzle = { ...puzzle, puzzleNumber: 99, dateKey: '2027-03-09' };
    expect(buildShareSummary(state, mismatchedPuzzle)).toBe(withoutPuzzle);

    // Invalid dateKey omits date suffix gracefully without crashing
    expect(
      buildShareSummary({ ...state, dateKey: '2026-02-30' }).split('\n')[0],
    ).toBe('Six Seasons and a Guess #1 🎓🎲 (1/3 tries)');

    // Before the bonus is answered, no bonus row is included
    const preBonus = submitGuess(
      createInitialGameState(puzzle),
      puzzle,
      3,
      4,
      'Remedial Chaos Theory',
    ).nextState;
    expect(buildShareSummary(preBonus, puzzle)).not.toContain('Pause Point');

    // Single outer quotes are unwrapped rather than doubled
    const singleQuotedPuzzle: DailyPuzzle = {
      ...puzzle,
      lines: puzzle.lines.map((line) =>
        line.lineIndex === puzzle.startLineIndex
          ? { ...line, text: '“Pop pop!”' }
          : line,
      ),
    };
    expect(buildShareSummary(state, singleQuotedPuzzle).split('\n')[2]).toBe(
      '“𝘗𝘰𝘱 𝘱𝘰𝘱!”',
    );

    // Multiple separate quoted phrases preserve inner quotation marks
    const multiQuotedPuzzle: DailyPuzzle = {
      ...puzzle,
      lines: puzzle.lines.map((line) =>
        line.lineIndex === puzzle.startLineIndex
          ? { ...line, text: '"Troy" and "Abed"' }
          : line,
      ),
    };
    expect(buildShareSummary(state, multiQuotedPuzzle).split('\n')[2]).toBe(
      '“"𝘛𝘳𝘰𝘺" 𝘢𝘯𝘥 "𝘈𝘣𝘦𝘥"”',
    );

    // Whitespace (including newlines from subtitles) collapses to single spaces
    const multilinePuzzle: DailyPuzzle = {
      ...puzzle,
      lines: puzzle.lines.map((line) =>
        line.lineIndex === puzzle.startLineIndex
          ? { ...line, text: '  Streets\n   ahead!  ' }
          : line,
      ),
    };
    expect(buildShareSummary(state, multilinePuzzle).split('\n')[2]).toBe(
      '“𝘚𝘵𝘳𝘦𝘦𝘵𝘴 𝘢𝘩𝘦𝘢𝘥!”',
    );
  });
});
