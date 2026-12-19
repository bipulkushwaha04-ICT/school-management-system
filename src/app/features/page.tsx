import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/marketing/SiteLayout";
import { Icon } from "@/components/ui";

export const metadata: Metadata = {
  title: "Features",
  description:
    "Explore SikhyaSetu features for schools in Nepal — student and teacher records, attendance, classes, subjects, examinations, results, fees, notices and reporting.",
};

const groups = [
  {
    title: "Core school records",
    intro: "The people and structure of your school, kept accurate from admission onward.",
    items: [
      ["cap", "Student information", "Admission number, personal details, guardian contacts, class and section placement, and a full academic history for every student."],
      ["users", "Teacher & staff records", "Employee numbers, qualifications, contact details, joining dates and active or inactive status."],
      ["book", "Classes & sections", "Classes from ECD to Grade 10, multiple sections, and subject-teacher assignments including class teachers."],
      ["file", "Subjects", "A school-wide subject list with codes and per-class teacher ownership."],
    ],
  },
  {
    title: "Daily school operations",
    intro: "The work that happens every day — fast to record, easy to review.",
    items: [
      ["clipboard", "Attendance register", "Mark Present, Late, Absent or Leave for a class or section. Reports show percentages against your minimum attendance rule."],
      ["bell", "Notices & announcements", "Publish whole-school, class or section notices with priority and optional expiry dates. Teachers can post to their assigned classes."],
      ["folder", "Notes & study materials", "Share text notes, web links and files up to 15 MB with a class, section or subject. Students and parents only see what applies to them."],
      ["chart", "Reports & exports", "Student lists, class-wise summaries, attendance, exam results, subject-wise performance, grade distribution, teacher lists and academic year summaries — with CSV exports."],
    ],
  },
  {
    title: "Academics, exams & fees",
    intro: "From the first unit test to the final marksheet and fee receipt.",
    items: [
      ["calendar", "Examinations", "Create exams for an academic year, configure subjects per class with full marks, practical marks and pass marks, or bulk-add assigned subjects."],
      ["pen", "Marks entry & results", "Whole-number mark entry validated against full marks, all-or-nothing saves, configurable grading bands, GPA and pass/fail rules."],
      ["printer", "Marksheets", "Print-ready marksheets generated directly from stored results — no separate spreadsheet to maintain."],
      ["database", "Fee management", "Fee categories, class fee structures, student invoices, partial or full payments, printable receipts and outstanding balances."],
    ],
  },
];

export default function FeaturesPage() {
  return (
    <>
      <SiteHeader />
      <main id="main-content" className="bg-paper text-ink">
        <section className="mk-grid-bg border-b border-line">
          <div className="marketing-wrap py-16 sm:py-20 lg:py-24">
            <p className="mk-eyebrow">Features</p>
            <h1 className="display-title mt-5 max-w-4xl">
              The work a school office actually does.
            </h1>
            <p className="lede-dark max-w-2xl">
              Student records, the daily register, exams, fees and the notices that go
              home — kept together instead of spread across notebooks and spreadsheets.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/contact" className="mk-btn">Talk to us <span aria-hidden="true">→</span></Link>
              <Link href="/pricing" className="mk-btn-secondary">See plans</Link>
            </div>
          </div>
        </section>

        <div className="marketing-wrap space-y-16 py-16 sm:py-20">
          {groups.map((group) => (
            <section key={group.title}>
              <div className="max-w-2xl">
                <h2 className="mk-h2 text-[1.8rem] sm:text-[2.2rem]">{group.title}</h2>
                <p className="mt-3 text-sm leading-7 text-inksoft">{group.intro}</p>
              </div>
              <div className="mt-7 grid gap-4 sm:grid-cols-2">
                {group.items.map(([icon, title, body]) => (
                  <article key={title} className="mk-card flex gap-4">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-forest-soft text-forest">
                      <Icon name={icon} className="h-5 w-5" />
                    </span>
                    <div>
                      <h3 className="text-[15px] font-bold text-ink">{title}</h3>
                      <p className="mt-1.5 text-[13px] leading-6 text-inksoft">{body}</p>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>

        <section className="border-t border-line bg-surface">
          <div className="marketing-wrap py-14">
            <div className="flex flex-col gap-6 rounded-[16px] border border-line bg-paper p-7 sm:p-9 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="mk-eyebrow">Multi-school platform</p>
                <h2 className="mt-3 font-editorial text-2xl font-semibold text-ink sm:text-3xl">
                  One platform console for every school you run.
                </h2>
                <p className="mt-2 max-w-2xl text-sm leading-7 text-inksoft">
                  Register schools, manage approvals and operational status, create school
                  administrator logins, assign plans and subscriptions, review platform
                  analytics and keep a searchable audit trail.
                </p>
              </div>
              <Link href="/solutions#organizations" className="marketing-btn shrink-0">
                Platform capabilities <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
