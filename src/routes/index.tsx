import { createRoute } from 'honox/factory';
import { PageShell } from '@/components/PageShell';
import LandingExperience from '@/islands/landing/LandingExperience';

/**
 * The landing page is a single island because its acts share one graph, one focus and one
 * highlight. See `LandingExperience` for the act structure; everything it renders is also
 * server-rendered, so this page is complete before any JavaScript arrives.
 */
export default createRoute((c) => {
  return c.render(
    <PageShell>
      <LandingExperience />
    </PageShell>,
    { title: 'Home' },
  );
});
