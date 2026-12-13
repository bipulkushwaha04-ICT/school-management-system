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
};

const features = [
  {
    icon: "cap",
    title: "Students & staff",
    detail: "One record from admission to results.",
  },
  {
    icon: "clipboard",
    title: "Attendance",
    detail: "Mark once, report everywhere.",
  },
  {
    icon: "file",
    title: "Exams & marksheets",
    detail: "Nepal grading, GPA and print-ready sheets.",
  },
  {
    icon: "bell",
    title: "Notes & notices",
    detail: "The right material, for the right class.",
  },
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
    <div className="min-h-screen bg-surface lg:grid lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)]">
      {/* Brand panel */}
      <aside className="relative hidden overflow-hidden bg-forest-deep px-10 py-12 text-white lg:flex lg:flex-col xl:px-16 xl:py-14">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_18%_8%,rgba(217,148,42,0.22),transparent_38%),radial-gradient(circle_at_88%_82%,rgba(255,255,255,0.08),transparent_42%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-36 -top-40 h-[28rem] w-[28rem] rounded-full border border-white/10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-48 -left-28 h-[30rem] w-[30rem] rounded-full border border-white/[0.07]"
        />

        <div className="relative flex items-center gap-3.5">
          <SchoolMark light large />
          <div>
            <div className="font-display text-2xl font-bold tracking-tight">
              ShikshaSetu
            </div>
            <div className="mt-0.5 text-[10px] font-bold uppercase tracking-[0.22em] text-saffron">
              School management
            </div>
          </div>
        </div>

        <div className="relative my-auto max-w-xl py-14">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-white/70">
            <span className="h-1.5 w-1.5 rounded-full bg-saffron" />
            One secure workspace
          </span>

          <h1 className="mt-6 font-display text-4xl font-bold leading-[1.08] tracking-[-0.02em] xl:text-5xl">
            Your school,
            <br />
            <span className="text-saffron">in one place.</span>
          </h1>

          <p className="mt-5 max-w-md text-sm leading-7 text-white/65">
            Students, teachers, parents and administrators work from the same
            trusted record — from the first attendance mark to the final
            marksheet.
          </p>

          <ul className="mt-9 grid max-w-lg gap-3 sm:grid-cols-2">
            {features.map((feature) => (
              <li
                key={feature.title}
                className="rounded-xl border border-white/10 bg-white/[0.055] p-4 backdrop-blur-[1px]"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/10">
                  <Icon name={feature.icon} className="h-4 w-4 text-saffron" />
                </span>
                <div className="mt-3 text-sm font-bold text-white">
                  {feature.title}
                </div>
                <div className="mt-1 text-[11px] leading-5 text-white/60">
                  {feature.detail}
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-6 text-[11px] text-white/55">
          <span>Built for Nepal&apos;s schools · ECD – Grade 10</span>
          <span className="inline-flex items-center gap-1.5">
            <Icon name="shield" className="h-3.5 w-3.5" />
            School-scoped access
          </span>
        </div>
      </aside>

      {/* Sign-in panel */}
      <main className="paper-bg flex min-h-screen flex-col">
        <header className="flex items-center justify-between gap-4 px-5 py-5 sm:px-10">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-inksoft transition-colors hover:text-forest"
          >
            <Icon name="back" className="h-3.5 w-3.5" />
            Back to website
          </Link>
          <span className="hidden items-center gap-1.5 text-[11px] font-semibold text-muted sm:inline-flex">
            <Icon name="lock" className="h-3.5 w-3.5" />
            Secure sign in
          </span>
        </header>

        <div className="flex flex-1 items-center justify-center px-5 pb-10 sm:px-8">
          <div className="fade-up w-full max-w-[420px]">
            <div className="mb-7 flex items-center gap-3 lg:hidden">
              <SchoolMark large />
              <div>
                <div className="font-display text-xl font-bold leading-tight text-ink">
                  ShikshaSetu
                </div>
                <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                  School management
                </div>
              </div>
            </div>

            <div className="card p-6 sm:p-8">
              <div className="mb-6">
                <div className="eyebrow-dark">Welcome back</div>
                <h2 className="mt-2 font-display text-3xl font-bold tracking-[-0.01em] text-ink">
                  Sign in to your school
                </h2>
                <p className="mt-2 text-sm leading-6 text-muted">
                  Use the account your school administrator created for you.
                </p>
              </div>

              <LoginForm action={login} error={err} next={safeNext} defaultEmail={email} />

              <div className="mt-6 border-t border-line pt-5">
                <p className="text-xs leading-5 text-muted">
                  Forgot your password? Ask your school office.
                </p>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-center gap-2 text-[11px] text-muted">
              <Icon name="clock" className="h-3.5 w-3.5" />
              Sessions expire after 7 days of inactivity.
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
