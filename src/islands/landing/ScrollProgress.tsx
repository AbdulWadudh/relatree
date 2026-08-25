import { motion, useMotionValue } from 'motion/react';
import { useEffect } from 'react';
import { clamp01 } from '@/components/landing/utils/scroll-math';

/**
 * How far through the page the reader is, drawn along the bottom edge of the header.
 *
 * This is a readout of the reader's own scrolling rather than decoration, so it stays live
 * under `prefers-reduced-motion` for the same reason a scrollbar does. It is measured
 * against `#main`, the only element in this app that scrolls.
 *
 * `origin-left` has no logical equivalent in Tailwind, so the RTL case is handled explicitly
 * rather than left to flip incorrectly.
 */
export default function ScrollProgress() {
  const scaleX = useMotionValue(0);

  useEffect(() => {
    const container = document.getElementById('main');
    if (container === null) return;
    let frame = 0;

    const measure = () => {
      frame = 0;
      const travel = container.scrollHeight - container.clientHeight;
      scaleX.set(travel <= 0 ? 0 : clamp01(container.scrollTop / travel));
    };

    const schedule = () => {
      if (frame === 0) frame = requestAnimationFrame(measure);
    };

    measure();
    container.addEventListener('scroll', schedule, { passive: true });
    const observer = new ResizeObserver(schedule);
    observer.observe(container);

    return () => {
      container.removeEventListener('scroll', schedule);
      observer.disconnect();
      if (frame !== 0) cancelAnimationFrame(frame);
    };
  }, [scaleX]);

  return (
    <motion.div
      aria-hidden={true}
      style={{ scaleX }}
      className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-primary rtl:origin-right"
    />
  );
}
