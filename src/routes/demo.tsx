import { createRoute } from 'honox/factory';
import {
  PALETTE_SCOPE_ATTRIBUTE,
  PALETTE_STYLE_ID,
  paletteStyleSheet,
} from '@/components/canvas/palette-style';
import { PageShell } from '@/components/PageShell';
import { Button } from '@/components/ui/button';
import DemoTree from '@/islands/demo/DemoTree';

/**
 * The sandbox.
 *
 * Sits on the marketing shell rather than the app shell on purpose: this is still the outside
 * of the product. Nothing it does touches the database — see `DemoTree` — so it needs no
 * session, and the copy says so above the fold rather than leaving it to be discovered.
 */
export default createRoute((c) => {
  const signedIn = c.get('user') !== null;

  return c.render(
    <PageShell signedIn={signedIn}>
      <div className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
        <header>
          <h1 className="text-balance font-heading font-semibold text-3xl tracking-tight sm:text-4xl">
            Try it on a family that is not yours
          </h1>
          <p className="mt-4 text-pretty text-muted-foreground leading-relaxed">
            This is the family from the front page. Move the centre and every name re-reads; add
            someone and the whole tree re-reads around them. Nothing is saved — refresh and it
            is exactly as you found it.
          </p>
        </header>

        {/*
          The palette scope. The sandbox draws with the same generated edge colours as the
          product canvas, and those arrive as custom properties, so the scope and its generated
          stylesheet have to be present here too — otherwise every `var(--edge-*)` resolves to
          nothing and the strokes fall back to React Flow's default grey.
        */}
        <div {...{ [PALETTE_SCOPE_ATTRIBUTE]: '' }} className="mt-10">
          <style
            id={PALETTE_STYLE_ID}
            dangerouslySetInnerHTML={{ __html: paletteStyleSheet() }}
          />
          <DemoTree />
        </div>

        <footer className="mt-14 border-border border-t pt-8">
          <h2 className="font-heading font-semibold text-lg tracking-tight">
            Keep one you actually care about
          </h2>
          <p className="mt-2 text-pretty text-muted-foreground text-sm leading-relaxed">
            A real tree is private by default, is never published while the people in it are
            living, and can be shared with the relatives who know the parts you do not.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Button
              size="lg"
              className="min-h-11"
              render={
                signedIn ? <a href="/trees">Open Your Trees</a> : <a href="/signin">Sign In</a>
              }
            />
            <Button
              size="lg"
              variant="outline"
              className="min-h-11"
              nativeButton={false}
              render={<a href="/privacy">How We Handle Your Data</a>}
            />
          </div>
        </footer>
      </div>
    </PageShell>,
    { title: 'Try the demo', surface: 'marketing' },
  );
});
