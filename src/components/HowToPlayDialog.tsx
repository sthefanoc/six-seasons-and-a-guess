import { EPOCH_DATE_KEY, formatShortDate } from '../lib/dateUtils';
import { BONUS_TOLERANCE_MINUTES } from '../lib/gameEngine';
import { ModalDialog } from './ModalDialog';

interface HowToPlayDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

export function HowToPlayDialog({ isOpen, onClose }: HowToPlayDialogProps) {
  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={onClose}
      subtitle="Greendale Orientation Pamphlet"
      title="How to Play"
    >
      <div className="space-y-4 text-sm text-[#1e1d1a]">
        <p className="font-medium text-[#5c584f]">
          Every day, a line of dialogue from all six seasons of <em>Community</em> lands
          on the study room table. Name the <strong>Season</strong> and{' '}
          <strong>Episode</strong> in <strong>3 attempts</strong>, then take on the{' '}
          <strong>Pause Point</strong> bonus round. No movie required.
        </p>

        <ol className="list-decimal space-y-2.5 pl-5">
          <li>
            <strong>Read the starting line:</strong> It&rsquo;s shown like a subtitle,
            with no character names and no timestamps, so you have to know the show,
            not the cast list.
          </li>
          <li>
            <strong>Expand the scene:</strong> Need a clue? Add the{' '}
            <strong>previous line</strong> or <strong>next line</strong> from the
            episode, up to <strong>5 extra lines</strong> (6 lines total).
          </li>
          <li>
            <strong>Guess Season &amp; Episode:</strong> You have{' '}
            <strong>3 attempts</strong>. Each one records how many lines you used and
            marks whether the <strong>Season</strong> and <strong>Episode</strong>{' '}
            are right.
          </li>
          <li>
            <strong>Bonus Round: Pause Point.</strong> Solved or not, guess the{' '}
            <strong>minute</strong> the starting line airs. Land within{' '}
            <strong>±{BONUS_TOLERANCE_MINUTES} minute</strong> of the real timestamp
            to score it.
          </li>
          <li>
            <strong>Keep two streaks &amp; share:</strong> Your{' '}
            <strong>Episode Streak</strong> and <strong>Pause Point Streak</strong>{' '}
            are tracked separately, and both go into your shareable daily report.
          </li>
          <li>
            <strong>Catch up on missed sessions:</strong> Open the{' '}
            <strong>Course Catalog</strong> to play past days back to{' '}
            <strong>{formatShortDate(EPOCH_DATE_KEY)}</strong> without losing your
            progress on today&rsquo;s session.
          </li>
        </ol>

        <div className="rounded-md border border-[#d4b23c] bg-[#f6d55c]/40 p-3 text-xs font-medium text-[#4a3900]">
          <strong>Abed&rsquo;s Tip:</strong> If an attempt confirms the{' '}
          <span className="font-bold text-[#166534]">✓ Correct Season</span>, the
          form keeps that season selected for your remaining tries. Cool. Cool cool
          cool.
        </div>
      </div>
    </ModalDialog>
  );
}
