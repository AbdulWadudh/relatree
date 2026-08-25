import { createRoute } from 'honox/factory';
import { LegalPage } from '@/components/PageShell';
import { config } from '@/configs';

const UPDATED = '25 August 2026';

export default createRoute((c) => {
  const signedIn = c.get('user') !== null;
  return c.render(
    <LegalPage
      signedIn={signedIn}
      title="Terms of service"
      updated={UPDATED}
      summary="Use it for real family history, not for surveillance or harassment. You keep ownership of what you add. The service is early and provided as-is."
    >
      <h2>Agreement</h2>
      <p>
        By using {config.app.name} you agree to these terms. If you are using it on behalf of a
        family or organisation, you confirm you may accept them for that group.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>
          Keep your credentials to yourself; you are responsible for activity on your account.
        </li>
        <li>Give a real contact address so we can reach you about your data.</li>
        <li>You must be old enough to consent to data processing where you live.</li>
      </ul>

      <h2>What you add about other people</h2>
      <p>
        This is the obligation that matters most here. When you enter information about a living
        relative you are handling someone else's personal data:
      </p>
      <ul>
        <li>Only add information you have a legitimate family reason to record.</li>
        <li>
          Respect a relative who asks to be removed or hidden — pass the request on to us if you
          are not the tree's owner.
        </li>
        <li>
          Do not use the service to track, profile, or locate someone, or to assemble
          information about people who are not your family.
        </li>
      </ul>

      <h2>Acceptable use</h2>
      <ul>
        <li>No harassment, impersonation, or publishing private data to embarrass someone.</li>
        <li>No unlawful content, and no content you do not have the right to upload.</li>
        <li>
          No attempts to break, overload, or circumvent access controls, and no scraping other
          people's trees.
        </li>
        <li>No automated bulk import of personal data about people unconnected to you.</li>
      </ul>

      <h2>Ownership</h2>
      <p>
        You keep ownership of the graph data and photographs you contribute. You grant us only
        the permission needed to store, process, and display them so the service works for you
        and the people you invite. We claim no rights to your family history.
      </p>
      <p>
        The software, brand, and design are ours and are not licensed to you by using the
        service.
      </p>

      <h2>Shared trees</h2>
      <p>
        Trees can have several members. Contributions made by others remain visible to the tree
        even if you leave, and invitees can add to the graph but cannot delete your work. The
        tree owner controls membership and visibility.
      </p>

      <h2>AI features</h2>
      <p>
        Sketch extraction and the assistant produce <em>suggestions</em>. They are frequently
        wrong. Nothing they generate is written to your graph without your explicit
        confirmation, and you are responsible for what you accept.
      </p>

      <h2>Availability</h2>
      <p>
        This is early software under active development. There is no uptime guarantee, features
        may change or be removed, and data loss is possible. Keep your own GEDCOM export of
        anything you cannot afford to lose — the export exists precisely so you are not
        dependent on us.
      </p>

      <h2>Termination</h2>
      <p>
        You may delete your account at any time. We may suspend accounts that breach these
        terms, particularly the obligations about other people's data, and will explain why
        where we reasonably can.
      </p>

      <h2>Disclaimer and liability</h2>
      <p>
        The service is provided "as is", without warranties of any kind. To the extent the law
        allows, we are not liable for indirect or consequential loss, or for loss of data. Some
        jurisdictions do not allow these exclusions, in which case they apply only as far as
        permitted.
      </p>

      <h2>Changes</h2>
      <p>
        We will date any material change to these terms on this page. Continuing to use the
        service after a change means you accept it.
      </p>

      <p className="text-xs">
        These terms are written in plain language for an early-stage service. They have not been
        reviewed by a lawyer and should be before this service is offered to the public.
      </p>
    </LegalPage>,
    { title: 'Terms of service', surface: 'marketing' },
  );
});
