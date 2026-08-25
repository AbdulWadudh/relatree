import { ViewIcon, ViewOffSlashIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface PasswordFieldProps {
  readonly id: string;
  readonly name: string;
  readonly label: string;
  /** `current-password` when signing in, `new-password` when registering. */
  readonly autoComplete: 'current-password' | 'new-password';
  readonly invalid: boolean;
  readonly hint?: string;
}

/**
 * A password input with a show/hide toggle.
 *
 * The one island on these pages, and it earns the JavaScript: this is a mobile-first product,
 * and a mistyped password on a phone keyboard is the single most common reason a sign-in fails.
 * Without JavaScript the field is still a perfectly ordinary password input — the toggle simply
 * is not there, which is a missing convenience rather than a broken form.
 *
 * Paste is never intercepted. Blocking it defeats password managers, and WCAG 2.2's accessible
 * authentication criterion treats retyping a secret from memory as a cognitive test.
 */
export default function PasswordField({
  id,
  name,
  label,
  autoComplete,
  invalid,
  hint,
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const hintId = hint === undefined ? undefined : `${id}-hint`;

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          name={name}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          required={true}
          aria-invalid={invalid}
          aria-describedby={hintId}
          // Never spell-check a secret, and never autocorrect one into something else.
          spellCheck={false}
          autoCapitalize="none"
          autoCorrect="off"
          className="min-h-11 pe-12"
        />
        <button
          type="button"
          onClick={() => setVisible((shown) => !shown)}
          // The label states the resulting action, not the current state — a screen reader
          // user needs to know what pressing it will do.
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          className="absolute inset-e-1 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {visible ? (
            <HugeiconsIcon icon={ViewOffSlashIcon} size={16} aria-hidden={true} />
          ) : (
            <HugeiconsIcon icon={ViewIcon} size={16} aria-hidden={true} />
          )}
        </button>
      </div>
      {hint === undefined ? null : (
        <p id={hintId} className="text-muted-foreground text-xs">
          {hint}
        </p>
      )}
    </div>
  );
}
