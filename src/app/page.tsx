import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { subscriptionPlans } from "@/db/schema";
import { SiteHeader, SiteFooter } from "@/components/marketing/SiteLayout";
import { ProductPreview } from "@/components/marketing/ProductPreview";
import { Icon } from "@/components/ui";

export const dynamic = "force-dynamic";

const features = [
  { icon: "cap", title: "Student information", body: "Admission details, guardian contacts, class placement and a complete academic history in one profile." },
  { icon: "users", title: "Teacher management", body: "Staff records, qualifications, subject assignments and class-teacher responsibilities." },
  { icon: "clipboard", title: "Attendance management", body: "A daily register for Present, Late, Absent and Leave — with class and student-level reports." },
  { icon: "book", title: "Classes & sections", body: "Structure the school from ECD to Grade 10, with sections and subject-teacher mapping." },
  { icon: "file", title: "Subjects", body: "A clean subject list with codes, class assignments and teacher ownership." },
  { icon: "calendar", title: "Examinations", body: "Schedule exams, configure subjects, full marks, practical marks and pass marks per class." },
  { icon: "pen", title: "Marks & results", body: "Validated mark entry, configurable grading bands, GPA calculation and published results." },
  { icon: "printer", title: "Marksheets", body: "Print-ready marksheets generated from the same records — no re-typing in spreadsheets." },
  { icon: "database", title: "Fee management", body: "Fee categories, class structures, invoices, partial or full payments and printable receipts." },
  { icon: "bell", title: "Parent communication", body: "Class and school notices plus study notes, visible to the right students and parents." },
  { icon: "chart", title: "Academic reporting", body: "Student lists, class-wise summaries, attendance, results, grade distribution and CSV exports." },
  { icon: "shield", title: "Multi-school management", body: "A platform console for schools, approvals, subscriptions, plans, users and audit logs." },
];

const steps = [
  { n: "01", title: "Start a conversation", body: "Tell us about your school, the classes you run and the records you want to bring online." },
  { n: "02", title: "Your school is created", body: "We register your institution on the platform and set up an administrator login for your office." },
  { n: "03", title: "Configure the academic year", body: "Add your academic year, classes, sections, subjects and grading rules in a guided setup." },
  { n: "04", title: "Add your people", body: "Create teacher and student records, assign subjects, and issue student, teacher and parent logins." },
  { n: "05", title: "Run the school day", body: "Mark attendance, enter marks, publish results, collect fees and share notices from one workspace." },
];

const roles = [
  { icon: "grid", title: "School administrators", body: "A live picture of enrolment, attendance, results and fees — with one place to manage staff, classes and settings.", href: "/solutions#administrators" },
  { icon: "pen", title: "Teachers", body: "See assigned classes, mark attendance, enter marks for your subjects and share notes without chasing paperwork.", href: "/solutions#teachers" },
  { icon: "cap", title: "Students", body: "Check attendance, results, exam routines, fee status and class materials from a simple personal portal.", href: "/solutions#students" },
  { icon: "user", title: "Parents", body: "Follow your child's attendance, academic progress, fee status and school notices — without waiting for a phone call.", href: "/solutions#parents" },
  { icon: "shield", title: "Education organizations", body: "Oversee multiple schools from a separate platform console with approvals, plans and clear audit trails.", href: "/solutions#organizations" },
];

const faqs = [
  { q: "How do I register a school on SikhyaSetu?", a: "Onboarding is handled personally so your academic structure and accounts are set up correctly. Send us a message through the contact page and we will discuss your school, then create the school and its administrator login." },
  { q: "How do administrator, teacher, student and parent accounts work?", a: "Each person receives their own login. School administrators create teacher, student and parent accounts from User Management. Teachers only see their assigned classes and subjects, students see their own records, and parents see only their linked children." },
  { q: "How do teachers use the system day to day?", a: "Teachers open their dashboard to see assigned classes, mark attendance for their classes, enter marks for subjects they teach, view results, and publish notes or class notices." },
  { q: "How do students access their information?", a: "Students sign in with the account created by their school. They can view their attendance, published results, marksheets, exam routine, fee invoices and shared study notes." },
  { q: "How do parents access student information?", a: "Parents sign in with their own account. The school links each parent account to one or more children, and the parent only sees information for those linked children." },
  { q: "Is school data kept separate from other schools?", a: "Yes. Every school's records are scoped to that school, and server-side checks enforce access on every page, action and API route. Platform-level tools are restricted to the platform owner." },
  { q: "What subscription plans are available?", a: "The platform currently has Free, Basic, Professional and Enterprise plans configured in NPR. Your final plan, onboarding and billing details are confirmed with the school before launch." },
  { q: "What support is available?", a: "Use the contact form to reach the SikhyaSetu team for onboarding, account or technical questions. Your school office can reset student, teacher and parent passwords from User Management." },
];

function npr(paisa: number) {
  return new Intl.NumberFormat("en-NP", { style: "currency", currency: "NPR", maximumFractionDigits: 0 }).format(paisa / 100);
}

async function getActivePlans() {
  try {
    return await db
      .select()
      .from(subscriptionPlans)
      .where(eq(subscriptionPlans.isActive, true))
      .orderBy(asc(subscriptionPlans.sortOrder), asc(subscriptionPlans.id));
  } catch {
    return [];
  }
}

export default async function HomePage() {
  const plans = await getActivePlans();

  return (
    <>
      <SiteHeader />

      <main id="main-content" className="bg-paper text-ink">
        {/* Hero */}
        <section className="mk-grid-bg border-b border-line">
          <div className="marketing-wrap grid gap-12 py-14 sm:py-20 lg:grid-cols-[0.92fr_1.08fr] lg:items-center lg:gap-14 lg:py-24">
            <div>
              <p className="mk-eyebrow">School management for Nepal</p>
              <h1 className="display-title mt-5 max-w-xl text-ink">
                One connected platform for{" "}
                <span className="text-forest">smarter school management.</span>
              </h1>
              <p className="lede-dark max-w-lg">
                Manage students, teachers, attendance, examinations, fees and everyday
                school operations from one simple, reliable workspace — built for
                administrators, teachers, students and parents.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link href="/contact" className="mk-btn">
                  Get started <span aria-hidden="true">→</span>
                </Link>
                <Link href="/features" className="mk-btn-secondary">
                  Explore features
                </Link>
              </div>

              <div className="mt-9 flex flex-wrap gap-x-6 gap-y-2 text-[12px] font-semibold text-inksoft">
                <span className="inline-flex items-center gap-1.5"><Icon name="check" className="h-3.5 w-3.5 text-forest" /> Role-based access</span>
                <span className="inline-flex items-center gap-1.5"><Icon name="check" className="h-3.5 w-3.5 text-forest" /> School-scoped data</span>
                <span className="inline-flex items-center gap-1.5"><Icon name="check" className="h-3.5 w-3.5 text-forest" /> NPR &amp; Nepali grading</span>
              </div>

              <p className="mt-9 max-w-md border-t border-line pt-5 text-xs leading-6 text-muted">
                Built around the records a school keeps every day — from the admission
                register to the final marksheet.
              </p>
            </div>

            <div id="preview" className="min-w-0">
              <ProductPreview />
            </div>
          </div>
        </section>

        {/* Trust strip */}
        <section className="border-b border-line bg-surface">
          <div className="marketing-wrap grid gap-6 py-8 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["shield", "School-scoped by design", "Each school's records stay isolated on every query and action."],
              ["users", "Four roles, one record", "Admin, teacher, student and parent views built on the same data."],
              ["chart", "Nepali grading & GPA", "Letter grades, grade points and pass rules you can configure."],
              ["database", "Secure file storage", "Notes and materials stored per school with validated uploads."],
            ].map(([icon, title, body]) => (
              <div key={title} className="flex gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-forest-soft text-forest">
                  <Icon name={icon} className="h-4 w-4" />
                </span>
                <div>
                  <div className="text-[13px] font-bold text-ink">{title}</div>
                  <div className="mt-1 text-xs leading-5 text-muted">{body}</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Features */}
        <section id="features" className="mk-section border-b border-line">
          <div className="marketing-wrap">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div className="max-w-2xl">
                <p className="mk-eyebrow">Everything the school office runs on</p>
                <h2 className="mk-h2 mt-4">The records that matter, in one place.</h2>
                <p className="mk-lede mt-4">
                  Not a collection of disconnected tools. One set of records that the
                  office, teachers, students and parents can all work from.
                </p>
              </div>
              <Link href="/features" className="marketing-link shrink-0">
                See all features <span aria-hidden="true">→</span>
              </Link>
            </div>

            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {features.map((f) => (
                <article key={f.title} className="mk-card">
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-forest-soft text-forest">
                    <Icon name={f.icon} className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 text-[15px] font-bold tracking-[-0.01em] text-ink">{f.title}</h3>
                  <p className="mt-2 text-[13px] leading-6 text-inksoft">{f.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="mk-section border-b border-line bg-surface">
          <div className="marketing-wrap">
            <div className="max-w-2xl">
              <p className="mk-eyebrow">How onboarding works</p>
              <h2 className="mk-h2 mt-4">From first conversation to the first register.</h2>
              <p className="mk-lede mt-4">
                A guided setup, not a self-serve maze. We help your school get the
                academic structure and accounts right from day one.
              </p>
            </div>

            <ol className="mt-10 grid gap-4 md:grid-cols-5">
              {steps.map((s) => (
                <li key={s.n} className="rounded-[14px] border border-line bg-paper p-5">
                  <span className="font-editorial text-2xl font-semibold text-saffron-dark">{s.n}</span>
                  <h3 className="mt-3 text-sm font-bold text-ink">{s.title}</h3>
                  <p className="mt-2 text-xs leading-6 text-inksoft">{s.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Solutions by role */}
        <section id="solutions" className="mk-section border-b border-line">
          <div className="marketing-wrap">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div className="max-w-2xl">
                <p className="mk-eyebrow">Built for every person in the school</p>
                <h2 className="mk-h2 mt-4">One platform. Five clear views.</h2>
                <p className="mk-lede mt-4">
                  Everyone sees what they need for their role — nothing more, nothing
                  less. Switch the preview above to see how each dashboard feels.
                </p>
              </div>
              <Link href="/solutions" className="marketing-link shrink-0">
                Explore solutions <span aria-hidden="true">→</span>
              </Link>
            </div>

            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {roles.map((r) => (
                <Link key={r.title} href={r.href} className="mk-card group flex flex-col">
                  <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-saffron-soft text-saffron-dark">
                    <Icon name={r.icon} className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 text-[15px] font-bold text-ink">{r.title}</h3>
                  <p className="mt-2 flex-1 text-[13px] leading-6 text-inksoft">{r.body}</p>
                  <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-forest">
                    Learn more <span aria-hidden="true" className="transition-transform group-hover:translate-x-0.5">→</span>
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* Pricing preview */}
        <section id="pricing" className="mk-section border-b border-line bg-surface">
          <div className="marketing-wrap">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div className="max-w-2xl">
                <p className="mk-eyebrow">Plans in Nepalese Rupees</p>
                <h2 className="mk-h2 mt-4">A plan for the size of your school.</h2>
                <p className="mk-lede mt-4">
                  Start free, then move up as your records and workflows grow. Plans
                  below are the active plans configured on the platform.
                </p>
              </div>
              <Link href="/pricing" className="marketing-link shrink-0">
                Compare plans <span aria-hidden="true">→</span>
              </Link>
            </div>

            {plans.length === 0 ? (
              <div className="mt-10 rounded-[14px] border border-line bg-paper p-6">
                <p className="text-sm text-inksoft">Plan pricing is configured per school. <Link href="/contact" className="font-semibold text-forest underline">Talk to us</Link> for a quote.</p>
              </div>
            ) : (
              <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                {plans.slice(0, 4).map((p) => (
                  <article key={p.id} className="flex flex-col rounded-[14px] border border-line bg-paper p-5">
                    <h3 className="text-base font-extrabold text-ink">{p.name}</h3>
                    <div className="mt-3 flex items-baseline gap-1">
                      <span className="text-2xl font-extrabold tracking-[-0.03em] text-ink">{npr(p.monthlyPaisa)}</span>
                      <span className="text-xs text-muted">/ month</span>
                    </div>
                    <p className="mt-1 text-xs text-muted">{p.studentLimit ? `Up to ${p.studentLimit} students` : "Unlimited students"}</p>
                    <ul className="mt-4 flex-1 space-y-2 text-xs leading-5 text-inksoft">
                      {(p.features ?? "").split("\n").filter(Boolean).slice(0, 4).map((line) => (
                        <li key={line} className="flex gap-2">
                          <Icon name="check" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest" />
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                    <Link href="/contact" className="mt-5 inline-flex items-center gap-1 text-xs font-bold text-forest">
                      Discuss {p.name} <span aria-hidden="true">→</span>
                    </Link>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="mk-section border-b border-line">
          <div className="marketing-wrap grid gap-10 lg:grid-cols-[0.75fr_1.25fr]">
            <div>
              <p className="mk-eyebrow">Questions, answered</p>
              <h2 className="mk-h2 mt-4">Before you bring your school online.</h2>
              <p className="mk-lede mt-4">
                Practical answers about onboarding, accounts, data privacy and plans.
              </p>
              <Link href="/contact" className="marketing-link mt-5">
                Still have a question? <span aria-hidden="true">→</span>
              </Link>
            </div>
            <div className="mk-faq divide-y divide-line border-y border-line">
              {faqs.map((f) => (
                <details key={f.q} className="group py-5">
                  <summary className="flex cursor-pointer items-center justify-between gap-4 text-left">
                    <span className="text-sm font-bold text-ink">{f.q}</span>
                    <span className="faq-plus flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-line text-muted" aria-hidden="true">+</span>
                  </summary>
                  <p className="mt-3 max-w-2xl pr-8 text-[13px] leading-6 text-inksoft">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="bg-forest-deep text-paper">
          <div className="marketing-wrap grid gap-8 py-16 md:grid-cols-[1.2fr_0.8fr] md:items-center md:py-20">
            <div>
              <p className="mk-eyebrow-light">Bring your school online</p>
              <h2 className="mt-4 max-w-2xl font-editorial text-[2.2rem] font-semibold leading-[1.08] tracking-[-0.02em] sm:text-[2.8rem]">
                Spend less time on paperwork. More on the school day.
              </h2>
              <p className="mt-4 max-w-xl text-sm leading-7 text-paper/65">
                Tell us how your office keeps records today and we will show you what
                changes when they live in one connected workspace.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 md:justify-end">
              <Link href="/contact" className="mk-btn-light">Talk to us <span aria-hidden="true">→</span></Link>
              <Link href="/login" className="mk-btn-outline-light">School login</Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
