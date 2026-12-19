import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/marketing/SiteLayout";
import { Icon } from "@/components/ui";
import { BUSINESS_INFO } from "@/lib/business-info";

export const metadata: Metadata = {
  title: "About",
  description:
    "SikhyaSetu is a school management platform built for schools in Nepal — bringing student records, attendance, examinations, fees and communication into one dependable workspace.",
};

const values = [
  ["Clarity over clutter", "School staff should not need a manual to find a student, mark a register or print a marksheet. Every screen should make the next step obvious."],
  ["Trust in the records", "A school's data is sensitive and important. Access is role-based, school-scoped and checked on the server — not just hidden in the interface."],
  ["Built for local context", "Nepali academic years, NPR fee amounts, letter grades and GPA are part of the structure, not something bolted on later."],
  ["Craft that lasts", "We prefer a small number of dependable workflows done properly over a long list of half-finished features."],
];

export default function AboutPage() {
  return (
    <>
      <SiteHeader />
      <main id="main-content" className="bg-paper text-ink">
        <section className="mk-grid-bg border-b border-line">
          <div className="marketing-wrap py-16 sm:py-20 lg:py-24">
            <p className="mk-eyebrow">About SikhyaSetu</p>
            <h1 className="display-title mt-5 max-w-4xl">
              A bridge between the school office and the people it serves.
            </h1>
            <p className="lede-dark max-w-2xl">
              <em>Sikhya</em> means education. <em>Setu</em> means bridge. SikhyaSetu is being
              built to connect the records a school keeps every day with the administrators,
              teachers, students and parents who depend on them.
            </p>
          </div>
        </section>

        <section className="mk-section border-b border-line">
          <div className="marketing-wrap grid gap-10 lg:grid-cols-2 lg:gap-16">
            <div>
              <p className="mk-eyebrow">Why we are building it</p>
              <h2 className="mk-h2 mt-4">Schools deserve software that fits how they actually work.</h2>
              <div className="mt-5 space-y-4 text-sm leading-7 text-inksoft">
                <p>
                  In many schools, the admission register lives in one book, attendance in
                  another, marks in a spreadsheet, and fee records in a receipt pad. When a
                  parent asks a question or a result needs to be published, someone has to
                  reconcile all of them by hand.
                </p>
                <p>
                  SikhyaSetu brings those records together. A student admitted once appears
                  in the class register, the attendance sheet, the exam marksheet and the
                  fee ledger. A teacher marks attendance once and the office can see it. A
                  parent sees the same result the school has published.
                </p>
                <p>
                  We are building the platform in Nepal, for schools in Nepal, with a
                  structure that can adapt as schools grow and as institutions work across
                  more than one campus.
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-[14px] border border-line bg-surface p-6">
                <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-forest-soft text-forest">
                  <Icon name="cap" className="h-5 w-5" />
                </span>
                <h3 className="mt-4 text-sm font-bold text-ink">Our mission</h3>
                <p className="mt-2 text-[13px] leading-6 text-inksoft">
                  Give every school a dependable, affordable digital record system that
                  reduces paperwork and keeps the whole school community on the same page.
                </p>
              </div>
              <div className="rounded-[14px] border border-line bg-surface p-6">
                <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-saffron-soft text-saffron-dark">
                  <Icon name="eye" className="h-5 w-5" />
                </span>
                <h3 className="mt-4 text-sm font-bold text-ink">Our vision</h3>
                <p className="mt-2 text-[13px] leading-6 text-inksoft">
                  A future where no school in Nepal loses a school day to paperwork — and
                  where every student, parent and teacher can see the information they need.
                </p>
              </div>
              <div className="rounded-[14px] border border-line bg-surface p-6 sm:col-span-2">
                <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-info-soft text-info">
                  <Icon name="shield" className="h-5 w-5" />
                </span>
                <h3 className="mt-4 text-sm font-bold text-ink">Where we are today</h3>
                <p className="mt-2 text-[13px] leading-6 text-inksoft">
                  SikhyaSetu is an active product with working school and platform dashboards.
                  Onboarding is handled personally while we work closely with schools. We do
                  not publish customer counts, testimonials or partnerships until they are
                  real and verified.
                </p>
                <p className="mt-3 text-xs text-muted">Location: {BUSINESS_INFO.location}</p>
              </div>
            </div>
          </div>
        </section>

        <section className="mk-section border-b border-line bg-surface">
          <div className="marketing-wrap">
            <div className="max-w-2xl">
              <p className="mk-eyebrow">What we value</p>
              <h2 className="mk-h2 mt-4">Four principles behind every screen.</h2>
            </div>
            <div className="mt-10 grid gap-4 sm:grid-cols-2">
              {values.map(([title, body], i) => (
                <article key={title} className="mk-card">
                  <span className="font-editorial text-xl font-semibold text-saffron-dark">0{i + 1}</span>
                  <h3 className="mt-3 text-[15px] font-bold text-ink">{title}</h3>
                  <p className="mt-2 text-[13px] leading-6 text-inksoft">{body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-forest-deep text-paper">
          <div className="marketing-wrap flex flex-col gap-6 py-14 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="mk-eyebrow-light">Work with us</p>
              <h2 className="mt-3 max-w-2xl font-editorial text-2xl font-semibold sm:text-3xl">
                If your school is ready to leave the paperwork behind, let&apos;s talk.
              </h2>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/contact" className="mk-btn-light">Contact us <span aria-hidden="true">→</span></Link>
              <Link href="/features" className="mk-btn-outline-light">Explore features</Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
