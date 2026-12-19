import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/marketing/SiteLayout";

export const metadata: Metadata = {
  title: "Terms of use",
  description: "The terms that apply when using the SikhyaSetu website and school management platform.",
};

const sections = [
  ["Using SikhyaSetu", "SikhyaSetu provides a school management workspace for administrators, teachers, students and parents. Accounts are created by the school or the platform team; self-registration is not open on this website."],
  ["Account responsibility", "Keep your login details private and use the account assigned to you. School administrators are responsible for the accounts they create and for the accuracy of the records entered by their school."],
  ["Acceptable use", "Do not attempt to access another school's records, bypass role restrictions, upload malicious files, or use the platform to send unlawful or harmful content. Access is monitored through audit logs."],
  ["School records", "Student, staff, academic and fee records belong to the school that enters them. SikhyaSetu provides the software and storage to operate the workspace; the school decides what it records and who receives access."],
  ["Plans and billing", "The plans shown on the pricing page are the active plans configured on the platform. Final plan, price, billing period, taxes and onboarding are confirmed with each school before launch. No payment is collected through this website."],
  ["Availability and changes", "We work to keep the platform available and reliable, but features may change or be improved over time. We will not remove existing school data without an explicit, confirmed action by an authorised platform administrator."],
  ["Ending use", "A school may stop using the platform by contacting us. Platform-level permanent deletion of a school is restricted and requires explicit confirmation."],
  ["Contact", "Questions about these terms can be sent through the contact page."],
];

export default function TermsPage() {
  return (
    <>
      <SiteHeader />
      <main id="main-content" className="bg-paper text-ink">
        <section className="mk-grid-bg border-b border-line">
          <div className="marketing-wrap py-14 sm:py-18">
            <p className="mk-eyebrow">Legal</p>
            <h1 className="display-title mt-5 max-w-3xl">Terms of use</h1>
            <p className="lede-dark max-w-2xl">
              The practical terms for schools and users working with SikhyaSetu.
              Last updated: December 2026.
            </p>
          </div>
        </section>
        <section className="mk-section">
          <div className="marketing-wrap max-w-3xl space-y-8">
            {sections.map(([title, body]) => (
              <div key={title} className="border-t border-line pt-6">
                <h2 className="text-lg font-bold tracking-[-0.01em] text-ink">{title}</h2>
                <p className="mt-2 text-sm leading-7 text-inksoft">{body}</p>
              </div>
            ))}
            <div className="rounded-[14px] border border-line bg-surface p-5 text-sm leading-7 text-inksoft">
              Need clarification? <Link href="/contact" className="font-semibold text-forest underline underline-offset-4">Contact us</Link>.
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
