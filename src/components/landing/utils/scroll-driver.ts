import type { MotionValue } from 'motion/react';
import { pinProgress, type SpanGeometry, spanProgress } from './scroll-math';

/**
 * The single scroll subscription for the whole page.
 *
 * Every act used to own a listener that measured its own element with
 * `getBoundingClientRect()` on every animation frame. With seven acts plus the header
 * readout that is eight forced synchronous layouts per frame, which on a mid-range phone is
 * most of the scroll budget and reads as lag no matter how cheap the animation itself is.
 *
 * Here there is one listener, one frame loop, and geometry is *cached*. Layout is read only
 * when something could actually have changed size: a resize, a font load, or the content
 * growing. Scrolling reads nothing at all.
 */

const SCROLL_CONTAINER_ID = 'main';

interface Subscriber {
  readonly element: HTMLElement;
  readonly span: MotionValue<number>;
  readonly pin: MotionValue<number>;
  /** Cached offset from the top of the scrollable content. Refreshed on layout change only. */
  top: number;
  height: number;
}

const subscribers = new Set<Subscriber>();

let container: HTMLElement | null = null;
let frame = 0;
let viewportHeight = 0;
let started = false;
let observer: ResizeObserver | null = null;

function measureAll(): void {
  if (container === null) return;
  viewportHeight = container.clientHeight;
  const containerTop = container.getBoundingClientRect().top;
  const scrollTop = container.scrollTop;
  for (const entry of subscribers) {
    const box = entry.element.getBoundingClientRect();
    entry.top = box.top - containerTop + scrollTop;
    entry.height = entry.element.offsetHeight;
  }
  publish();
}

/** Pure arithmetic over cached geometry. Deliberately performs no layout reads. */
function publish(): void {
  frame = 0;
  if (container === null) return;
  const scrollTop = container.scrollTop;
  for (const entry of subscribers) {
    const geometry: SpanGeometry = {
      scrollTop,
      viewportHeight,
      elementTop: entry.top,
      elementHeight: entry.height,
    };
    entry.span.set(spanProgress(geometry));
    entry.pin.set(pinProgress(geometry));
  }
}

function schedule(): void {
  if (frame !== 0) return;
  frame = requestAnimationFrame(publish);
}

let remeasureFrame = 0;
function scheduleMeasure(): void {
  if (remeasureFrame !== 0) return;
  remeasureFrame = requestAnimationFrame(() => {
    remeasureFrame = 0;
    measureAll();
  });
}

function start(): void {
  if (started) return;
  container = document.getElementById(SCROLL_CONTAINER_ID);
  if (container === null) return;
  started = true;

  container.addEventListener('scroll', schedule, { passive: true });
  observer = new ResizeObserver(scheduleMeasure);
  observer.observe(container);
  // Web fonts land after first paint and move everything measured before them.
  void document.fonts?.ready.then(scheduleMeasure).catch(() => undefined);
  measureAll();
}

function stop(): void {
  if (!started || container === null) return;
  container.removeEventListener('scroll', schedule);
  observer?.disconnect();
  observer = null;
  if (frame !== 0) cancelAnimationFrame(frame);
  if (remeasureFrame !== 0) cancelAnimationFrame(remeasureFrame);
  frame = 0;
  remeasureFrame = 0;
  started = false;
  container = null;
}

/**
 * Registers an element for scroll-linked progress. Returns the unsubscribe function.
 *
 * The element is also observed for its own size changes, because an act whose content
 * reflows moves every act below it.
 */
export function subscribe(
  element: HTMLElement,
  span: MotionValue<number>,
  pin: MotionValue<number>,
): () => void {
  const entry: Subscriber = { element, span, pin, top: 0, height: 0 };
  subscribers.add(entry);
  start();
  observer?.observe(element);
  scheduleMeasure();

  return () => {
    subscribers.delete(entry);
    observer?.unobserve(element);
    if (subscribers.size === 0) stop();
  };
}
