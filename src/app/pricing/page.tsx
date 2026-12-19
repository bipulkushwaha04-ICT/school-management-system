import type { Metadata } from "next";
import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { subscriptionPlans } from "@/db/schema";
import { SiteHeader, SiteFooter } from "@/components/marketing/SiteLayout";
import { Icon } from "@/components/ui";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "SikhyaSetu school management plans in Nepalese Rupees — Free, Basic, Professional and Enterprise. Compare student limits and included modules.",
};

function npr(paisa: number) {
  return new Intl.NumberFormat("en-NP", { style: "currency", currency: "NPR", maximumFractionDigits: 0 }).format(paisa / 100);
}

async function getPlans() {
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

export default async function PricingPage() {
  const plans = await getPlans();
  const featuredSlug = plans.find((p) => p.slug === "professional")?.slug ?? plans[1]?.slug ?? null;

  return (
    <>
      <SiteHeader />
      <main id="main-content" className="bg-paper text-ink">
        <section className="mk-grid-bg border-b border-line">
          <div className="marketing-wrap py-12 sm:py-16 lg:py-20">
            <p className="mk-eyebrow">Plans &amp; pricing</p>
            <h1 className="display-title mt-5 max-w-4xl">
              Clear plans, in Nepalese Rupees.
            </h1>
            <p className="lede-dark max-w-2xl">
              Start with what your school needs today. Every plan includes the core school
              workspace, role-based accounts and school-scoped data. Final onboarding and
              billing terms are confirmed with your school before launch.
            </p>
          </div>
        </section>

        <section className="mk-section border-b border-line">
          <div className="marketing-wrap">
            {plans.length === 0 ? (
              <div className="rounded-[16px] border border-line bg-surface p-8 text-center">
                <h2 className="font-editorial text-2xl font-semibold text-ink">Pricing is confirmed per school.</h2>
                <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-inksoft">
                  No public plans are active right now. Talk to us and we will prepare a
                  quote based on your school size and the modules you need.
                </p>
                <Link href="/contact" className="mk-btn mt-6">Talk to us <span aria-hidden="true">→</span></Link>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                {plans.map((p) => {
                  const featured = p.slug === featuredSlug;
                  const features = (p.features ?? "").split("\n").map((x) => x.trim()).filter(Boolean);
                  return (
                    <article
                      key={p.id}
                      className={`relative flex flex-col rounded-[16px] border p-6 ${
                        featured ? "border-forest bg-forest-deep text-paper shadow-[var(--shadow-pop)]" : "border-line bg-surface"
                      }`}
                    >
                      {featured && (
                        <span className="absolute -top-3 left-6 rounded-full bg-saffron px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white">
                          Most popular
                        </span>
                      )}
                      <div className="flex items-center justify-between gap-2">
                        <h2 className={`text-lg font-extrabold ${featured ? "text-paper" : "text-ink"}`}>{p.name}</h2>
                        {p.monthlyPaisa === 0 && (
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${featured ? "bg-paper/10 text-paper/80" : "bg-forest-soft text-forest"}`}>Free</span>
                        )}
                      </div>
                      <p className={`mt-2 text-xs ${featured ? "text-paper/60" : "text-muted"}`}>
                        {p.studentLimit ? `Up to ${p.studentLimit} students` : "Unlimited students"}
                      </p>

                      <div className="mt-6">
                        <div className="flex items-baseline gap-1.5">
                          <span className={`text-3xl font-extrabold tracking-[-0.03em] ${featured ? "text-paper" : "text-ink"}`}>{npr(p.monthlyPaisa)}</span>
                          <span className={`text-xs ${featured ? "text-paper/55" : "text-muted"}`}>/ month</span>
                        </div>
                        <p className={`mt-1.5 text-xs ${featured ? "text-paper/55" : "text-muted"}`}>
                          or {npr(p.annualPaisa)} / year
                        </p>
                      </div>

                      <ul className={`mt-6 flex-1 space-y-2.5 text-[13px] leading-5 ${featured ? "text-paper/75" : "text-inksoft"}`}>
                        {features.map((f) => (
                          <li key={f} className="flex gap-2">
                            <Icon name="check" className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${featured ? "text-saffron" : "text-forest"}`} />
                            <span>{f}</span>
                          </li>
                        ))}
                      </ul>

                      <Link
                        href={`/contact?subject=${encodeURIComponent("Pricing and plans")}`}
                        className={`mt-7 inline-flex items-center justify-center gap-2 rounded-[10px] px-4 py-2.5 text-sm font-semibold transition-colors ${
                          featured
                            ? "bg-paper text-forest-deep hover:bg-white"
                            : "bg-forest text-white hover:bg-forest-dark"
                        }`}
                      >
                        Discuss {p.name} <span aria-hidden="true">→</span>
                      </Link>
                    </article>
                  );
                })}
              </div>
            )}

            <div className="mt-8 grid gap-4 rounded-[14px] border border-line bg-surface p-5 text-xs leading-6 text-muted sm:grid-cols-3">
              <p><strong className="text-inksoft">Currency:</strong> Prices are shown in Nepalese Rupees (NPR) from the active plans configured on the platform.</p>
              <p><strong className="text-inksoft">Billing:</strong> Monthly or annual billing, taxes and onboarding are confirmed with each school before launch.</p>
              <p><strong className="text-inksoft">Changing plans:</strong> Talk to us if your student count or module needs change — we will help you move to the right plan.</p>
            </div>
          </div>
        </section>

        <section className="border-t border-line bg-surface">
          <div className="marketing-wrap grid gap-8 py-14 md:grid-cols-[1fr_1fr] md:items-center">
            <div>
              <p className="mk-eyebrow">Not sure which plan fits?</p>
              <h2 className="mt-3 font-editorial text-2xl font-semibold text-ink sm:text-3xl">
                Tell us your student count and the modules you need.
              </h2>
              <p className="mt-3 text-sm leading-7 text-inksoft">
                We will recommend a plan and walk you through onboarding before you commit.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 md:justify-end">
              <Link href="/contact" className="mk-btn">Talk to us <span aria-hidden="true">→</span></Link>
              <Link href="/features" className="mk-btn-secondary">Compare features</Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
