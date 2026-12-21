"use client";

import Image from "next/image";
import { useState } from "react";
import { safeSchoolLogoUrl } from "@/lib/school-logo";

/**
 * Renders a school's uploaded logo, or a neutral school icon when none exists
 * (or if the stored image fails to load). Fixed dimensions prevent layout shift.
 */
export function SchoolLogo({
  logoUrl,
  schoolName,
  size = 40,
  variant = "light",
  rounded = "rounded-[10px]",
  className = "",
  allowBlobPreview = false,
}: {
  logoUrl?: string | null;
  schoolName?: string;
  size?: number;
  variant?: "light" | "dark";
  rounded?: string;
  className?: string;
  allowBlobPreview?: boolean;
}) {
  const src = safeSchoolLogoUrl(logoUrl, { allowBlobPreview });
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(src) && failedSrc !== src;

  const frame =
    variant === "dark"
      ? "border-white/20 bg-white"
      : "border-line bg-white";

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden border ${frame} ${rounded} ${className}`}
      style={{ width: size, height: size }}
    >
      {showImage ? (
        <Image
          src={src!}
          alt={schoolName ? `${schoolName} logo` : "School logo"}
          width={size}
          height={size}
          unoptimized
          className="h-full w-full object-contain"
          onError={() => setFailedSrc(src)}
        />
      ) : (
        <span
          role="img"
          aria-label={
            schoolName ? `${schoolName} default school icon` : "Default school icon"
          }
          title={schoolName ? `${schoolName} — no logo uploaded` : "No logo uploaded"}
          className={`flex h-full w-full items-center justify-center ${
            variant === "dark"
              ? "bg-white text-forest"
              : "bg-forest-mist text-forest"
          }`}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ width: Math.round(size * 0.56), height: Math.round(size * 0.56) }}
            aria-hidden="true"
          >
            <path d="M3 10.5 12 4l9 6.5" />
            <path d="M5 9.5V20h14V9.5" />
            <path d="M9.5 20v-5.5h5V20" />
            <path d="M9 12h.01M15 12h.01" />
          </svg>
        </span>
      )}
    </span>
  );
}
