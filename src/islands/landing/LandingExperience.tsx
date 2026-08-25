import { MotionConfig } from 'motion/react';
import { useCallback, useState } from 'react';
import { ActBranch } from '@/components/landing/acts/ActBranch';
import { ActClose } from '@/components/landing/acts/ActClose';
import { ActOpen } from '@/components/landing/acts/ActOpen';
import { ActPair } from '@/components/landing/acts/ActPair';
import { ActQuestion } from '@/components/landing/acts/ActQuestion';
import { ActTree } from '@/components/landing/acts/ActTree';

/**
 * The landing page.
 *
 * One island, not six, because every act reads the tree from the same focal person and that
 * focus is the only thing they share. Changing it in one act re-labels every name in all of
 * them, which is the argument the page exists to make.
 *
 * There is no diagram behind the copy. A shared animated graph lived here and was removed: it
 * could not be kept off the text — behind it on a narrow viewport, and crossing it during any
 * transition on a wide one — and a diagram that has to be read through paragraphs is worse
 * than no diagram. The motion now belongs to the components holding the words.
 *
 * Focus starts at its finished value, so the server-rendered page is complete on its own and
 * interaction only ever moves it elsewhere.
 */
interface LandingExperienceProps {
  /** Decided on the server, so the hero offers the right action in the HTML itself. */
  readonly signedIn: boolean;
}

export default function LandingExperience({ signedIn }: LandingExperienceProps) {
  const [focusId, setFocusId] = useState('you');
  const onFocusChange = useCallback((id: string) => setFocusId(id), []);

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative">
        {/* Light and depth. Both gradients are mixed from the surface tokens in style.css. */}
        <div
          aria-hidden={true}
          className="pointer-events-none fixed inset-0 z-0"
          style={{ backgroundImage: 'var(--surface-glow)' }}
        />
        <div
          aria-hidden={true}
          className="pointer-events-none fixed inset-0 z-0"
          style={{ backgroundImage: 'var(--surface-vignette)' }}
        />

        <ActOpen signedIn={signedIn} />
        <ActPair focusId={focusId} />
        <ActBranch focusId={focusId} />
        <ActTree focusId={focusId} onFocusChange={onFocusChange} />
        <ActQuestion focusId={focusId} />
        <ActClose />
      </div>
    </MotionConfig>
  );
}
