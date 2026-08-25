import { createRoute } from 'honox/factory';
import { LegalPage } from '@/components/PageShell';
import { config } from '@/configs';

const UPDATED = '25 August 2026';

export default createRoute((c) => {
  const signedIn = c.get('user') !== null;
  return c.render(
    <LegalPage
      signedIn={signedIn}
      title="Privacy"
      updated={UPDATED}
      summary="A family tree is mostly other people's personal data. We keep living people out of anything public by default, we do not sell anything, and you can export or delete your tree at any time."
    >
      <h2>The unusual thing about this product</h2>
      <p>
        Most services ask you for your own data. This one asks you for your relatives' — their
        names, birthdates, photographs, and who they are married to. Many of them will never
        visit this site and cannot agree to anything. That shapes every decision below.
      </p>

      <h2>What we store</h2>
      <ul>
        <li>
          <strong>Account data</strong> — your email address and a hash of your password. We
          never store the password itself.
        </li>
        <li>
          <strong>Graph data</strong> — the people, relationships, dates, places, and notes you
          enter, and any photographs you upload.
        </li>
        <li>
          <strong>Session data</strong> — an opaque token in a cookie. Only its hash is stored,
          so a database leak does not hand anyone a working session.
        </li>
        <li>
          <strong>Operational telemetry</strong> — page performance, errors, and request logs on
          our own self-hosted instance. Not a third-party analytics product.
        </li>
      </ul>

      <h2>Living people</h2>
      <p>
        If you make a tree public, living people in it stay hidden from anyone who is not a
        member of that tree. This is enforced as a database access rule rather than a preference
        in a settings screen, so it cannot be switched off by accident or forgotten in a new
        feature.
      </p>

      <h2>Photographs and AI</h2>
      <p>
        If you upload a photograph of a hand-drawn tree, it is sent to a machine-learning
        provider to extract names and relationships. Nothing it produces is written to your
        graph — it becomes a draft that you review row by row and confirm. Where the provider
        offers a zero-data-retention endpoint we require one, and requests go to it only for the
        images you actively upload.
      </p>

      <h2>What we do not do</h2>
      <ul>
        <li>We do not sell or rent your data.</li>
        <li>We do not run advertising, and there are no third-party ad or tracking pixels.</li>
        <li>We do not build a profile of you across other sites.</li>
        <li>We do not share your tree with other users unless you invite them.</li>
      </ul>

      <h2>Sharing and invitations</h2>
      <p>
        An invitation link grants a role in one tree. Invitees can add to the graph; they cannot
        delete your work, and growth is additive. Links expire and can be revoked.
      </p>

      <h2>Your control</h2>
      <ul>
        <li>Export your tree as GEDCOM at any time — it is your data in a portable format.</li>
        <li>Correct or delete any person, including yourself.</li>
        <li>Delete your account, which removes the trees you own.</li>
        <li>
          Ask us to remove a specific living person, whether or not you are the one who added
          them.
        </li>
      </ul>

      <h2>Retention</h2>
      <p>
        Graph data lives until you delete it. Sessions expire on their own. Telemetry is
        short-lived and exists to fix faults, not to study you.
      </p>

      <h2>Where it runs</h2>
      <p>
        This is a self-hosted deployment: the application, database, and telemetry run on
        infrastructure we control rather than on a managed third-party platform.
      </p>

      <h2>Changes and contact</h2>
      <p>
        If this policy changes in a way that affects how your data is handled, we will say so
        here and date it. Questions, corrections, and removal requests can be sent to the
        operator of this instance at <a href={config.app.baseUrl}>{config.app.baseUrl}</a>.
      </p>

      <p className="text-xs">
        This document explains our practices in plain language. It is not legal advice, and it
        is not a substitute for review by a qualified lawyer before this service handles data
        for the public.
      </p>
    </LegalPage>,
    { title: 'Privacy', surface: 'marketing' },
  );
});
