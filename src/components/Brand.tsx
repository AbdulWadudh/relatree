import { cn } from '@/lib/utils';

/**
 * Intrinsic asset dimensions. Passed to every <img> so the browser reserves the box before
 * decode — otherwise the logo pops in and shifts the header (CLS).
 */
export const BRAND_ASSETS = {
  mark: { src: '/logo_x512.webp', width: 512, height: 512 },
  wordmark: { src: '/full_logo.webp', width: 1807, height: 633 },
} as const;

interface BrandMarkProps {
  readonly className?: string;
  /** Set when the mark stands alone with no adjacent visible name. */
  readonly labelled?: boolean;
}

/** Square mark only. For favicons, avatars, and anywhere the lockup would be too wide. */
export function BrandMark({ className, labelled = false }: BrandMarkProps) {
  return (
    <img
      src={BRAND_ASSETS.mark.src}
      width={BRAND_ASSETS.mark.width}
      height={BRAND_ASSETS.mark.height}
      // alt="" already removes a decorative image from the accessibility tree.
      alt={labelled ? 'Relatree' : ''}
      decoding="async"
      className={cn('block h-8 w-8 shrink-0 object-contain', className)}
    />
  );
}

interface BrandLockupProps {
  readonly className?: string;
  /** `eager` for above-the-fold hero use so the logo is not the last thing to paint. */
  readonly loading?: 'eager' | 'lazy';
  /** Set when an ancestor already carries the accessible name, to avoid announcing it twice. */
  readonly decorative?: boolean;
}

/**
 * Full logo lockup. Fixed-colour brand asset whose darkest glyphs are deep navy, so it is
 * intended for light surfaces; recolouring a brand asset is not an option.
 */
export function BrandLockup({
  className,
  loading = 'lazy',
  decorative = false,
}: BrandLockupProps) {
  return (
    <img
      src={BRAND_ASSETS.wordmark.src}
      width={BRAND_ASSETS.wordmark.width}
      height={BRAND_ASSETS.wordmark.height}
      alt={decorative ? '' : 'Relatree'}
      loading={loading}
      decoding="async"
      className={cn('block h-auto w-full max-w-full object-contain', className)}
    />
  );
}

/**
 * The logo in app chrome, linking home. The anchor owns the accessible name so the image is
 * marked decorative, and `min-h-11` gives it a 44px tap target even though the logo renders
 * at 32px — the visual height should not dictate the hit area.
 */
export function BrandHomeLink({ className }: { readonly className?: string }) {
  return (
    <a
      href="/"
      aria-label="Relatree — home"
      className={cn(
        '-ms-1.5 inline-flex min-h-11 items-center rounded-md px-1.5',
        'transition-opacity hover:opacity-80',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        className,
      )}
    >
      <BrandLockup decorative={true} loading="eager" className="h-8 w-auto sm:h-9" />
    </a>
  );
}
