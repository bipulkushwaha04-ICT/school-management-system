import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/marketing/SiteLayout";
import { Icon } from "@/components/ui";

export const metadata: Metadata = {
  title: "Solutions",
  description:
    "See how SikhyaSetu works for school administrators, teachers, students, parents and education organizations.",
};

const solutions = [
  {
    id: "administrators",
    eyebrow: "For school administrators",
    title: "Run the whole school from one reliable record.",
    body: "Stop reconciling attendance registers, mark sheets and fee books across separate files. SikhyaSetu gives your office one place to manage people, academics and money.",
    points: [
      "Student admissions, profiles, class placement and academic history",
      "Teacher records, subject assignments and class-teacher roles",
      "Academic years, classes, sections, subjects and grading rules",
      "Attendance monitoring, examination publishing and report exports",
      "Fee structures, invoices, payments, receipts and outstanding balances",
      "User accounts for teachers, students and parents with password resets",
    ],
    icon: "grid",
  },
  {
    id: "teachers",
    eyebrow: "For teachers",
    title: "Spend less time on registers and mark sheets.",
    body: "Teachers only see the classes and subjects they are assigned. That keeps the workspace focused on the work they actually need to do each day.",
    points: [
      "A dashboard of assigned classes, subjects and pending mark entry",
      "Mark attendance for assigned classes in a few taps",
      "Enter theory and practical marks with validation against full marks",
      "View results for assigned classes once marks are complete",
      "Share notes, links and files with assigned classes",
      "Publish class notices and keep a personal profile",
    ],
    icon: "pen",
  },
  {
    id: "students",
    eyebrow: "For students",
    title: "Know where you stand, without asking the office.",
    body: "Students sign in to a personal portal that only shows their own information — attendance, results, fees and class materials.",
    points: [
      "Personal profile and class information",
      "Attendance percentage and recent daily entries",
      "Published results, subject grades and printable marksheets",
      "Exam routine and notices for their class",
      "Fee invoices and payment status",
      "Study notes and materials shared with their class",
    ],
    icon: "cap",
  },
  {
    id: "parents",
    eyebrow: "For parents",
    title: "Stay close to your child's school day.",
    body: "Parent accounts are linked to their children by the school. Parents see a clear, simple view of attendance, progress, fees and announcements — and nothing else.",
    points: [
      "Attendance summary and recent entries for each linked child",
      "Published examination results and marksheets",
      "Fee invoices, payments and outstanding balance",
      "School and class notices that apply to their child",
      "Exam routine and shared study materials",
      "Simple account and password management",
    ],
    icon: "user",
  },
  {
    id: "organizations",
    eyebrow: "For education organizations",
    title: "Oversee multiple schools from a separate platform console.",
    body: "The platform owner has a dedicated super-admin area, separate from any individual school dashboard. It is built for oversight, not for reading school records.",
    points: [
      "Register schools and manage approvals and operational status",
      "Create, reset and reassign school administrator logins",
      "Configure subscription plans and assign plans to schools",
      "View platform-level analytics and export CSV reports",
      "Review an audit trail of platform and school actions",
      "Manage platform settings, profile and security",
    ],
    icon: "shield",
  },
];

export default function SolutionsPage() {
  return (
    <>
      <SiteHeader />
      <main id="main-content" className="bg-paper text-ink">
        <section className="mk-grid-bg border-b border-line">
          <div className="marketing-wrap py-16 sm:py-20 lg:py-24">
            <p className="mk-eyebrow">Solutions</p>
            <h1 className="display-title mt-5 max-w-4xl">
              The right view for every person in the school.
            </h1>
            <p className="lede-dark max-w-2xl">
              SikhyaSetu is one platform with five distinct experiences. Each role gets
              the information and actions it needs — and nothing beyond its permissions.
            </p>
          </div>
        </section>

        <div className="marketing-wrap space-y-6 py-16 sm:py-20">
          {solutions.map((s, index) => (
            <section
              key={s.id}
              id={s.id}
              className={`scroll-mt-24 rounded-[18px] border border-line bg-surface p-7 sm:p-10 ${
                index % 2 === 1 ? "lg:ml-10" : "lg:mr-10"
              }`}
            >
              <div className="grid gap-8 lg:grid-cols-[1fr_1fr] lg:gap-12">
                <div>
                  <span className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-forest-soft text-forest">
                    <Icon name={s.icon} className="h-5 w-5" />
                  </span>
                  <p className="mk-eyebrow mt-5">{s.eyebrow}</p>
                  <h2 className="mt-3 font-editorial text-[1.9rem] font-semibold leading-[1.12] tracking-[-0.02em] text-ink sm:text-[2.3rem]">
                    {s.title}
                  </h2>
                  <p className="mt-4 text-sm leading-7 text-inksoft">{s.body}</p>
                  <Link href="/contact" className="marketing-link mt-6">
                    Discuss for your school <span aria-hidden="true">→</span>
                  </Link>
                </div>
                <ul className="grid gap-3 self-center">
                  {s.points.map((point) => (
                    <li key={point} className="flex gap-3 rounded-[10px] bg-paper px-3.5 py-3 text-[13px] leading-6 text-inksoft">
                      <Icon name="check" className="mt-1 h-4 w-4 shrink-0 text-forest" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          ))}
        </div>

        <section className="border-t border-line bg-forest-deep text-paper">
          <div className="marketing-wrap flex flex-col gap-6 py-14 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="mk-eyebrow-light">See it with your records</p>
              <h2 className="mt-3 max-w-2xl font-editorial text-2xl font-semibold sm:text-3xl">
                We will walk through the parts that matter to your school.
              </h2>
            </div>
            <Link href="/contact" className="mk-btn-light shrink-0">Talk to us <span aria-hidden="true">→</span></Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
