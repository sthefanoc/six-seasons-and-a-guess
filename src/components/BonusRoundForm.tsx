import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Award, Clock, FileWarning, Send, Sparkles } from 'lucide-react';
import type { DailyGameState, DailyPuzzle } from '../types/game';
import {
  BONUS_TOLERANCE_MINUTES,
  MAX_ATTEMPTS,
  getMaxBonusMinute,
  getStartingLine,
  isBonusRoundPending,
} from '../lib/gameEngine';

interface BonusRoundFormProps {
  puzzle: DailyPuzzle;
  gameState: DailyGameState;
  errorMessage: string | null;
  onClearError: () => void;
  onSubmitBonusGuess: (guessMinute: number) => void;
}

export function BonusRoundForm({
  puzzle,
  gameState,
  errorMessage,
  onClearError,
  onSubmitBonusGuess,
}: BonusRoundFormProps) {
  const headingId = useId();
  const sliderId = useId();
  const numberId = useId();
  const hintId = useId();
  const errorId = useId();

  const maxMinute = getMaxBonusMinute(puzzle);
  const [minute, setMinute] = useState(() => Math.floor(maxMinute / 2));
  // Raw text of the number field, so players can clear it before typing a new minute.
  const [minuteDraft, setMinuteDraft] = useState(() => String(Math.floor(maxMinute / 2)));

  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const numberRef = useRef<HTMLInputElement | null>(null);
  const prevStatusRef = useRef(gameState.status);

  // Route focus to the bonus round heading when moving on from the episode round
  useEffect(() => {
    const wasPlaying = prevStatusRef.current === 'playing';
    prevStatusRef.current = gameState.status;
    if (wasPlaying && isBonusRoundPending(gameState)) {
      headingRef.current?.focus();
    }
  }, [gameState]);

  // Route focus back to the input when validation reports an error
  useEffect(() => {
    if (errorMessage) {
      numberRef.current?.focus();
    }
  }, [errorMessage]);

  if (!isBonusRoundPending(gameState)) {
    return null;
  }

  const wonEpisode = gameState.status === 'won';
  const startingLine = getStartingLine(puzzle);

  const updateMinute = (raw: string) => {
    onClearError();
    setMinuteDraft(raw);
    const parsed = Number.parseInt(raw, 10);
    if (Number.isNaN(parsed)) return;
    const clamped = Math.min(maxMinute, Math.max(0, parsed));
    setMinute(clamped);
    if (clamped !== parsed) setMinuteDraft(String(clamped));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmitBonusGuess(minute);
  };

  return (
    <section className="rounded-lg border-2 border-[#c9a227] bg-[#fcfbf7] shadow-md">
      {/* Episode Round Result Strip */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs font-bold sm:px-6 ${
          wonEpisode
            ? 'border-b border-[#c9a227]/40 bg-[#1b4332] text-white'
            : 'border-b border-[#991b1b]/25 bg-[#fee2e2] text-[#7f1d1d]'
        }`}
      >
        <div className="flex items-center gap-2">
          {wonEpisode ? (
            <Award className="h-4 w-4 shrink-0 text-[#f6d55c]" aria-hidden="true" />
          ) : (
            <FileWarning className="h-4 w-4 shrink-0 text-[#991b1b]" aria-hidden="true" />
          )}
          <span>
            {wonEpisode
              ? `Streets ahead! Solved in ${gameState.attempts.length}/${MAX_ATTEMPTS} tries`
              : `Darkest timeline (0/${MAX_ATTEMPTS} tries)`}
          </span>
        </div>
        <span className={wonEpisode ? 'text-[#f6d55c]' : 'text-[#991b1b]'}>
          S{puzzle.season}E{puzzle.episode}: &ldquo;{puzzle.episodeMeta.title}&rdquo;
        </span>
      </div>

      <div className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#d6cebc] pb-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded bg-[#f6d55c] px-2 py-0.5 text-[11px] font-extrabold tracking-wider text-[#4a3900] uppercase">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              Bonus Round
            </span>
            <h2
              ref={headingRef}
              id={headingId}
              tabIndex={-1}
              className="font-display text-base font-bold text-[#1b4332] outline-none sm:text-lg"
            >
              Pause Point: when does this line air?
            </h2>
          </div>
          <span className="text-xs font-semibold text-[#5c584f]">
            1 bonus attempt · ±{BONUS_TOLERANCE_MINUTES} min counts
          </span>
        </div>

        {startingLine && (
          <div className="mt-4 rounded-md border border-[#d4b23c] bg-[#f6d55c]/30 p-3.5">
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded bg-[#1b4332] px-2 py-0.5 text-[11px] font-bold tracking-wider text-white uppercase">
                <Clock className="h-3 w-3" aria-hidden="true" />
                ?:??
              </span>
              <span className="text-[11px] font-bold tracking-wider text-[#4a3900] uppercase">
                Daily Starting Line
              </span>
            </div>
            <p className="font-script text-sm leading-relaxed text-[#1e1d1a] sm:text-[15px]">
              &ldquo;{startingLine.text}&rdquo;
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit} aria-labelledby={headingId} className="mt-4 space-y-4">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={numberId}
              className="text-xs font-bold tracking-wide text-[#1b4332] uppercase"
            >
              Minute mark
            </label>
            <span id={hintId} className="text-xs text-[#5c584f]">
              This episode runs about {maxMinute} minutes. Pick the minute the starting
              line begins (0 is the cold open).
            </span>

            <div className="flex items-center gap-3">
              <input
                id={sliderId}
                type="range"
                min={0}
                max={maxMinute}
                step={1}
                value={minute}
                aria-label="Minute mark slider"
                aria-valuetext={`Minute ${minute}`}
                onChange={(e) => updateMinute(e.target.value)}
                className="h-2 flex-1 cursor-pointer accent-[#1b4332]"
              />
              <input
                ref={numberRef}
                id={numberId}
                name="minute"
                type="number"
                inputMode="numeric"
                min={0}
                max={maxMinute}
                step={1}
                value={minuteDraft}
                onBlur={() => setMinuteDraft(String(minute))}
                aria-invalid={errorMessage ? 'true' : undefined}
                aria-describedby={errorMessage ? `${hintId} ${errorId}` : hintId}
                onChange={(e) => updateMinute(e.target.value)}
                className="min-h-12 w-20 rounded-md border-2 border-[#767062] bg-white px-2 text-center font-bold text-[#1e1d1a] tabular-nums transition hover:border-[#1b4332]"
              />
            </div>
            <div
              className="flex justify-between text-[11px] font-semibold text-[#7a7365] tabular-nums"
              aria-hidden="true"
            >
              <span>0:00</span>
              <span>{Math.floor(maxMinute / 2)}:00</span>
              <span>{maxMinute}:00</span>
            </div>
          </div>

          {errorMessage && (
            <p
              id={errorId}
              role="status"
              aria-live="polite"
              className="rounded-md border border-[#991b1b]/30 bg-[#fee2e2] px-3.5 py-2.5 text-xs font-semibold text-[#991b1b]"
            >
              {errorMessage}
            </p>
          )}

          <button
            type="submit"
            className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-[#1b4332] px-5 py-3 text-sm font-bold tracking-wide text-white uppercase shadow-sm transition hover:bg-[#2d6a4f]"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>Lock In Minute {minute}</span>
          </button>
        </form>
      </div>
    </section>
  );
}
