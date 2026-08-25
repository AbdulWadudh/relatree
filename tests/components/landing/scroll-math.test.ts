import { describe, expect, test } from 'bun:test';
import {
  clamp01,
  pinProgress,
  type SpanGeometry,
  spanProgress,
  stageAt,
  staggerWindow,
  window01,
} from '@/components/landing/utils/scroll-math';

const VIEWPORT = 800;

function geometry(over: Partial<SpanGeometry> = {}): SpanGeometry {
  return {
    scrollTop: 0,
    viewportHeight: VIEWPORT,
    elementTop: 1_000,
    elementHeight: 1_200,
    ...over,
  };
}

describe('clamp01', () => {
  test('bounds both ends and treats NaN as the start', () => {
    expect(clamp01(-3)).toBe(0);
    expect(clamp01(0.5)).toBe(0.5);
    expect(clamp01(9)).toBe(1);
    expect(clamp01(Number.NaN)).toBe(0);
  });
});

describe('spanProgress', () => {
  test('is 0 while the element is still below the viewport', () => {
    expect(spanProgress(geometry({ scrollTop: 0 }))).toBe(0);
  });

  test('reaches 0 exactly as the leading edge touches the trailing viewport edge', () => {
    expect(spanProgress(geometry({ scrollTop: 200 }))).toBe(0);
  });

  test('is 1 once the trailing edge has cleared the leading viewport edge', () => {
    expect(spanProgress(geometry({ scrollTop: 2_200 }))).toBe(1);
  });

  test('is halfway when the element sits centred in its own travel', () => {
    // travel = 1200 + 800 = 2000, so half is 1000 past the entry point at scrollTop 200.
    expect(spanProgress(geometry({ scrollTop: 1_200 }))).toBeCloseTo(0.5, 5);
  });

  test('a zero-height container reports finished rather than dividing by zero', () => {
    expect(spanProgress(geometry({ viewportHeight: 0, elementHeight: 0 }))).toBe(1);
  });
});

describe('pinProgress', () => {
  test('is 0 before the pinned element reaches the top of the viewport', () => {
    expect(pinProgress(geometry({ scrollTop: 500 }))).toBe(0);
  });

  test('runs 0 to 1 across the element height minus one viewport', () => {
    // travel = 1200 - 800 = 400.
    expect(pinProgress(geometry({ scrollTop: 1_000 }))).toBe(0);
    expect(pinProgress(geometry({ scrollTop: 1_200 }))).toBeCloseTo(0.5, 5);
    expect(pinProgress(geometry({ scrollTop: 1_400 }))).toBe(1);
  });

  test('an element shorter than the viewport has no pinned travel', () => {
    const short = geometry({ elementHeight: 400, scrollTop: 0 });
    expect(pinProgress(short)).toBe(0);
    expect(pinProgress({ ...short, scrollTop: 1_000 })).toBe(1);
  });
});

describe('window01', () => {
  test('re-maps a sub-range onto a full 0..1', () => {
    expect(window01(0.2, 0.2, 0.6)).toBe(0);
    expect(window01(0.4, 0.2, 0.6)).toBeCloseTo(0.5, 5);
    expect(window01(0.6, 0.2, 0.6)).toBe(1);
    expect(window01(0.9, 0.2, 0.6)).toBe(1);
  });

  test('a collapsed window switches rather than dividing by zero', () => {
    expect(window01(0.1, 0.5, 0.5)).toBe(0);
    expect(window01(0.5, 0.5, 0.5)).toBe(1);
  });
});

describe('staggerWindow', () => {
  test('the first item leads and the last finishes exactly at the end', () => {
    expect(staggerWindow(0, 0, 4)).toBe(0);
    expect(staggerWindow(1, 3, 4)).toBe(1);
  });

  test('later items lag earlier ones at the same parent progress', () => {
    const at = 0.5;
    const values = [0, 1, 2, 3].map((index) => staggerWindow(at, index, 4));
    for (let index = 1; index < values.length; index += 1) {
      const previous = values[index - 1] ?? 0;
      const current = values[index] ?? 0;
      expect(current).toBeLessThanOrEqual(previous);
    }
  });

  test('every item is complete once the parent progress is complete', () => {
    for (let index = 0; index < 6; index += 1) {
      expect(staggerWindow(1, index, 6)).toBe(1);
    }
  });

  test('a single item just uses the leading window', () => {
    expect(staggerWindow(0.5, 0, 1, 0.5)).toBe(1);
  });
});

describe('stageAt', () => {
  test('never returns an empty or over-run stage', () => {
    expect(stageAt(0, 4)).toBe(0);
    expect(stageAt(1, 4)).toBe(3);
    expect(stageAt(1.5, 4)).toBe(3);
    expect(stageAt(-1, 4)).toBe(0);
  });

  test('divides the range evenly', () => {
    expect(stageAt(0.24, 4)).toBe(0);
    expect(stageAt(0.26, 4)).toBe(1);
    expect(stageAt(0.51, 4)).toBe(2);
  });

  test('a single stage is always stage zero', () => {
    expect(stageAt(0.9, 1)).toBe(0);
  });
});
