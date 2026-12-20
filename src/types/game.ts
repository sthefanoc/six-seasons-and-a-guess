export interface EpisodeMeta {
  season: number;
  episode: number;
  title: string;
  director: string;
  writers: string[];
  airDate: string;
  /** Original U.S. broadcast viewers in millions (null for the Yahoo! Screen season). */
  usViewers: number | null;
  lineCount: number;
  /** Approximate runtime in seconds, taken from the last subtitle timestamp (0 when no transcript). */
  runtimeSeconds: number;
}

export interface TranscriptLine {
  lineIndex: number;
  text: string;
  /** Seconds from the start of the episode when the line begins. */
  timeSeconds: number;
  scene: number;
}

export interface DailyPuzzle {
  puzzleNumber: number;
  dateKey: string;
  season: number;
  episode: number;
  startLineIndex: number;
  episodeMeta: EpisodeMeta;
  lines: TranscriptLine[];
}

export interface GuessAttempt {
  attemptNumber: number;
  season: number;
  episode: number;
  episodeTitle: string;
  linesUsed: number;
  seasonCorrect: boolean;
  episodeCorrect: boolean;
}

export type GameStatus = 'playing' | 'won' | 'lost';

export interface DailyGameState {
  dateKey: string;
  puzzleNumber: number;
  beforeCount: number;
  afterCount: number;
  attempts: GuessAttempt[];
  status: GameStatus;
  /** Minute mark guessed in the Pause Point bonus round (null until answered). */
  bonusGuess: number | null;
  bonusCorrect: boolean | null;
  completedAt: string | null;
}

export interface CompletedGameRecord {
  puzzleNumber: number;
  won: boolean;
  attemptsUsed: number;
  linesUsed: number;
  season: number;
  episode: number;
  bonusAnswered?: boolean;
  bonusCorrect?: boolean | null;
  bonusGuess?: number | null;
}

export interface UserStats {
  gamesPlayed: number;
  gamesWon: number;
  currentStreak: number;
  maxStreak: number;
  lastCompletedDateKey: string | null;
  lastWonDateKey: string | null;
  bonusPlayed: number;
  bonusWon: number;
  timestampStreak: number;
  maxTimestampStreak: number;
  lastTimestampWonDateKey: string | null;
  attemptDistribution: {
    1: number;
    2: number;
    3: number;
    missed: number;
  };
  totalLinesUsedOnWins: number;
  history: Record<string, CompletedGameRecord>;
}
