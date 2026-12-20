import {
  Archive,
  BarChart3,
  Bell,
  BellRing,
  Dices,
  Flame,
  HelpCircle,
  Timer,
} from 'lucide-react';

interface HeaderProps {
  puzzleNumber: number | null;
  activeEpisodeStreak: number;
  activeTimestampStreak: number;
  remindersEnabled?: boolean;
  onOpenArchive: () => void;
  onOpenAlerts?: () => void;
  onOpenHelp: () => void;
  onOpenStats: () => void;
}

export function Header({
  puzzleNumber,
  activeEpisodeStreak,
  activeTimestampStreak,
  remindersEnabled = false,
  onOpenArchive,
  onOpenAlerts,
  onOpenHelp,
  onOpenStats,
}: HeaderProps) {
  return (
    <header className="border-b-4 border-[#c9a227] bg-[#1b4332] text-white shadow-md">
      <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-3">
          <div
            className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded border-2 border-[#f6d55c] bg-[#0f2a1f] text-[#f6d55c] shadow-inner"
            aria-hidden="true"
          >
            <Dices className="h-5 w-5" aria-hidden="true" />
            <span className="text-[8px] leading-none font-extrabold tracking-widest">
              GCC
            </span>
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-bold tracking-[0.2em] text-[#f6d55c] uppercase">
                Greendale Community College · Study Room F
              </span>
              {puzzleNumber !== null && (
                <span className="rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-white/90">
                  SESSION #{String(puzzleNumber).padStart(3, '0')}
                </span>
              )}
            </div>
            <h1 className="font-display text-xl font-bold tracking-tight text-white sm:text-2xl">
              Six Seasons and a Guess
            </h1>
          </div>
        </div>

        <nav aria-label="Game controls" className="flex flex-wrap items-center gap-2">
          {activeEpisodeStreak > 0 && (
            <div className="inline-flex items-center gap-1 rounded-full border border-[#f6d55c]/40 bg-[#f6d55c]/15 px-2.5 py-1 text-xs font-bold text-[#f6d55c]">
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                <span className="visually-hidden">Current episode streak: </span>
                Ep {activeEpisodeStreak}
              </span>
            </div>
          )}

          {activeTimestampStreak > 0 && (
            <div className="inline-flex items-center gap-1 rounded-full border border-white/30 bg-white/15 px-2.5 py-1 text-xs font-bold text-white">
              <Timer className="h-3.5 w-3.5 text-[#f6d55c]" aria-hidden="true" />
              <span>
                <span className="visually-hidden">Current Pause Point streak: </span>
                Pause {activeTimestampStreak}
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={onOpenArchive}
            className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-md border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
          >
            <Archive className="h-4 w-4 text-[#f6d55c]" aria-hidden="true" />
            <span>Catalog</span>
          </button>

          {onOpenAlerts && (
            <button
              type="button"
              onClick={onOpenAlerts}
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-md border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
            >
              {remindersEnabled ? (
                <BellRing className="h-4 w-4 text-[#f6d55c]" aria-hidden="true" />
              ) : (
                <Bell className="h-4 w-4 text-[#f6d55c]" aria-hidden="true" />
              )}
              <span>Alerts &amp; App</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenHelp}
            className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-md border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
          >
            <HelpCircle className="h-4 w-4" aria-hidden="true" />
            <span>How to Play</span>
          </button>

          <button
            type="button"
            onClick={onOpenStats}
            className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-md border border-[#f6d55c]/50 bg-[#f6d55c] px-3 py-1.5 text-xs font-bold text-[#1b4332] transition hover:bg-[#f9e08a]"
          >
            <BarChart3 className="h-4 w-4" aria-hidden="true" />
            <span>Stats</span>
          </button>
        </nav>
      </div>
    </header>
  );
}
