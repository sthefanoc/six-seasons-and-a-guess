import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DailyPuzzle } from '../types/game';
import * as dateUtils from '../lib/dateUtils';
import * as puzzleLoader from '../lib/puzzleLoader';
import App from '../App';

const TODAY_DATE_KEY = '2026-12-19'; // Study Session #19 (epoch Dec 01, 2026)
const STARTING_LINE = 'Six seasons and a movie!';
const ITALIC_STARTING_LINE = '“𝘚𝘪𝘹 𝘴𝘦𝘢𝘴𝘰𝘯𝘴 𝘢𝘯𝘥 𝘢 𝘮𝘰𝘷𝘪𝘦!”';

// Starting line airs at 12:34 → Pause Point minute 12 (±1). Runtime 21:11 → slider max 21, default 10.
const mockTodayPuzzle: DailyPuzzle = {
  puzzleNumber: 19,
  dateKey: TODAY_DATE_KEY,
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
    usViewers: 3.78,
    lineCount: 11,
    runtimeSeconds: 1271,
  },
  lines: [
    { lineIndex: 0, text: 'Line zero.', timeSeconds: 700, scene: 1 },
    { lineIndex: 1, text: 'Line one.', timeSeconds: 712, scene: 1 },
    { lineIndex: 2, text: 'Line two.', timeSeconds: 725, scene: 1 },
    { lineIndex: 3, text: 'Line three.', timeSeconds: 733, scene: 1 },
    {
      lineIndex: 4,
      text: 'I’m gonna go get the door.',
      timeSeconds: 745,
      scene: 1,
    },
    { lineIndex: 5, text: STARTING_LINE, timeSeconds: 754, scene: 1 },
    { lineIndex: 6, text: 'Troy and Abed in the morning!', timeSeconds: 760, scene: 1 },
    { lineIndex: 7, text: 'Cool. Cool cool cool.', timeSeconds: 768, scene: 1 },
    { lineIndex: 8, text: 'Pop pop!', timeSeconds: 775, scene: 2 },
    { lineIndex: 9, text: 'This is the darkest timeline.', timeSeconds: 790, scene: 2 },
    { lineIndex: 10, text: 'Line ten.', timeSeconds: 801, scene: 2 },
  ],
};

// Session #001 (Dec 01, 2026): starting line airs at 1:35 → minute 1.
const mockDec01Puzzle: DailyPuzzle = {
  puzzleNumber: 1,
  dateKey: '2026-12-01',
  season: 2,
  episode: 1,
  startLineIndex: 1,
  episodeMeta: {
    season: 2,
    episode: 1,
    title: 'Anthropology 101',
    director: 'Joe Russo',
    writers: ['Chris McKenna'],
    airDate: '2010-09-23',
    usViewers: 5,
    lineCount: 3,
    runtimeSeconds: 1209,
  },
  lines: [
    { lineIndex: 0, text: 'Welcome back, students!', timeSeconds: 80, scene: 1 },
    {
      lineIndex: 1,
      text: 'Welcome to your sophomore year at Greendale!',
      timeSeconds: 95,
      scene: 1,
    },
    { lineIndex: 2, text: 'Best year of community college.', timeSeconds: 101, scene: 1 },
  ],
};

function makeDatedPuzzle(dateKey: string): DailyPuzzle {
  if (dateKey === '2026-12-01') return mockDec01Puzzle;
  const puzzleNumber = dateUtils.getPuzzleNumberForDate(dateKey);
  return {
    ...mockTodayPuzzle,
    dateKey,
    puzzleNumber,
  };
}

async function waitForStartingLine() {
  await waitFor(() => {
    expect(screen.getByText(new RegExp(STARTING_LINE, 'i'))).toBeInTheDocument();
  });
}

function getMinuteInput(): HTMLInputElement {
  return screen.getByRole('spinbutton', { name: /^minute mark$/i });
}

async function lockInMinute(user: UserEvent, minute: number) {
  const input = await screen.findByRole('spinbutton', { name: /^minute mark$/i });
  // Clearing the field must stick, so a fresh minute can be typed from scratch
  await user.clear(input);
  expect(input).toHaveValue(null);
  await user.type(input, String(minute));
  expect(input).toHaveValue(minute);
  await user.click(
    screen.getByRole('button', { name: new RegExp(`^lock in minute ${minute}$`, 'i') }),
  );
}

async function guessEpisode(user: UserEvent, season: number, episode: number) {
  await user.selectOptions(screen.getByLabelText(/season/i), String(season));
  await user.selectOptions(screen.getByLabelText(/^episode$/i), String(episode));
  await user.click(screen.getByRole('button', { name: /submit guess/i }));
}

function getDialogueList(): HTMLElement {
  return screen.getByRole('list', { name: /episode dialogue lines/i });
}

describe('App full daily flow with Pause Point bonus round & study session archive', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
    vi.spyOn(dateUtils, 'getLocalDateKey').mockReturnValue(TODAY_DATE_KEY);
    vi.spyOn(puzzleLoader, 'fetchDailyPuzzle').mockImplementation(
      async (dateKey: string) => makeDatedPuzzle(dateKey),
    );
  });

  it('keeps timestamps hidden until Pause Point is answered, tracks separate streaks, and shares the bonus result', async () => {
    const user = userEvent.setup();
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    render(<App />);
    await waitForStartingLine();

    // Branded header and session number
    expect(
      screen.getByRole('heading', { level: 1, name: /six seasons and a guess/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('SESSION #019')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /name that episode/i }),
    ).toBeInTheDocument();

    // Subtitle-only transcript: no speaker badges and no timestamps during gameplay
    expect(screen.queryByText(/Speaker A/)).not.toBeInTheDocument();
    expect(
      within(getDialogueList()).queryByText(/^\d+:\d{2}$/),
    ).not.toBeInTheDocument();
    expect(screen.getByText('Lines shown:')).toBeInTheDocument();
    expect(screen.getByText('1 / 6')).toBeInTheDocument();

    // Expand 1 previous line & 1 next line -> 3 lines shown
    await user.click(screen.getByRole('button', { name: /add previous line/i }));
    await user.click(screen.getByRole('button', { name: /add next line/i }));

    expect(screen.getByText(/I’m gonna go get the door/i)).toBeInTheDocument();
    expect(screen.getByText(/Troy and Abed in the morning!/i)).toBeInTheDocument();
    expect(screen.getByText('3 / 6')).toBeInTheDocument();
    expect(within(getDialogueList()).getAllByRole('listitem')).toHaveLength(3);
    expect(
      within(getDialogueList()).queryByText(/^\d+:\d{2}$/),
    ).not.toBeInTheDocument();

    // Attempt 1: Season 3 (correct), Episode 1 (Biology 101 - wrong)
    await guessEpisode(user, 3, 1);

    expect(screen.getByText('3 lines used')).toBeInTheDocument();
    expect(screen.getByText('Correct Season')).toBeInTheDocument();
    expect(screen.getByText('Wrong Ep.')).toBeInTheDocument();
    expect(screen.getByText(/Ep\. 1: Biology 101/)).toBeInTheDocument();

    // Attempt 2: Season 3 (still selected & confirmed!), Episode 4 (Remedial Chaos Theory - correct!)
    expect(screen.getByLabelText(/season/i)).toHaveValue('3');
    expect(screen.getByText(/Model UN showdown/)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(/^episode$/i), '4');
    expect(screen.queryByText(/Model UN showdown/)).toBeNull();
    expect(screen.getByText(/who gets the pizza/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /submit guess/i }));

    // Pause Point bonus round now appears BEFORE revealing timestamps or the report card
    const bonusHeading = await screen.findByRole('heading', {
      name: /pause point: when does this line air\?/i,
    });
    expect(bonusHeading).toHaveFocus();
    expect(screen.getByText(/Streets ahead! Solved in 2\/3 tries/i)).toBeInTheDocument();
    expect(screen.getByText('1 bonus attempt · ±1 min counts')).toBeInTheDocument();
    expect(screen.getByText('?:??')).toBeInTheDocument();
    expect(
      screen.getByText(/This episode runs about 21 minutes/i),
    ).toBeInTheDocument();

    // Neither the episode report card nor the line timestamps are spoiled yet
    expect(screen.queryByText('Jeff Melman')).not.toBeInTheDocument();
    expect(
      within(getDialogueList()).queryByText(/^\d+:\d{2}$/),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/Bonus Round active! Guess the minute the highlighted line airs/i),
    ).toBeInTheDocument();

    // Minute picker: slider + number input labelled "Minute mark", default to the midpoint
    const slider = screen.getByRole('slider', { name: /minute mark slider/i });
    expect(slider).toHaveAttribute('min', '0');
    expect(slider).toHaveAttribute('max', '21');
    expect(slider).toHaveValue('10');
    expect(getMinuteInput()).toHaveValue(10);
    expect(screen.getByText('0:00')).toBeInTheDocument();
    expect(screen.getByText('10:00')).toBeInTheDocument();
    expect(screen.getByText('21:00')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /^lock in minute 10$/i }),
    ).toBeInTheDocument();

    // Moving the slider keeps the number input and submit label in sync
    fireEvent.change(slider, { target: { value: '15' } });
    expect(getMinuteInput()).toHaveValue(15);
    expect(slider).toHaveAttribute('aria-valuetext', 'Minute 15');

    // Typed values above the runtime are clamped to the max minute
    await user.tripleClick(getMinuteInput());
    await user.keyboard('99');
    expect(getMinuteInput()).toHaveValue(21);
    expect(
      screen.getByRole('button', { name: /^lock in minute 21$/i }),
    ).toBeInTheDocument();

    // Lock in minute 13 (one minute off the real 12:34 → still counts)
    await lockInMinute(user, 13);

    expect(await screen.findByText(/who gets the pizza/)).toBeInTheDocument();
    // Complete Episode Report Card, timestamps, dual streaks & share button revealed!
    await waitFor(() => {
      expect(
        screen.getByText(/Season 3, Episode 4: “Remedial Chaos Theory”/i),
      ).toBeInTheDocument();
    });

    expect(screen.getByText('Streets Ahead · Dean’s List')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Pause Point nailed! You picked minute 13; the line airs at 12:34.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('+1 Pause Point Streak')).toBeInTheDocument();
    expect(screen.getByText('Jeff Melman')).toBeInTheDocument();
    expect(screen.getByText('Chris McKenna')).toBeInTheDocument();
    expect(screen.getByText('October 13, 2011')).toBeInTheDocument();
    expect(screen.getByText('3.78M U.S. viewers')).toBeInTheDocument();
    expect(screen.getByText('12:34 (3 / 6 lines revealed)')).toBeInTheDocument();

    // Timestamps now unlocked in the transcript (M:SS)
    const dialogue = within(getDialogueList());
    expect(dialogue.getByText('12:25')).toBeInTheDocument();
    expect(dialogue.getByText('12:34')).toBeInTheDocument();
    expect(dialogue.getByText('12:40')).toBeInTheDocument();
    expect(screen.getByText(/Timestamps unlocked!/i)).toBeInTheDocument();

    // Full scene toggle reveals all 11 surrounding lines and back
    await user.click(
      screen.getByRole('button', { name: /reveal all 11 surrounding scene lines/i }),
    );
    expect(within(getDialogueList()).getAllByRole('listitem')).toHaveLength(11);
    expect(screen.getByText(/This is the darkest timeline\./i)).toBeInTheDocument();
    expect(screen.getByLabelText('Scene break')).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: /show only my 3 used lines/i }),
    );
    expect(within(getDialogueList()).getAllByRole('listitem')).toHaveLength(3);

    // Separate Episode Streak & Pause Point Streak fields displayed
    expect(screen.getByText('Episode Streak')).toBeInTheDocument();
    expect(screen.getByText('Pause Point Streak')).toBeInTheDocument();
    expect(screen.getByText('Pause Point Win %')).toBeInTheDocument();
    expect(screen.getByTestId('episode-streak-value')).toHaveTextContent('1');
    expect(screen.getByTestId('timestamp-streak-value')).toHaveTextContent('1');
    expect(screen.getByText('Ep 1')).toBeInTheDocument();
    expect(screen.getByText('Pause 1')).toBeInTheDocument();

    // Shareable report includes date, blank-line-wrapped italic starting line, Pause Point outcome, and app link
    await user.click(screen.getByRole('button', { name: /share results/i }));
    expect(writeTextMock).toHaveBeenCalledTimes(1);
    const sharedText = String(writeTextMock.mock.calls[0]?.[0] ?? '');
    expect(sharedText.split('\n')).toEqual([
      'Six Seasons and a Guess #19 · Dec 19, 2026 🎓🎲 (2/3 tries)',
      '',
      ITALIC_STARTING_LINE,
      '',
      'Try 1: 📼3/6 🟩🟥',
      'Try 2: 📼3/6 🟩🟩',
      'Bonus (Pause Point): ⏱️🟩',
      '',
      'https://sixseasonsandaguess.com/',
    ]);

    // Header Stats modal also shares the full formatted report with app link
    await user.click(screen.getByRole('button', { name: /^stats$/i }));
    expect(
      screen.getByRole('heading', { name: /your greendale stats/i }),
    ).toBeInTheDocument();
    const modalShareButtons = screen.getAllByRole('button', {
      name: /share results|copied report/i,
    });
    await user.click(modalShareButtons[modalShareButtons.length - 1]);
    expect(writeTextMock).toHaveBeenCalledTimes(2);
    const modalSharedText = String(writeTextMock.mock.calls[1]?.[0] ?? '');
    expect(modalSharedText).toBe(sharedText);
  });

  it('opens the native mobile share sheet via navigator.share on mobile devices instead of copying to clipboard', async () => {
    const user = userEvent.setup();
    const originalUserAgent = navigator.userAgent;
    const shareMock = vi.fn().mockResolvedValue(undefined);
    const writeTextMock = vi.fn().mockResolvedValue(undefined);

    Object.defineProperty(navigator, 'userAgent', {
      value:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
      configurable: true,
    });
    Object.defineProperty(navigator, 'share', {
      value: shareMock,
      configurable: true,
    });
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    try {
      render(<App />);
      await waitForStartingLine();

      await guessEpisode(user, 3, 4);
      await lockInMinute(user, 12);

      const shareButton = await screen.findByRole('button', {
        name: /share results/i,
      });
      await user.click(shareButton);

      expect(shareMock).toHaveBeenCalledTimes(1);
      expect(shareMock).toHaveBeenCalledWith({
        text: [
          'Six Seasons and a Guess #19 · Dec 19, 2026 🎓🎲 (1/3 tries)',
          '',
          ITALIC_STARTING_LINE,
          '',
          'Try 1: 📼1/6 🟩🟩',
          'Bonus (Pause Point): ⏱️🟩',
          '',
          'https://sixseasonsandaguess.com/',
        ].join('\n'),
      });
      expect(writeTextMock).not.toHaveBeenCalled();
      expect(
        screen.queryByRole('button', { name: /copied report/i }),
      ).not.toBeInTheDocument();
    } finally {
      Object.defineProperty(navigator, 'userAgent', {
        value: originalUserAgent,
        configurable: true,
      });
      Object.defineProperty(navigator, 'share', {
        value: undefined,
        configurable: true,
      });
    }
  });

  it('triggers Pause Point even after failing all 3 episode attempts and tracks the Pause Point streak independently', async () => {
    const user = userEvent.setup();
    render(<App />);
    await waitForStartingLine();

    // Fail 3 episode attempts
    await guessEpisode(user, 1, 1);
    await user.selectOptions(screen.getByLabelText(/^episode$/i), '2');
    await user.click(screen.getByRole('button', { name: /submit guess/i }));
    await user.selectOptions(screen.getByLabelText(/^episode$/i), '3');
    await user.click(screen.getByRole('button', { name: /submit guess/i }));

    expect(screen.getAllByText('Wrong Season')).toHaveLength(3);

    // Bonus round still triggers!
    await screen.findByRole('heading', {
      name: /pause point: when does this line air\?/i,
    });
    expect(screen.getByText('Darkest timeline (0/3 tries)')).toBeInTheDocument();

    // Submit the default midpoint (minute 10) — two minutes off 12:34, outside the ±1 window
    await user.click(screen.getByRole('button', { name: /^lock in minute 10$/i }));

    await waitFor(() => {
      expect(
        screen.getByText(
          'Pause Point missed. You picked minute 10; the line airs at 12:34 (±1 min counts).',
        ),
      ).toBeInTheDocument();
    });

    expect(
      screen.getByText('The Darkest Timeline · Out of Attempts'),
    ).toBeInTheDocument();
    expect(screen.getByText('Pause Point Streak Reset')).toBeInTheDocument();
    expect(screen.getByTestId('episode-streak-value')).toHaveTextContent('0');
    expect(screen.getByTestId('timestamp-streak-value')).toHaveTextContent('0');
    expect(screen.queryByText(/^Ep \d+$/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Pause \d+$/)).not.toBeInTheDocument();

    // Bonus guess persisted under the sixseasons namespace as a minute number
    const savedStates = JSON.parse(
      window.localStorage.getItem('sixseasons.puzzleStates.v1') ?? '{}',
    ) as Record<string, { bonusGuess: unknown; bonusCorrect: unknown }>;
    expect(savedStates[TODAY_DATE_KEY]).toMatchObject({
      bonusGuess: 10,
      bonusCorrect: false,
    });
  });

  it('lists all prior days back to Dec 01, 2026 in the Catalog, allows solving previous sessions, and preserves each day’s progress', async () => {
    const user = userEvent.setup();
    render(<App />);
    await waitForStartingLine();

    // Next Session is disabled on today (Dec 19), Previous Session is enabled
    expect(screen.getByRole('button', { name: /next session/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /previous session/i })).toBeEnabled();
    expect(screen.getByText(/Session #019 · Dec 19, 2026/)).toBeInTheDocument();

    // Verify How to Play reflects Dec 1, 2026 starting date dynamically
    await user.click(screen.getByRole('button', { name: /how to play/i }));
    expect(screen.getByText('Dec 1, 2026')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /close dialog/i }));

    // Start today's puzzle (add 1 extra line) before switching to the archive
    await user.click(screen.getByRole('button', { name: /add next line/i }));
    expect(screen.getByText(/Troy and Abed in the morning!/i)).toBeInTheDocument();

    // Open Catalog modal from Header and verify 19 sessions (#019 Dec 19 down to #001 Dec 1)
    await user.click(screen.getByRole('button', { name: /^catalog$/i }));
    expect(
      screen.getByRole('heading', { name: /past study sessions/i }),
    ).toBeInTheDocument();
    const archiveList = screen.getByRole('list', {
      name: /available daily study sessions/i,
    });
    const archiveItems = Array.from(archiveList.querySelectorAll(':scope > li'));
    expect(archiveItems).toHaveLength(19);
    expect(archiveItems[0]).toHaveTextContent('#019');
    expect(archiveItems[0]).toHaveTextContent('Dec 19, 2026');
    expect(archiveItems[0]).toHaveTextContent('In Progress');
    expect(archiveItems[18]).toHaveTextContent('#001');
    expect(archiveItems[18]).toHaveTextContent('Dec 1, 2026');
    expect(archiveItems[18]).toHaveTextContent('Unsolved');
    expect(screen.getByText(/0 of 19 sessions completed \(0%\)/)).toBeInTheDocument();

    // Pick Dec 1, 2026 (Session #001)
    await user.click(within(archiveItems[18] as HTMLElement).getByRole('button'));

    await waitFor(() => {
      expect(
        screen.getByText(/Welcome to your sophomore year at Greendale!/i),
      ).toBeInTheDocument();
    });

    // On Dec 01 (#001), Previous Session is disabled and Back to Today is shown
    expect(screen.getByRole('button', { name: /previous session/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /next session/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /back to today/i })).toBeInTheDocument();

    // Solve Dec 01 (Season 2, Episode 1: Anthropology 101 + minute 1)
    await guessEpisode(user, 2, 1);
    await lockInMinute(user, 1);

    await waitFor(() => {
      expect(
        screen.getByText(/Season 2, Episode 1: “Anthropology 101”/i),
      ).toBeInTheDocument();
    });
    expect(screen.getByText('5.00M U.S. viewers')).toBeInTheDocument();

    // Solving Dec 01 alone does not claim an active today streak on Dec 19
    expect(screen.getByTestId('episode-streak-value')).toHaveTextContent('0');

    // Catalog now reports Session #001 as solved with the bonus outcome
    await user.click(
      screen.getByRole('button', { name: /catch up on past sessions/i }),
    );
    const refreshedItems = Array.from(
      screen
        .getByRole('list', { name: /available daily study sessions/i })
        .querySelectorAll(':scope > li'),
    );
    expect(refreshedItems[18]).toHaveTextContent('Solved (1/3) · Bonus ✓');
    expect(refreshedItems[18]).toHaveTextContent('Viewing');
    expect(screen.getByText(/1 of 19 sessions completed \(5%\)/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /close dialog/i }));

    // Return to Today (Dec 19) and verify in-progress extra line was preserved!
    await user.click(screen.getByRole('button', { name: /back to today/i }));
    await waitForStartingLine();
    expect(screen.getByText(/Troy and Abed in the morning!/i)).toBeInTheDocument();
  });

  it('shows only the subtle footer Ko-fi link during active gameplay and Pause Point, reveals the post-game tip card after completion, and keeps all features free', async () => {
    const user = userEvent.setup();
    render(<App />);
    await waitForStartingLine();

    const getKofiLinks = () =>
      Array.from(document.querySelectorAll('a[href*="ko-fi.com"]'));

    // No floating third-party Ko-fi script or iframe widgets injected
    expect(
      document.querySelectorAll('script[src*="ko-fi"], iframe[src*="ko-fi"]'),
    ).toHaveLength(0);

    // Footer carries the unofficial fan-project disclaimer
    const footerElement = screen.getByRole('contentinfo');
    expect(footerElement).toHaveTextContent(
      /Unofficial fan project, not affiliated with NBC, Sony Pictures Television, or Harmonious Claptrap\./,
    );
    expect(footerElement).toHaveTextContent(/Daily Community Quote Game/);

    // During active 'playing' phase: ONLY the subtle footer Ko-fi link is rendered
    const footerTipJar = screen.getByTestId('footer-tip-jar');
    expect(footerElement).toContainElement(footerTipJar);
    expect(footerTipJar).toHaveTextContent(
      'Enjoying the game? Buy me some chicken fingers from the Greendale cafeteria. 🍗',
      { normalizeWhitespace: true },
    );
    expect(footerTipJar.textContent?.match(/🍗/g)).toHaveLength(1);
    expect(footerTipJar.querySelector('svg')).toBeNull();

    const footerLink = screen.getByRole('link', {
      name: 'Buy me some chicken fingers from the Greendale cafeteria.',
    });
    expect(footerTipJar).toContainElement(footerLink);
    expect(footerLink).toHaveTextContent(
      /^Buy me some chicken fingers from the Greendale cafeteria\.$/,
    );
    expect(footerLink).toHaveAttribute('href', 'https://ko-fi.com/sthefanoc');
    expect(footerLink).toHaveAttribute('target', '_blank');
    expect(footerLink).toHaveAttribute('rel', 'noopener noreferrer');
    expect(getKofiLinks()).toHaveLength(1);
    expect(
      screen.queryByText(/Study Room F Snack Fund · Voluntary Tip Jar/i),
    ).not.toBeInTheDocument();

    // Complete episode phase -> enters Pause Point
    await guessEpisode(user, 3, 4);
    await screen.findByRole('heading', {
      name: /pause point: when does this line air\?/i,
    });

    // During the bonus round: post-game tip card is STILL hidden so it never distracts
    expect(getKofiLinks()).toHaveLength(1);
    expect(
      screen.queryByRole('link', {
        name: /buy the developer a coffee on ko-fi/i,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Study Room F Snack Fund · Voluntary Tip Jar/i),
    ).not.toBeInTheDocument();

    // Complete bonus round -> isGameFullyCompleted becomes true
    await lockInMinute(user, 11);

    // Post-game report card now displays the Snack Fund card alongside the footer link
    await waitFor(() => {
      expect(
        screen.getByText(/Study Room F Snack Fund · Voluntary Tip Jar/i),
      ).toBeInTheDocument();
    });
    expect(
      screen.getByRole('heading', { name: /enjoying the daily study sessions\?/i }),
    ).toBeInTheDocument();

    const cardLink = screen.getByRole('link', {
      name: /buy the developer a coffee on ko-fi/i,
    });
    expect(footerElement).not.toContainElement(cardLink);
    const completedLinks = [cardLink, footerLink];
    expect(getKofiLinks()).toHaveLength(2);
    for (const link of completedLinks) {
      expect(link).toHaveAttribute('href', 'https://ko-fi.com/sthefanoc');
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }

    expect(
      screen.getByText(
        /Voluntary support helps cover hosting and creator upkeep\. Every daily puzzle, streak tracker, and archived session stays 100% free\./i,
      ),
    ).toBeInTheDocument();
    expect(
      document.querySelectorAll('script[src*="ko-fi"], iframe[src*="ko-fi"]'),
    ).toHaveLength(0);

    // Streaks and session archive remain completely ungated
    expect(screen.getByTestId('episode-streak-value')).toHaveTextContent('1');
    expect(screen.getByTestId('timestamp-streak-value')).toHaveTextContent('1');
    await user.click(
      screen.getByRole('button', { name: /catch up on past sessions/i }),
    );
    expect(
      screen.getByRole('list', { name: /available daily study sessions/i }),
    ).toBeInTheDocument();
  });

  it('supports installing the PWA from the Alerts & App dialog and enabling 9:00 AM daily reminders after a session', async () => {
    const user = userEvent.setup();
    const promptMock = vi.fn().mockResolvedValue(undefined);
    const showNotificationMock = vi.fn().mockResolvedValue(undefined);
    const originalNotification = globalThis.Notification;
    const originalServiceWorker = navigator.serviceWorker;
    const originalFetch = globalThis.fetch;

    Object.defineProperty(globalThis, 'Notification', {
      value: {
        permission: 'default',
        requestPermission: vi.fn().mockImplementation(async () => {
          (
            globalThis.Notification as unknown as { permission: string }
          ).permission = 'granted';
          return 'granted';
        }),
      },
      configurable: true,
      writable: true,
    });
    Object.defineProperty(navigator, 'serviceWorker', {
      value: {
        register: vi.fn().mockResolvedValue({
          showNotification: showNotificationMock,
        }),
        getRegistration: vi.fn().mockResolvedValue({
          showNotification: showNotificationMock,
        }),
      },
      configurable: true,
    });
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 503 })) as unknown as typeof fetch;

    try {
      render(<App />);
      await waitForStartingLine();

      // Post-game Campus Announcement card is hidden during active gameplay
      expect(
        screen.queryByTestId('post-game-dispatch-card'),
      ).not.toBeInTheDocument();

      // Dispatch browser beforeinstallprompt event
      const installEvent = new Event('beforeinstallprompt', {
        cancelable: true,
      });
      Object.assign(installEvent, {
        prompt: promptMock,
        userChoice: Promise.resolve({
          outcome: 'accepted',
          platform: 'web',
        }),
      });
      act(() => {
        window.dispatchEvent(installEvent);
      });

      // Open Alerts & App modal from Header and trigger Install App
      await user.click(screen.getByRole('button', { name: /alerts & app/i }));
      expect(
        screen.getByRole('heading', { name: /install app & daily 9 am alerts/i }),
      ).toBeInTheDocument();
      const installButton = await screen.findByRole('button', {
        name: /^install app$/i,
      });
      await user.click(installButton);
      expect(promptMock).toHaveBeenCalledTimes(1);
      await waitFor(() => {
        expect(
          screen.getByText(/app installation accepted!/i),
        ).toBeInTheDocument();
      });
      await user.click(screen.getByRole('button', { name: /close dialog/i }));

      // Solve today's session + Pause Point to reveal the post-game Campus Announcement card
      await guessEpisode(user, 3, 4);
      await lockInMinute(user, 12);

      const dispatchCard = await screen.findByTestId('post-game-dispatch-card');
      expect(dispatchCard).toHaveTextContent(
        'Campus Announcement · App & 9 AM Reminder',
      );
      expect(dispatchCard).toHaveTextContent(
        /Never Miss Tomorrow’s 9:00 AM Session/i,
      );

      // Enable 9 AM reminders directly from the post-game card
      await user.click(
        within(dispatchCard).getByRole('button', { name: /notify me at 9 am/i }),
      );

      // Since the app is now BOTH installed and subscribed to 9 AM reminders, the post-game prompt hides automatically
      await waitFor(() => {
        expect(
          screen.queryByTestId('post-game-dispatch-card'),
        ).not.toBeInTheDocument();
      });

      // Reminder prefs persisted under the sixseasons namespace
      expect(
        JSON.parse(
          window.localStorage.getItem('sixseasons.reminderPrefs.v1') ?? '{}',
        ),
      ).toMatchObject({ enabled: true, mode: 'local' });

      // Open Alerts & App modal to verify active status, send a test notification, and turn off reminders
      await user.click(screen.getByRole('button', { name: /alerts & app/i }));
      expect(screen.getByText('Active')).toBeInTheDocument();

      await user.click(
        screen.getByRole('button', { name: /send test notification/i }),
      );
      expect(showNotificationMock).toHaveBeenCalledTimes(1);
      expect(showNotificationMock).toHaveBeenCalledWith(
        'Six Seasons and a Guess · Session #019',
        expect.objectContaining({
          body: "Today's study session is open! Can you name the Community episode in 3 tries?",
          tag: 'sixseasons-daily-session-test',
        }),
      );

      await user.click(
        screen.getByRole('button', { name: /turn off reminders/i }),
      );
      await waitFor(() => {
        expect(
          screen.getByRole('button', {
            name: /enable 9:00 am daily reminder/i,
          }),
        ).toBeInTheDocument();
      });
    } finally {
      if (originalNotification === undefined) {
        // jsdom has no Notification API: remove the stub entirely so `'Notification' in window` is false again
        delete (globalThis as { Notification?: unknown }).Notification;
      } else {
        Object.defineProperty(globalThis, 'Notification', {
          value: originalNotification,
          configurable: true,
          writable: true,
        });
      }
      Object.defineProperty(navigator, 'serviceWorker', {
        value: originalServiceWorker,
        configurable: true,
      });
      globalThis.fetch = originalFetch;
    }
  });

  it('lets players dismiss the post-game Campus Announcement card with “Not now”', async () => {
    const user = userEvent.setup();
    render(<App />);
    await waitForStartingLine();

    await guessEpisode(user, 3, 4);
    await lockInMinute(user, 12);

    const dispatchCard = await screen.findByTestId('post-game-dispatch-card');
    await user.click(within(dispatchCard).getByRole('button', { name: /not now/i }));

    expect(screen.queryByTestId('post-game-dispatch-card')).not.toBeInTheDocument();
    expect(
      JSON.parse(
        window.localStorage.getItem('sixseasons.reminderPrefs.v1') ?? '{}',
      ),
    ).toMatchObject({ postGamePromptDismissed: true });
  });
});

it('has a description for every episode', () => {
  for (const { title } of puzzleLoader.ALL_EPISODES) {
    expect(puzzleLoader.getDescription(title), title).toMatch(/\S/);
  }
});
