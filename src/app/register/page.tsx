import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/marketing/SiteLayout";
import { Icon } from "@/components/ui";

export const metadata: Metadata = {
  title: "School onboarding",
  description:
    "How school onboarding works on SikhyaSetu — from the first conversation to a configured school workspace.",
};

const steps = [
  ["01", "School information", "School name, address, contact details, academic year and the classes you run."],
  ["02", "Requirement discussion", "The modules your school needs, who will use each role, and how fees and results are handled today."],
  ["03", "Secure setup", "We create your school workspace, configure the academic structure and issue an administrator login."],
  ["04", "People and training", "Add teachers, students and parent links, then walk through the workflows your team will use every day."],
  ["05", "Go live", "Start marking attendance, entering marks, publishing results, collecting fees and sharing notices."],
];

const prepare = [
  "Your academic year and grading rules",
  "Class and section list",
  "Subject list and teacher assignments",
  "Student admission details",
  "Fee categories and amounts",
  "Who needs administrator, teacher, student or parent access",
];

export default function RegisterPage() {
  return (
    <>
      <SiteHeader />
      <main id="main-content" className="bg-paper text-ink">
        <section className="mk-grid-bg border-b border-line">
          <div className="marketing-wrap py-16 sm:py-20 lg:py-24">
            <p className="mk-eyebrow">School onboarding</p>
            <h1 className="display-title mt-5 max-w-4xl">
              Bring your school onto SikhyaSetu.
            </h1>
            <p className="lede-dark max-w-2xl">
              Onboarding is handled personally so your academic structure, accounts and
              records start out right. This page explains the steps — it does not create an
              account or collect payment.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/contact" className="mk-btn">Start a conversation <span aria-hidden="true">→</span></Link>
              <Link href="/login" className="mk-btn-secondary">School login</Link>
            </div>
          </div>
        </section>

        <section className="mk-section border-b border-line">
          <div className="marketing-wrap grid gap-10 lg:grid-cols-[1.2fr_0.8fr] lg:gap-16">
            <div>
              <p className="mk-eyebrow">How it works</p>
              <h2 className="mk-h2 mt-4">A guided setup, not a self-serve maze.</h2>
              <ol className="mt-8 border-t border-line">
                {steps.map(([n, title, body]) => (
                  <li key={n} className="grid gap-3 border-b border-line py-5 sm:grid-cols-[48px_160px_1fr] sm:items-baseline">
                    <span className="font-editorial text-lg font-semibold text-saffron-dark">{n}</span>
                    <span className="text-sm font-bold text-ink">{title}</span>
                    <span className="text-[13px] leading-6 text-inksoft">{body}</span>
                  </li>
                ))}
              </ol>
            </div>

            <aside className="h-fit rounded-[16px] border border-line bg-surface p-6 sm:p-7">
              <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-forest-soft text-forest">
                <Icon name="clipboard" className="h-5 w-5" />
              </span>
              <h3 className="mt-4 font-editorial text-xl font-semibold text-ink">Helpful to have ready</h3>
              <ul className="mt-4 space-y-2.5">
                {prepare.map((item) => (
                  <li key={item} className="flex gap-2.5 text-[13px] leading-6 text-inksoft">
                    <Icon name="check" className="mt-1 h-4 w-4 shrink-0 text-forest" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-6 rounded-[10px] bg-paper p-4 text-xs leading-6 text-muted">
                Registration is not open for self-signup. SikhyaSetu does not activate a
                subscription or grant administrator access from this page.
              </div>
            </aside>
          </div>
        </section>

        <section className="border-t border-line bg-surface">
          <div className="marketing-wrap flex flex-col gap-6 py-14 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="mk-eyebrow">Ready when you are</p>
              <h2 className="mt-3 font-editorial text-2xl font-semibold text-ink sm:text-3xl">
                Tell us about your school and we will take it from there.
              </h2>
            </div>
            <Link href="/contact" className="mk-btn shrink-0">Contact the team <span aria-hidden="true">→</span></Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
