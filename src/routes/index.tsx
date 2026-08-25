import { createRoute } from 'honox/factory';
import { PageShell } from '@/components/PageShell';
import LandingExperience from '@/islands/landing/LandingExperience';

/**
 * The landing page is a single island because its acts share one graph, one focus and one
 * highlight. See `LandingExperience` for the act structure; everything it renders is also
 * server-rendered, so this page is complete before any JavaScript arrives.
 */
export default createRoute((c) => {
  const signedIn = c.get('user') !== null;
  return c.render(
    <PageShell signedIn={signedIn}>
      <LandingExperience signedIn={signedIn} />
    </PageShell>,
    { title: 'Home', surface: 'marketing' },
  );
});
