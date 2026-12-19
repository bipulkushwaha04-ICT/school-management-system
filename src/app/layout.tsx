import type { Metadata, Viewport } from "next";
import { Manrope, Fraunces, Noto_Sans_Devanagari } from "next/font/google";
import "./globals.css";

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
  display: "swap",
});

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  display: "swap",
});

const deva = Noto_Sans_Devanagari({
  subsets: ["devanagari", "latin"],
  variable: "--font-deva",
  display: "swap",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://school-management-system-azure-xi.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "SikhyaSetu | School Management Platform",
    template: "%s | SikhyaSetu",
  },
  description:
    "SikhyaSetu is a multi-school management platform for schools in Nepal — students, teachers, attendance, examinations, fees, notices and academic records in one secure workspace.",
  applicationName: "SikhyaSetu",
  keywords: [
    "school management system Nepal",
    "school ERP Nepal",
    "student information system",
    "attendance management",
    "exam results marksheet",
    "school fee management",
    "SikhyaSetu",
  ],
  authors: [{ name: "SikhyaSetu" }],
  openGraph: {
    type: "website",
    siteName: "SikhyaSetu",
    title: "SikhyaSetu | School Management Platform",
    description:
      "One connected platform for smarter school management — admissions, attendance, examinations, fees and communication for administrators, teachers, students and parents.",
    url: siteUrl,
    locale: "en_NP",
  },
  twitter: {
    card: "summary_large_image",
    title: "SikhyaSetu | School Management Platform",
    description:
      "One connected platform for smarter school management — built for schools in Nepal.",
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#082a1e",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${manrope.variable} ${fraunces.variable} ${deva.variable}`}
    >
      <body className="antialiased">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
