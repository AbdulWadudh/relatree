import { animate, MotionConfig, useMotionValue, useTransform } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActBranch } from '@/components/landing/acts/ActBranch';
import { ActClose } from '@/components/landing/acts/ActClose';
import { ActOpen } from '@/components/landing/acts/ActOpen';
import { ActPair } from '@/components/landing/acts/ActPair';
import { ActQuestion } from '@/components/landing/acts/ActQuestion';
import { ActTree } from '@/components/landing/acts/ActTree';
import { useActProgress } from '@/components/landing/hooks/use-act-progress';
import { KinshipReadout } from '@/components/landing/KinshipReadout';
import { LivingGraph } from '@/components/landing/LivingGraph';
import { GROWTH_STAGES } from '@/components/landing/utils/family-data';
import { EMPTY_HIGHLIGHT, highlightFor } from '@/components/landing/utils/graph-highlight';
import { kinship } from '@/components/landing/utils/kinship';
import { EASE_OUT } from '@/components/landing/utils/motion-tokens';

/** How present the graph is for most of the page, and how far forward it comes at the peak. */
const AMBIENT = 0.5;
const FOREGROUND = 1;

/**
 * The landing page.
 *
 * One island, not six. The acts cut hard between device families but they share a single
 * graph, a single focus and a single highlight, and sharing that through one React root is
 * what keeps cross-island context out of the picture entirely.
 *
 * Every piece of state here starts at its *finished* value, the whole tree with focus on you,
 * so the server-rendered page is complete on its own and scroll only ever takes it elsewhere.
 */
export default function LandingExperience() {
  const root = useRef<HTMLDivElement>(null);
  const { span } = useActProgress(root);
  const [stage, setStage] = useState(GROWTH_STAGES.length - 1);
  const [focusId, setFocusId] = useState('you');
  const [litId, setLitId] = useState<string | null>(null);
  const [peak, setPeak] = useState(false);
  const graphOpacity = useMotionValue(AMBIENT);

  /*
   * Depth drift across the whole page. Cheap to composite in principle, but it repaints a
   * full-screen SVG on every frame, and profiling on a throttled phone put the graph at
   * roughly 30% of the scroll cost. Phones get a static graph; the drift is a desktop
   * flourish, not something the page depends on.
   */
  const [drifts, setDrifts] = useState(false);
  useEffect(() => {
    const wide = window.matchMedia('(min-width: 768px)');
    const sync = () => setDrifts(wide.matches);
    sync();
    wide.addEventListener('change', sync);
    return () => wide.removeEventListener('change', sync);
  }, []);
  const drift = useTransform(span, [0, 1], [1.14, 0.96]);
  const still = useMotionValue(1);
  const graphScale = drifts ? drift : still;

  useEffect(() => {
    const controls = animate(graphOpacity, peak ? FOREGROUND : AMBIENT, {
      duration: 0.7,
      ease: EASE_OUT,
    });
    return () => controls.stop();
  }, [peak, graphOpacity]);

  const highlight = useMemo(
    () => (litId === null ? EMPTY_HIGHLIGHT : highlightFor(kinship(focusId, litId).via)),
    [litId, focusId],
  );

  const onStage = useCallback((next: number) => setStage(next), []);
  const onHighlight = useCallback((id: string | null) => setLitId(id), []);
  const onFocusChange = useCallback((id: string) => setFocusId(id), []);
  const onPeak = useCallback((active: boolean) => setPeak(active), []);

  return (
    <MotionConfig reducedMotion="user">
      <div ref={root} className="relative">
        {/* Light and depth. Both gradients are mixed from the surface tokens in style.css. */}
        <div
          aria-hidden={true}
          className="pointer-events-none fixed inset-0 z-0"
          style={{ backgroundImage: 'var(--surface-glow)' }}
        />

        <LivingGraph
          stage={stage}
          focusId={focusId}
          highlight={highlight}
          opacity={graphOpacity}
          scale={graphScale}
        />

        <div
          aria-hidden={true}
          className="pointer-events-none fixed inset-0 z-0"
          style={{ backgroundImage: 'var(--surface-vignette)' }}
        />

        <ActOpen onStage={onStage} />
        <ActPair focusId={focusId} onHighlight={onHighlight} onStage={onStage} />
        <ActBranch focusId={focusId} onHighlight={onHighlight} onStage={onStage} />
        <ActTree
          focusId={focusId}
          onFocusChange={onFocusChange}
          onStage={onStage}
          onPeak={onPeak}
        />
        <ActQuestion focusId={focusId} onHighlight={onHighlight} onStage={onStage} />
        <ActClose />

        <KinshipReadout targetId={litId} focusId={focusId} />
      </div>
    </MotionConfig>
  );
}
