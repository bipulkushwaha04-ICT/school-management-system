import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/marketing/SiteLayout";
import { Icon } from "@/components/ui";
import { BUSINESS_INFO } from "@/lib/business-info";
import { ContactForm } from "./ContactForm";

export const metadata: Metadata = {
  title: "Contact",
  description:
    "Talk to the SikhyaSetu team about onboarding your school, a product demonstration, pricing or support.",
};

const contactFaqs = [
  ["How quickly will I hear back?", "Messages are reviewed by the SikhyaSetu team and answered by email. Including your school name, student count and the modules you need helps us respond usefully."],
  ["Can I see the product before onboarding?", "Yes. Tell us a little about your school and we will arrange a walkthrough of the dashboards that matter to your office, teachers or parents."],
  ["I already have an account and need help.", "Ask your school office first — administrators can reset student, teacher and parent passwords from User Management. If the issue is with your school login, send us a message with your school name."],
  ["Does the form store my message?", "Yes. Your message is saved securely in the platform inbox so it is not lost, and only the platform team can review it."],
];

export default async function ContactPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const defaultSubject = typeof sp.subject === "string" ? sp.subject : undefined;

  return (
    <>
      <SiteHeader />
      <main id="main-content" className="bg-paper text-ink">
        <section className="mk-grid-bg border-b border-line">
          <div className="marketing-wrap py-12 sm:py-16 lg:py-20">
            <p className="mk-eyebrow">Contact</p>
            <h1 className="display-title mt-5 max-w-4xl">
              Let&apos;s talk about your school.
            </h1>
            <p className="lede-dark max-w-2xl">
              Tell us how your office keeps records today and what you would like to
              improve. We will show you what changes when they live in one connected
              workspace.
            </p>
          </div>
        </section>

        <section className="mk-section border-b border-line">
          <div className="marketing-wrap grid gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14">
            <div>
              <h2 className="mk-h2 text-[1.8rem] sm:text-[2.2rem]">Send us a message</h2>
              <p className="mt-3 text-sm leading-7 text-inksoft">
                Fill in the form and the SikhyaSetu team will get back to you by email.
                Fields marked * are required.
              </p>
              <div className="mt-7 rounded-[16px] border border-line bg-surface p-5 sm:p-7">
                <ContactForm defaultSubject={defaultSubject} />
              </div>
            </div>

            <div className="space-y-4">
              <div className="rounded-[16px] border border-line bg-surface p-5">
                <div className="flex gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-forest-soft text-forest">
                    <Icon name="pin" className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-ink">Location</h3>
                    <p className="mt-1.5 text-[13px] leading-6 text-inksoft">{BUSINESS_INFO.location}</p>
                    <p className="mt-1 text-xs text-muted">Verified from the school&apos;s existing records.</p>
                  </div>
                </div>
              </div>

              <div className="rounded-[16px] border border-line bg-surface p-5">
                <div className="flex gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-saffron-soft text-saffron-dark">
                    <Icon name="mail" className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-ink">Support email</h3>
                    {BUSINESS_INFO.supportEmail ? (
                      <a href={`mailto:${BUSINESS_INFO.supportEmail}`} className="mt-1.5 inline-block text-[13px] font-semibold text-forest underline">
                        {BUSINESS_INFO.supportEmail}
                      </a>
                    ) : (
                      <>
                        <p className="mt-1.5 text-[13px] leading-6 text-inksoft">
                          A dedicated public support email is being configured. Use the contact
                          form for now — it reaches the team directly.
                        </p>
                        <p className="mt-1 text-[11px] font-semibold text-saffron-dark">Placeholder — business email not confirmed yet.</p>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="rounded-[16px] border border-line bg-surface p-5">
                <div className="flex gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-info-soft text-info">
                    <Icon name="phone" className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-ink">Phone</h3>
                    {BUSINESS_INFO.phone ? (
                      <p className="mt-1.5 text-[13px] text-inksoft">{BUSINESS_INFO.phone}</p>
                    ) : (
                      <>
                        <p className="mt-1.5 text-[13px] leading-6 text-inksoft">
                          A public phone line is not configured yet. Please use the form and we
                          will arrange a call.
                        </p>
                        <p className="mt-1 text-[11px] font-semibold text-saffron-dark">Placeholder — phone number not confirmed yet.</p>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="rounded-[16px] bg-forest-deep p-6 text-paper">
                <p className="mk-eyebrow-light">Before you write</p>
                <h3 className="mt-3 font-editorial text-xl font-semibold">A few details help us reply usefully.</h3>
                <ul className="mt-4 space-y-2.5 text-[13px] text-paper/70">
                  <li className="flex gap-2"><Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-saffron" /> Number of students and classes</li>
                  <li className="flex gap-2"><Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-saffron" /> Whether fees are handled in the office</li>
                  <li className="flex gap-2"><Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-saffron" /> Which roles need access</li>
                  <li className="flex gap-2"><Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-saffron" /> When you would like to start</li>
                </ul>
                <div className="mt-5 border-t border-paper/15 pt-4 text-[13px]">
                  <span className="text-paper/55">Already have an account? </span>
                  <Link href="/login" className="font-semibold text-paper underline underline-offset-4">Go to school login</Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="mk-section">
          <div className="marketing-wrap grid gap-10 lg:grid-cols-[0.75fr_1.25fr]">
            <div>
              <p className="mk-eyebrow">Contact questions</p>
              <h2 className="mk-h2 mt-4">Quick answers before you write.</h2>
              <p className="mk-lede mt-4">
                Still unsure about something? Send the form and ask directly.
              </p>
            </div>
            <div className="mk-faq divide-y divide-line border-y border-line">
              {contactFaqs.map(([q, a]) => (
                <details key={q} className="group py-5">
                  <summary className="flex cursor-pointer items-center justify-between gap-4 text-left">
                    <span className="text-sm font-bold text-ink">{q}</span>
                    <span className="faq-plus flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-line text-muted" aria-hidden="true">+</span>
                  </summary>
                  <p className="mt-3 max-w-2xl pr-8 text-[13px] leading-6 text-inksoft">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
