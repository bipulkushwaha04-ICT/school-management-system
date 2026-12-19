import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { isPlatformAdminUser } from "@/lib/platform-identity";
import { login } from "@/actions/auth";
import { Icon, Flash } from "@/components/ui";
import { SchoolMark } from "@/components/SchoolMark";
import { LoginForm } from "./LoginForm";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Sign in",
  description: "Sign in to your SikhyaSetu school workspace.",
};

const highlights = [
  { icon: "cap", title: "One school record", detail: "Students, staff, classes and academic history stay connected." },
  { icon: "clipboard", title: "Daily work, simplified", detail: "Attendance, marks, fees and notices in one workspace." },
  { icon: "shield", title: "Role-based access", detail: "Administrators, teachers, students and parents each see the right view." },
  { icon: "chart", title: "Results that add up", detail: "Nepali grading, GPA and print-ready marksheets." },
];

export default async function PortalPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getSessionUser();
  const sp = await searchParams;

  const requestedNext = typeof sp.next === "string" ? sp.next : "";
  const safeNext =
    requestedNext.startsWith("/") && !requestedNext.startsWith("//")
      ? requestedNext
      : null;

  if (user) {
    redirect(
      isPlatformAdminUser(user)
        ? "/superadmin"
        : safeNext ?? "/dashboard",
    );
  }

  const err = typeof sp.err === "string" ? sp.err : "";
  const email = typeof sp.email === "string" ? sp.email.slice(0, 254) : "";

  return (
    <div className="min-h-screen bg-paper lg:grid lg:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)]">
      <aside className="relative hidden overflow-hidden bg-forest-deep px-10 py-10 text-paper lg:flex lg:flex-col xl:px-16">
        <div className="pointer-events-none absolute inset-0 opacity-[0.12]" aria-hidden="true" style={{ backgroundImage: "linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)", backgroundSize: "48px 48px" }} />
        <div className="relative flex items-center gap-3">
          <SchoolMark light large />
          <div>
            <div className="font-display text-2xl font-extrabold tracking-[-0.02em]">SikhyaSetu</div>
            <div className="mt-0.5 text-[10px] font-bold uppercase tracking-[0.2em] text-saffron">School management</div>
          </div>
        </div>

        <div className="relative my-auto max-w-lg py-12">
          <p className="mk-eyebrow-light">One secure workspace</p>
          <h1 className="mt-5 font-editorial text-[2.7rem] font-semibold leading-[1.06] tracking-[-0.025em] xl:text-[3.3rem]">
            Your school,
            <br />
            <span className="text-saffron">in one place.</span>
          </h1>
          <p className="mt-5 max-w-md text-sm leading-7 text-paper/65">
            Sign in to see the records, classes and tasks that belong to your role — from
            the first attendance mark to the final marksheet.
          </p>
          <ul className="mt-9 grid gap-3 sm:grid-cols-2">
            {highlights.map((item) => (
              <li key={item.title} className="rounded-[12px] border border-paper/10 bg-paper/[0.055] p-4">
                <span className="flex h-8 w-8 items-center justify-center rounded-[9px] border border-paper/10 bg-paper/10">
                  <Icon name={item.icon} className="h-4 w-4 text-saffron" />
                </span>
                <div className="mt-3 text-[13px] font-bold text-paper">{item.title}</div>
                <div className="mt-1 text-[11px] leading-5 text-paper/55">{item.detail}</div>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative flex flex-wrap items-center justify-between gap-3 border-t border-paper/10 pt-5 text-[11px] text-paper/45">
          <span>Built for Nepal&apos;s schools · ECD – Grade 10</span>
          <span className="inline-flex items-center gap-1.5"><Icon name="lock" className="h-3.5 w-3.5" /> School-scoped access</span>
        </div>
      </aside>

      <main id="main-content" className="flex min-h-screen flex-col">
        <header className="flex items-center justify-between gap-4 px-5 py-5 sm:px-10">
          <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-inksoft transition-colors hover:text-forest">
            <Icon name="back" className="h-3.5 w-3.5" /> Back to website
          </Link>
          <span className="hidden items-center gap-1.5 text-[11px] font-semibold text-muted sm:inline-flex">
            <Icon name="lock" className="h-3.5 w-3.5" /> Secure sign in
          </span>
        </header>

        <div className="flex flex-1 items-center justify-center px-5 pb-12 sm:px-8">
          <div className="fade-up w-full max-w-[430px]">
            <div className="mb-7 flex items-center gap-3 lg:hidden">
              <SchoolMark large />
              <div>
                <div className="font-display text-xl font-extrabold tracking-[-0.02em] text-ink">SikhyaSetu</div>
                <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">School management</div>
              </div>
            </div>

            <div className="rounded-[16px] border border-line bg-surface p-6 shadow-[var(--shadow-card)] sm:p-8">
              <div className="mb-6">
                <p className="mk-eyebrow">Welcome back</p>
                <h2 className="mt-3 font-display text-[1.75rem] font-extrabold tracking-[-0.025em] text-ink">Sign in to your school</h2>
                <p className="mt-2 text-sm leading-6 text-muted">
                  Use the account your school administrator created for you.
                </p>
              </div>

              <LoginForm action={login} error={err} next={safeNext} defaultEmail={email} />

              <div className="mt-6 border-t border-line pt-5 text-xs leading-5 text-muted">
                Forgot your password? Ask your school office — administrators can reset student,
                teacher and parent passwords from User Management.
              </div>
            </div>

            <div className="mt-5 flex items-center justify-center gap-2 text-[11px] text-muted">
              <Icon name="clock" className="h-3.5 w-3.5" /> Sessions expire after 7 days of inactivity.
            </div>
            <p className="mt-3 text-center text-[11px] text-muted">
              Students · Parents · Teachers · Administrators
            </p>
          </div>
        </div>
      </main>

      <Flash />
    </div>
  );
}
