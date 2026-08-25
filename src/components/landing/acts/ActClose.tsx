import { ArrowRight01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { motion, useTransform } from 'motion/react';
import { memo, useRef } from 'react';
import { BrandMark } from '@/components/Brand';
import { useActProgress } from '../hooks/use-act-progress';
import { Reveal } from '../Reveal';
import { CTA_INTERACTION } from '../utils/motion-tokens';

/**
 * Act 6 — the act. Device: a parallaxed ground with a pointer-responsive control.
 *
 * The page has spent its whole length behaving like the product, so it closes on something
 * to type into rather than on a marketing button. The parallax is carried entirely by the
 * decorative mark; every word here rests fully visible.
 */
function ActCloseImpl() {
  const section = useRef<HTMLElement>(null);
  const { span } = useActProgress(section);
  const markY = useTransform(span, [0, 1], [40, -40]);
  const markScale = useTransform(span, [0, 1], [0.94, 1.06]);

  return (
    <section
      ref={section}
      className="relative z-10 overflow-hidden border-border/60 border-t bg-background"
      aria-labelledby="act-close"
    >
      <motion.div
        aria-hidden={true}
        style={{ y: markY, scale: markScale }}
        className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.05]"
      >
        <BrandMark className="h-72 w-72" />
      </motion.div>

      <div className="relative mx-auto w-full max-w-2xl px-4 py-24 sm:px-6 sm:py-32">
        <Reveal index={0}>
          <h2
            id="act-close"
            className="scroll-mt-24 text-balance font-heading font-semibold text-2xl tracking-tight sm:text-4xl"
          >
            Start with one person
          </h2>
          <p className="mt-4 text-pretty text-muted-foreground leading-relaxed">
            Add yourself, then a parent. Everything else on this page grew from exactly that.
          </p>
        </Reveal>

        <Reveal index={1} className="mt-8">
          <form
            action="/t/demo"
            method="get"
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
          >
            <div className="min-w-0 flex-1">
              <label htmlFor="first-name" className="block font-medium text-sm">
                Who are you starting from?
              </label>
              <input
                id="first-name"
                name="from"
                type="text"
                autoComplete="given-name"
                placeholder="Meera…"
                className="mt-2 block min-h-11 w-full rounded-lg border border-input bg-background px-3 text-base placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              />
            </div>
            <motion.button
              type="submit"
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.98 }}
              className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-5 font-medium text-primary-foreground text-sm hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${CTA_INTERACTION}`}
            >
              Begin a tree
              <HugeiconsIcon
                icon={ArrowRight01Icon}
                size={18}
                strokeWidth={2}
                aria-hidden={true}
              />
            </motion.button>
          </form>
        </Reveal>

        <Reveal index={2}>
          <p className="mt-5 text-muted-foreground text-sm leading-relaxed">
            Nothing is published without you saying so, and living people are never published at
            all. The demo tree is shared sample data, so put anything you like in it.
          </p>
        </Reveal>
      </div>
    </section>
  );
}

/*
 * Memoised. Stage, focus and peak all live on the island root, so without this every scroll
 * state change re-rendered all six acts as well as the graph. Profiling on a throttled phone
 * attributed the scroll jank to exactly those reconciles, not to the animation itself.
 */
export const ActClose = memo(ActCloseImpl);
