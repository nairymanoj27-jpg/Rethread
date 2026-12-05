import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import * as I from "../components/Icons";

// Plain-language privacy notice. Every statement here must stay true of the code
// (role-based projections, tests/test_privacy.py, separation of duties). Keep the
// version string in sync with PRIVACY_NOTICE_VERSION in api/app/routers/auth.py.
const VERSION = "2026-12-05";

const WHO_SEES: [string, string, string][] = [
  ["Your pickup address, map pin and phone", "The collector assigned to your pickup, staff of the destination hub, platform admin", "Makers, other sellers, the public"],
  ["Your name", "Assigned collector, hub staff, admin", "Makers and the public (they see 'household' or 'tailoring shop' only)"],
  ["Your locality (e.g. Vijayanagar)", "Everyone, including the public product passport", "—"],
  ["Weights you listed, collected and received", "You, the maker who requested it, hub staff, admin", "Shown publicly only as totals on a product passport"],
  ["Your earnings", "You and admin", "Never shown per person; the public impact page shows platform totals only"],
];

function Section({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-sand-200 bg-white p-6 shadow-card">
      <h2 className="flex items-center gap-2 text-lg font-semibold"><span className="text-forest-600">{icon}</span>{title}</h2>
      <div className="mt-3 space-y-2 text-sm leading-relaxed text-charcoal-600">{children}</div>
    </section>
  );
}

export default function Privacy() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-10">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight">Your data on Rethread</h1>
        <p className="mt-2 text-charcoal-500">What we store, who can see it, and how it is protected. Version {VERSION}.</p>
      </div>

      <Section icon={<I.IconFile />} title="What we collect and why">
        <p><b>Sellers:</b> name, phone, pickup address and map location, so a collector can reach you. We need nothing else.</p>
        <p><b>Makers:</b> name and locality; phone and email are optional.</p>
        <p><b>NGO partners:</b> organisation details and a contact person, so an admin can verify you before you handle anyone's material.</p>
        <p>We ask for your consent before creating an account and record when you gave it. We do not collect Aadhaar, bank details, health data or anything about your family.</p>
      </Section>

      <section className="overflow-hidden rounded-2xl border border-sand-200 bg-white shadow-card">
        <h2 className="flex items-center gap-2 px-6 pt-6 text-lg font-semibold"><span className="text-forest-600"><I.IconUsers /></span>Who can see what</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead className="bg-sand-50 text-xs uppercase tracking-wide text-charcoal-500">
              <tr><th className="px-6 py-2.5">Information</th><th className="px-3 py-2.5">Can see it</th><th className="px-3 py-2.5 pr-6">Cannot see it</th></tr>
            </thead>
            <tbody className="divide-y divide-sand-100">
              {WHO_SEES.map(([what, yes, no]) => (
                <tr key={what}><td className="px-6 py-3 font-medium text-charcoal-800">{what}</td><td className="px-3 py-3 text-charcoal-600">{yes}</td><td className="px-3 py-3 pr-6 text-charcoal-600">{no}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <Section icon={<I.IconShield />} title="How it is protected">
        <p>Each screen asks the server only for the fields your role may see; private columns are never sent to other roles. Automated tests check every role's responses for leaked addresses and phone numbers.</p>
        <p>Passwords are stored as bcrypt hashes, never in plain text. Sign-in sessions expire after 12 hours, and a suspended account loses access immediately.</p>
        <p>Every action (listing, reservation, pickup, weighing, payout basis) is written to an append-only audit log that cannot be edited or deleted.</p>
        <p>The collector who picked up material cannot confirm its weight at the hub, so no single person controls the numbers your payout is based on.</p>
      </Section>

      <Section icon={<I.IconAlert />} title="Photos">
        <p>Photos you upload of fabric are viewable by anyone who has the photo's random link. Please photograph only the fabric, not people, faces or house numbers.</p>
      </Section>

      <Section icon={<I.IconUser />} title="Your choices">
        <p>You can withdraw a listing that is not yet reserved at any time. To correct or delete your account, contact the platform admin. This is a hackathon prototype: all accounts shown in the demo are fictional.</p>
      </Section>

      <p className="text-center text-sm text-charcoal-500"><Link to="/register" className="font-medium text-forest-700 underline">Back to registration</Link></p>
    </div>
  );
}
