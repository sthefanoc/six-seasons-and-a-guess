import { useState } from 'react';
import { ChevronDown, ChevronUp, Clock, Eye, Film, GraduationCap } from 'lucide-react';
import type { DailyGameState, DailyPuzzle, TranscriptLine } from '../types/game';
import { formatDisplayDate } from '../lib/dateUtils';
import {
  MAX_ATTEMPTS,
  MAX_EXTRA_LINES,
  canAddNextLine,
  canAddPreviousLine,
  formatTimestamp,
  getExtraLinesUsed,
  getFullContextWindow,
  getRevealedLines,
  getTotalLinesRevealed,
  isBonusRoundPending,
  isGameFullyCompleted,
} from '../lib/gameEngine';

interface TranscriptCardProps {
  puzzle: DailyPuzzle;
  gameState: DailyGameState;
  onAddPrevious: () => void;
  onAddNext: () => void;
}

export function TranscriptCard({
  puzzle,
  gameState,
  onAddPrevious,
  onAddNext,
}: TranscriptCardProps) {
  const [showFullSceneAfterEnd, setShowFullSceneAfterEnd] = useState(false);

  const isEpisodeOver = gameState.status !== 'playing';
  const isBonusPending = isBonusRoundPending(gameState);
  const isFullyCompleted = isGameFullyCompleted(gameState);
  const extraUsed = getExtraLinesUsed(gameState);
  const extraRemaining = MAX_EXTRA_LINES - extraUsed;
  const totalRevealed = getTotalLinesRevealed(gameState);
  const attemptsLeft = MAX_ATTEMPTS - gameState.attempts.length;

  const allowPrev = canAddPreviousLine(gameState, puzzle);
  const allowNext = canAddNextLine(gameState, puzzle);

  const displayedLines: TranscriptLine[] =
    isFullyCompleted && showFullSceneAfterEnd
      ? getFullContextWindow(puzzle)
      : getRevealedLines(gameState, puzzle);

  return (
    <section className="paper-sheet relative rounded-lg border border-[#c8bfaa] p-5 sm:p-7">
      {/* Decorative Greendale mortarboard pin */}
      <div
        className="pointer-events-none absolute -top-3 right-6 flex h-8 w-8 items-center justify-center rounded-full border border-[#c8bfaa] bg-[#fcfbf7] text-[#1b4332] shadow-sm"
        aria-hidden="true"
      >
        <GraduationCap className="h-4 w-4 -rotate-12" aria-hidden="true" />
      </div>

      {/* Study Session Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-dashed border-[#c8bfaa] pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-[#5c584f] uppercase">
            <Film className="h-3.5 w-3.5 text-[#1b4332]" aria-hidden="true" />
            <span>
              Study Room F Transcript · {formatDisplayDate(puzzle.dateKey)}
            </span>
          </div>
          <h2
            id="transcript-card-heading"
            className="font-display mt-1 text-lg font-bold text-[#1b4332] sm:text-xl"
          >
            Identify the Season &amp; Episode
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="rounded-md border border-[#c8bfaa] bg-[#f4efe3] px-2.5 py-1.5 text-xs font-semibold text-[#1e1d1a]">
            <span>Lines shown: </span>
            <strong className="font-bold text-[#1b4332]">
              {totalRevealed} / {1 + MAX_EXTRA_LINES}
            </strong>
          </div>
          {!isEpisodeOver && (
            <div className="rounded-md border border-[#1b4332]/20 bg-[#1b4332]/8 px-2.5 py-1.5 text-xs font-semibold text-[#1b4332]">
              <span>Attempts left: </span>
              <strong className="font-bold">
                {attemptsLeft} / {MAX_ATTEMPTS}
              </strong>
            </div>
          )}
        </div>
      </div>

      {/* Extra Lines Budget Bar */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#5c584f]">
        <span>
          {isFullyCompleted
            ? 'Timestamps unlocked! Review the scene below:'
            : isBonusPending
              ? 'Bonus Round active! Guess the minute the highlighted line airs to unlock the timestamps.'
              : `Subtitles only — no names, no timestamps. Extra lines remaining: ${extraRemaining} of ${MAX_EXTRA_LINES}.`}
        </span>
        <div
          className="flex items-center gap-1.5"
          aria-label={`${extraUsed} of ${MAX_EXTRA_LINES} extra lines added`}
        >
          {Array.from({ length: MAX_EXTRA_LINES }).map((_, idx) => (
            <span
              key={idx}
              className={`h-2.5 w-2.5 rounded-full border ${
                idx < extraUsed
                  ? 'border-[#1b4332] bg-[#1b4332]'
                  : 'border-[#b7ad96] bg-transparent'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Add Previous Line Control */}
      {!isEpisodeOver && (
        <div className="mt-4">
          <button
            type="button"
            onClick={onAddPrevious}
            disabled={!allowPrev}
            className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-[#1b4332]/45 bg-[#f5f0e4] px-4 py-2 text-xs font-bold tracking-wide text-[#1b4332] uppercase transition hover:border-[#1b4332] hover:bg-[#ebe3d0] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
            <span>
              {extraRemaining > 0
                ? `Add Previous Line (${extraRemaining} extra left)`
                : 'Maximum 5 Extra Lines Reached'}
            </span>
          </button>
        </div>
      )}

      {/* Dialogue Lines */}
      <ol
        role="list"
        aria-label="Episode dialogue lines"
        className="mt-4 space-y-3"
      >
        {displayedLines.map((line, idx) => {
          const prevLine = idx > 0 ? displayedLines[idx - 1] : null;
          const crossedScene = prevLine !== null && prevLine.scene !== line.scene;
          const isStart = line.lineIndex === puzzle.startLineIndex;

          return (
            <li key={line.lineIndex} className="animate-line-reveal">
              {crossedScene && (
                <div
                  className="my-2.5 flex items-center gap-3 text-[11px] font-bold tracking-[0.18em] text-[#7a7365] uppercase"
                  aria-label="Scene break"
                >
                  <span className="h-px flex-1 bg-[#d6cebc]" />
                  <span>Cut to</span>
                  <span className="h-px flex-1 bg-[#d6cebc]" />
                </div>
              )}

              <div
                className={`rounded-md border p-3.5 transition ${
                  isStart
                    ? 'border-[#d4b23c] bg-[#f6d55c]/35 shadow-xs'
                    : 'border-[#dfd8c8] bg-white/80'
                }`}
              >
                {(isStart || isFullyCompleted) && (
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    {isFullyCompleted ? (
                      <span className="inline-flex items-center gap-1 rounded border border-[#1b4332] bg-[#1b4332] px-2 py-0.5 text-[11px] font-bold tracking-wider text-white tabular-nums">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        <span className="visually-hidden">Airs at </span>
                        {formatTimestamp(line.timeSeconds)}
                      </span>
                    ) : (
                      <span />
                    )}
                    {isStart && (
                      <span className="rounded bg-[#f6d55c] px-2 py-0.5 text-[10px] font-extrabold tracking-wider text-[#4a3900] uppercase">
                        Daily Starting Line
                      </span>
                    )}
                  </div>
                )}
                <p className="font-script text-[15px] leading-relaxed text-[#1e1d1a] sm:text-base">
                  &ldquo;{line.text}&rdquo;
                </p>
              </div>
            </li>
          );
        })}
      </ol>

      {/* Add Next Line Control (while playing) OR Full Scene Toggle (when fully completed) */}
      {!isEpisodeOver ? (
        <div className="mt-4">
          <button
            type="button"
            onClick={onAddNext}
            disabled={!allowNext}
            className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-[#1b4332]/45 bg-[#f5f0e4] px-4 py-2 text-xs font-bold tracking-wide text-[#1b4332] uppercase transition hover:border-[#1b4332] hover:bg-[#ebe3d0] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
            <span>
              {extraRemaining > 0
                ? `Add Next Line (${extraRemaining} extra left)`
                : 'Maximum 5 Extra Lines Reached'}
            </span>
          </button>
        </div>
      ) : isFullyCompleted ? (
        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={() => setShowFullSceneAfterEnd((prev) => !prev)}
            aria-pressed={showFullSceneAfterEnd}
            className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-md border border-[#1b4332]/30 bg-[#f4efe3] px-3 py-1.5 text-xs font-bold text-[#1b4332] transition hover:bg-[#e7dfd0]"
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {showFullSceneAfterEnd
                ? `Show Only My ${totalRevealed} Used Line${totalRevealed === 1 ? '' : 's'}`
                : 'Reveal All 11 Surrounding Scene Lines'}
            </span>
          </button>
        </div>
      ) : null}
    </section>
  );
}
