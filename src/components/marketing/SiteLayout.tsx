"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { SchoolMark } from "@/components/SchoolMark";
import { BUSINESS_INFO } from "@/lib/business-info";

const primaryLinks = [
  { href: "/", label: "Home" },
  { href: "/features", label: "Features" },
  { href: "/solutions", label: "Solutions" },
  { href: "/#how-it-works", label: "How it works" },
  { href: "/pricing", label: "Pricing" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : href.startsWith("/#") ? false : pathname === href || pathname.startsWith(href + "/");

  return (
    <header className="site-header">
      <div className="marketing-wrap flex h-[68px] items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-3" aria-label="SikhyaSetu home">
          <SchoolMark />
          <span className="flex flex-col">
            <span className="font-display text-[19px] font-extrabold leading-none tracking-[-0.02em] text-ink">
              {BUSINESS_INFO.productName}
            </span>
            <span className="mt-1 text-[9.5px] font-bold uppercase tracking-[0.18em] text-muted">
              School management
            </span>
          </span>
        </Link>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary navigation">
          {primaryLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`rounded-lg px-3 py-2 text-[13.5px] font-semibold transition-colors ${
                isActive(link.href) ? "bg-forest-mist text-forest" : "text-inksoft hover:bg-forest-mist/70 hover:text-ink"
              }`}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2.5 sm:flex">
          <Link href="/login" className="px-3 py-2 text-[13.5px] font-semibold text-inksoft transition-colors hover:text-forest">
            Sign in
          </Link>
          <Link href="/contact" className="marketing-btn !px-4 !py-2.5 !text-[13px]">
            Get started
          </Link>
        </div>

        <button
          type="button"
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-surface text-ink sm:hidden"
          aria-label={open ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={open}
          aria-controls="mobile-navigation"
          onClick={() => setOpen((v) => !v)}
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            {open ? <path d="M18 6 6 18M6 6l12 12" /> : <path d="M3 6h18M3 12h18M3 18h18" />}
          </svg>
        </button>
      </div>

      {open && (
        <div id="mobile-navigation" className="border-t border-line bg-paper lg:hidden">
          <nav className="marketing-wrap flex flex-col gap-1 py-4" aria-label="Mobile navigation">
            {primaryLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className={`rounded-lg px-3 py-2.5 text-sm font-semibold ${
                  isActive(link.href) ? "bg-forest-mist text-forest" : "text-inksoft hover:bg-forest-mist/70"
                }`}
              >
                {link.label}
              </Link>
            ))}
            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-4">
              <Link href="/login" className="marketing-btn-light !px-3 !py-2.5" onClick={() => setOpen(false)}>
                Sign in
              </Link>
              <Link href="/contact" className="marketing-btn !px-3 !py-2.5" onClick={() => setOpen(false)}>
                Get started
              </Link>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}

export function SiteFooter() {
  const productLinks = [
    { href: "/features", label: "Features" },
    { href: "/solutions", label: "Solutions" },
    { href: "/pricing", label: "Pricing" },
    { href: "/#how-it-works", label: "How it works" },
  ];
  const companyLinks = [
    { href: "/about", label: "About us" },
    { href: "/contact", label: "Contact" },
    { href: "/register", label: "Onboarding" },
  ];
  const accessLinks = [
    { href: "/login", label: "School login" },
    { href: "/#faq", label: "FAQ" },
    { href: "/privacy", label: "Privacy policy" },
    { href: "/terms", label: "Terms of use" },
  ];

  return (
    <footer className="site-footer">
      <div className="marketing-wrap grid gap-10 py-14 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <div>
          <Link href="/" className="flex items-center gap-3">
            <SchoolMark light />
            <span className="font-display text-xl font-bold tracking-[-0.02em] text-paper">
              {BUSINESS_INFO.productName}
            </span>
          </Link>
          <p className="mt-5 max-w-xs text-sm leading-6 text-paper/60">
            One connected workspace for student records, attendance, examinations,
            fees and everyday school communication.
          </p>
          <p className="mt-5 text-xs leading-6 text-paper/45">
            {BUSINESS_INFO.location}
          </p>
        </div>

        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-saffron">Product</p>
          <div className="mt-4 flex flex-col gap-2.5 text-sm">
            {productLinks.map((link) => (
              <Link key={link.href} href={link.href} className="text-paper/65 transition-colors hover:text-paper">
                {link.label}
              </Link>
            ))}
          </div>
        </div>

        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-saffron">Company</p>
          <div className="mt-4 flex flex-col gap-2.5 text-sm">
            {companyLinks.map((link) => (
              <Link key={link.href} href={link.href} className="text-paper/65 transition-colors hover:text-paper">
                {link.label}
              </Link>
            ))}
          </div>
        </div>

        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-saffron">Access & legal</p>
          <div className="mt-4 flex flex-col gap-2.5 text-sm">
            {accessLinks.map((link) => (
              <Link key={link.href} href={link.href} className="text-paper/65 transition-colors hover:text-paper">
                {link.label}
              </Link>
            ))}
          </div>
        </div>
      </div>

      <div className="border-t border-paper/10">
        <div className="marketing-wrap flex flex-col gap-2 py-5 text-xs text-paper/45 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} {BUSINESS_INFO.productName}. All rights reserved.</p>
          <p>Built for schools in Nepal.</p>
        </div>
      </div>
    </footer>
  );
}
