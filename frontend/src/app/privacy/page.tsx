import { PlainPage, type PlainSection } from "@/components/layout/PlainPage";
import { COMPANY } from "@/lib/company";

export const metadata = {
  title: "Privacy — ThinkFin",
  description: "What happens to your statement and your details when you use ThinkFin.",
};

const EMAIL = (
  <a href={`mailto:${COMPANY.email}`} className="text-indigo-500 underline">
    {COMPANY.email}
  </a>
);

const SECTIONS: PlainSection[] = [
  {
    title: "The short version",
    body: <p>You don&rsquo;t need an account. We do not save the statement you upload, its password or the result.</p>,
  },
  {
    title: "When you upload a statement",
    body: (
      <>
        <p>
          A statement can show your name, PAN, address, email, folio numbers, and what you bought and sold. We read it
          only to show you your investments on that page.
        </p>
        <p>
          It is sent over a secure connection to our server, which is in the United States. Once your result is ready,
          the file, its password and the result are not kept.
        </p>
        <p>Upload only your own statement, or one you have permission to use.</p>
      </>
    ),
  },
  {
    title: "What stays in your browser",
    body: (
      <p>
        Funds and portfolios you save, and a portfolio you are still building, are kept in your own browser. One cookie remembers whether you chose the Simple or Detailed view.
        Clearing your browser data removes all of these.
      </p>
    ),
  },
  {
    title: "Visits and technical records",
    body: (
      <>
        <p>We count visits and page views with Vercel Web Analytics. It does not use cookies.</p>
        <p>
          The companies that run our website and server, Vercel and Render, keep technical records such as the time of a
          visit, the page address and the internet address it came from. A page address can include words you searched
          for. It never includes your statement.
        </p>
      </>
    ),
  },
  {
    title: "If you ask us for help",
    body: (
      <p>
        &ldquo;Get help choosing&rdquo; opens a separate ThinkFin website. This page does not cover what you enter there.
      </p>
    ),
  },
  {
    title: "Questions or complaints",
    body: (
      <p>
        Write to {COMPANY.name} at {EMAIL}.
      </p>
    ),
  },
];

export default function PrivacyPage() {
  return <PlainPage title="Privacy" updated="30 December 2026" sections={SECTIONS} />;
}
