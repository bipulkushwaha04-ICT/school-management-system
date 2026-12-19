import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/marketing/SiteLayout";
import { BUSINESS_INFO } from "@/lib/business-info";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "How SikhyaSetu handles school records, account information and contact messages.",
};

const sections = [
  ["Who this policy covers", "This policy explains how SikhyaSetu handles information when you use this website or a school workspace on the platform. Each school remains responsible for the student, teacher, parent and academic records it enters."],
  ["Information we store", "A school workspace stores the records needed to run the school: student profiles and enrolments, teacher records, classes, subjects, attendance, examination marks, fee invoices and payments, notes, notices and account details. The public contact form stores the name, email, institution, subject and message you submit."],
  ["How information is used", "School records are used only to provide the features of that school's workspace. Account emails are used to sign in and identify the right person. Contact messages are used to respond to your enquiry."],
  ["School-level separation", "Records are scoped to the school they belong to. Server-side checks restrict administrators, teachers, students and parents to the information their role and account allow. Platform-level administration is limited to the platform owner."],
  ["Passwords and sessions", "Passwords are stored as salted scrypt hashes, never as plain text. Sessions are held in secure HTTP-only cookies and expire automatically. Resetting a password or changing school status can revoke active sessions."],
  ["Files and study materials", "Files uploaded to a school workspace are stored in school-specific storage and are only shown to users whose role and class scope allow them. Uploaded files are validated by type, size and content signature."],
  ["Retention and deletion", "School records remain available for the school's academic history. A school administrator can soft-delete student records while preserving history. Platform-level permanent deletion of a school is a restricted, explicit action that removes that school's associated records."],
  ["Your choices", "To ask about information in a school workspace, contact that school office first. For questions about this website or a contact message, use the contact form."],
];

export default function PrivacyPage() {
  return (
    <>
      <SiteHeader />
      <main id="main-content" className="bg-paper text-ink">
        <section className="mk-grid-bg border-b border-line">
          <div className="marketing-wrap py-14 sm:py-18">
            <p className="mk-eyebrow">Legal</p>
            <h1 className="display-title mt-5 max-w-3xl">Privacy policy</h1>
            <p className="lede-dark max-w-2xl">
              A plain-language summary of how information is handled on SikhyaSetu.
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
              Questions about this policy? <Link href="/contact" className="font-semibold text-forest underline underline-offset-4">Contact us</Link>.
              <span className="mt-1 block text-xs text-muted">{BUSINESS_INFO.location}</span>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
