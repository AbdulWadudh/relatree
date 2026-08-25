import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { Toaster } from '@/components/ui/sonner';
import { FLASH_PARAM, flashFor } from '@/lib/flash';

/**
 * The application's toast surface, plus the redirect handoff that feeds it.
 *
 * Mounted once in the app shell. On arrival it reads the `flash` code from the query string,
 * raises the matching toast, and removes the parameter with `replaceState` so a refresh or a
 * pasted link does not replay a message about a write that already happened.
 *
 * **Not for form validation.** A toast is transient, does not take focus, and is not tied to a
 * field, so a rejected form still renders its own inline errors and a focusable summary
 * server-side. Toasts confirm things that succeeded; the form explains things that did not.
 */
export default function Flash() {
  // React runs effects twice in development StrictMode; without this the toast double-fires.
  const raised = useRef(false);

  useEffect(() => {
    if (raised.current) return;
    raised.current = true;

    const url = new URL(window.location.href);
    const code = url.searchParams.get(FLASH_PARAM);
    if (code === null) return;

    const message = flashFor(code);
    if (message !== null) {
      const options =
        message.description === undefined ? {} : { description: message.description };
      toast[message.tone](message.title, options);
    }

    url.searchParams.delete(FLASH_PARAM);
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
  }, []);

  return (
    <Toaster
      position="bottom-center"
      // Long enough to read a two-line description without becoming furniture.
      duration={5_000}
      closeButton={true}
      richColors={true}
      // The app shell owns the safe area; a toast pinned to the block-end edge on a phone
      // would otherwise sit under the gesture bar.
      offset={{ bottom: 'max(1rem, env(safe-area-inset-bottom))' }}
    />
  );
}
