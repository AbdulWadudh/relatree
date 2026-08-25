import {
  Alert02Icon,
  CancelCircleIcon,
  CheckmarkCircle02Icon,
  InformationCircleIcon,
  Loading03Icon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import type { CSSProperties } from 'react';
import { Toaster as Sonner, type ToasterProps } from 'sonner';

/**
 * `CSSProperties` has no index signature, so a custom property is a type error rather than an
 * unknown key. Widening the type is the honest fix; the registry's version reached for
 * `as React.CSSProperties`, which silences the checker instead of describing the value.
 */
type StyleWithVars = CSSProperties & Record<`--${string}`, string>;

const TOAST_TOKENS: StyleWithVars = {
  '--normal-bg': 'var(--popover)',
  '--normal-text': 'var(--popover-foreground)',
  '--normal-border': 'var(--border)',
  '--border-radius': 'var(--radius)',
};

/**
 * Rich toasts, themed from the token layer.
 *
 * The registry ships this wired to `next-themes`, which is a Next.js provider this app does
 * not have — outside its provider `useTheme` yields nothing useful, and the generated file
 * cast its way past that with `as ToasterProps['theme']`. Dark mode here is the `.dark` class
 * (`@custom-variant dark` in style.css), so `theme="system"` plus the CSS variables below is
 * both simpler and actually correct: the toast recolours with the rest of the document
 * instead of tracking a second, separate source of truth.
 */
export function Toaster(props: ToasterProps) {
  return (
    <Sonner
      theme="system"
      className="toaster group"
      // Phosphor, matching `iconLibrary` in components.json. Decorative: every toast carries
      // its meaning in its text, and the icon repeats it.
      icons={{
        success: <HugeiconsIcon icon={CheckmarkCircle02Icon} size={16} aria-hidden={true} />,
        info: <HugeiconsIcon icon={InformationCircleIcon} size={16} aria-hidden={true} />,
        warning: <HugeiconsIcon icon={Alert02Icon} size={16} aria-hidden={true} />,
        error: <HugeiconsIcon icon={CancelCircleIcon} size={16} aria-hidden={true} />,
        loading: (
          <HugeiconsIcon
            icon={Loading03Icon}
            className="animate-spin"
            size={16}
            aria-hidden={true}
          />
        ),
      }}
      style={TOAST_TOKENS}
      toastOptions={{ classNames: { toast: 'cn-toast' } }}
      {...props}
    />
  );
}
