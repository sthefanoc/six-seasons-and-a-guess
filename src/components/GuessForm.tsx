import { useEffect, useId, useState, type FormEvent } from 'react';
import { CheckCircle2, Send } from 'lucide-react';
import type { DailyGameState } from '../types/game';
import { MAX_ATTEMPTS, getTotalLinesRevealed } from '../lib/gameEngine';
import { SEASONS, getDescription, getEpisodesForSeason } from '../lib/puzzleLoader';

interface GuessFormProps {
  gameState: DailyGameState;
  errorMessage: string | null;
  onClearError: () => void;
  onSubmitGuess: (season: number, episode: number, episodeTitle: string) => void;
}

export function GuessForm({
  gameState,
  errorMessage,
  onClearError,
  onSubmitGuess,
}: GuessFormProps) {
  const seasonSelectId = useId();
  const episodeSelectId = useId();
  const errorId = useId();

  // Check if a previous attempt already found the right season!
  const confirmedSeason =
    gameState.attempts.find((a) => a.seasonCorrect)?.season ?? null;

  const [selectedSeason, setSelectedSeason] = useState<number>(
    confirmedSeason ?? 1,
  );

  const episodesInSeason = getEpisodesForSeason(selectedSeason);
  const [selectedEpisode, setSelectedEpisode] = useState<number>(
    episodesInSeason[0]?.episode ?? 1,
  );

  // Lock onto confirmed season automatically when discovered
  useEffect(() => {
    if (confirmedSeason !== null) {
      setSelectedSeason(confirmedSeason);
    }
  }, [confirmedSeason]);

  // Keep selectedEpisode valid whenever season changes, preferring an unguessed episode
  useEffect(() => {
    const eps = getEpisodesForSeason(selectedSeason);
    const firstUnguessed = eps.find(
      (ep) =>
        !gameState.attempts.some(
          (a) => a.season === selectedSeason && a.episode === ep.episode,
        ),
    );
    setSelectedEpisode(firstUnguessed?.episode ?? eps[0]?.episode ?? 1);
  }, [selectedSeason, gameState.attempts]);

  if (gameState.status !== 'playing') {
    return null;
  }

  const currentAttemptNumber = gameState.attempts.length + 1;
  const sentencesUsed = getTotalLinesRevealed(gameState);

  const epMeta = episodesInSeason.find((e) => e.episode === selectedEpisode);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!epMeta) return;
    onSubmitGuess(selectedSeason, selectedEpisode, epMeta.title);
  };

  return (
    <section className="rounded-lg border-2 border-[#1b4332] bg-[#fcfbf7] p-5 shadow-md sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#d6cebc] pb-3">
        <h2
          id="guess-form-heading"
          className="font-display text-base font-bold text-[#1b4332] sm:text-lg"
        >
          Name That Episode
        </h2>
        <span className="rounded bg-[#f6d55c] px-2.5 py-0.5 text-xs font-bold text-[#4a3900]">
          Attempt {currentAttemptNumber} of {MAX_ATTEMPTS} · {sentencesUsed}{' '}
          {sentencesUsed === 1 ? 'line' : 'lines'}
        </span>
      </div>

      <form
        onSubmit={handleSubmit}
        aria-labelledby="guess-form-heading"
        className="mt-4 space-y-4"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
          {/* Season Field */}
          <div className="flex flex-col gap-1.5 sm:col-span-4">
            <label
              htmlFor={seasonSelectId}
              className="flex items-center justify-between text-xs font-bold tracking-wide text-[#1b4332] uppercase"
            >
              <span>Season</span>
              {confirmedSeason === selectedSeason && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#166534] normal-case">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Confirmed
                </span>
              )}
            </label>
            <select
              id={seasonSelectId}
              name="season"
              value={selectedSeason}
              onChange={(e) => {
                onClearError();
                setSelectedSeason(Number(e.target.value));
              }}
              className="w-full cursor-pointer rounded-md border-2 border-[#767062] bg-white px-3 py-2.5 font-semibold text-[#1e1d1a] transition hover:border-[#1b4332]"
            >
              {SEASONS.map((seasonNum) => {
                const count = getEpisodesForSeason(seasonNum).length;
                const isConfirmed = confirmedSeason === seasonNum;
                const triedWrongSeason = gameState.attempts.some(
                  (a) => a.season === seasonNum && !a.seasonCorrect,
                );
                return (
                  <option key={seasonNum} value={seasonNum}>
                    Season {seasonNum} ({count} eps)
                    {isConfirmed ? ' ✓' : triedWrongSeason ? ' ✗' : ''}
                  </option>
                );
              })}
            </select>
          </div>

          {/* Episode Field */}
          <div className="flex flex-col gap-1.5 sm:col-span-8">
            <label
              htmlFor={episodeSelectId}
              className="text-xs font-bold tracking-wide text-[#1b4332] uppercase"
            >
              Episode
            </label>
            <select
              id={episodeSelectId}
              name="episode"
              value={selectedEpisode}
              aria-invalid={errorMessage ? 'true' : undefined}
              aria-describedby={errorMessage ? errorId : undefined}
              onChange={(e) => {
                onClearError();
                setSelectedEpisode(Number(e.target.value));
              }}
              className="w-full cursor-pointer rounded-md border-2 border-[#767062] bg-white px-3 py-2.5 font-semibold text-[#1e1d1a] transition hover:border-[#1b4332]"
            >
              {episodesInSeason.map((ep) => {
                const alreadyTried = gameState.attempts.some(
                  (a) => a.season === selectedSeason && a.episode === ep.episode,
                );
                return (
                  <option key={ep.episode} value={ep.episode}>
                    Ep. {ep.episode} — {ep.title}
                    {alreadyTried ? ' (Already guessed)' : ''}
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        <div role="status" className="rounded-md border-l-4 border-[#d5aa29] bg-[#faf1cf] px-4 py-3 text-sm leading-relaxed text-[#343127]">
          {epMeta && (
            <>
              <h3 className="font-bold text-[#1b4332]">{epMeta.title}</h3>
              <p>{getDescription(epMeta.title)}</p>
            </>
          )}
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
          <span>
            Submit Guess ({currentAttemptNumber} / {MAX_ATTEMPTS})
          </span>
        </button>
      </form>
    </section>
  );
}
