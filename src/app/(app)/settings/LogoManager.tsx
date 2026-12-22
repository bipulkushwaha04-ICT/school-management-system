"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Badge, Icon, Modal } from "@/components/ui";
import { SchoolLogo } from "@/components/SchoolLogo";
import {
  SCHOOL_LOGO_INPUT_ACCEPT,
  SCHOOL_LOGO_MAX_BYTES,
  SCHOOL_LOGO_MAX_DIMENSION,
  SCHOOL_LOGO_MIN_DIMENSION,
  validateLogoFileBasics,
} from "@/lib/school-logo";

function formatBytes(size: number) {
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`;
  return `${(size / (1024 * 1024)).toFixed(2)} MB`;
}

function inspectImageFile(
  file: File,
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      const width = img.naturalWidth;
      const height = img.naturalHeight;
      if (width < SCHOOL_LOGO_MIN_DIMENSION || height < SCHOOL_LOGO_MIN_DIMENSION) {
        URL.revokeObjectURL(url);
        resolve({
          ok: false,
          error: `Image is too small (${width}×${height}px). Use at least ${SCHOOL_LOGO_MIN_DIMENSION}×${SCHOOL_LOGO_MIN_DIMENSION}px — 512×512px recommended.`,
        });
        return;
      }
      if (width > SCHOOL_LOGO_MAX_DIMENSION || height > SCHOOL_LOGO_MAX_DIMENSION) {
        URL.revokeObjectURL(url);
        resolve({
          ok: false,
          error: `Image is too large (${width}×${height}px). Maximum is ${SCHOOL_LOGO_MAX_DIMENSION}×${SCHOOL_LOGO_MAX_DIMENSION}px.`,
        });
        return;
      }
      resolve({ ok: true, url });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({
        ok: false,
        error:
          "The image is corrupted or could not be read. Please choose a different PNG, JPG or WebP file.",
      });
    };
    img.src = url;
  });
}

export function LogoManager({
  schoolName,
  initialLogoUrl,
}: {
  schoolName: string;
  initialLogoUrl: string | null;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const selectionSeq = useRef(0);

  const [logoUrl, setLogoUrl] = useState<string | null>(initialLogoUrl);
  const [selected, setSelected] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState<"upload" | "remove" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  async function chooseFile(file: File | null | undefined) {
    if (!file) return;
    const seq = ++selectionSeq.current;
    setError(null);
    setSuccess(null);

    const basics = validateLogoFileBasics({
      name: file.name,
      type: file.type,
      size: file.size,
    });
    if (basics) {
      setSelected(null);
      setPreviewUrl(null);
      setError(basics);
      return;
    }

    const inspected = await inspectImageFile(file);
    if (seq !== selectionSeq.current) {
      if (inspected.ok) URL.revokeObjectURL(inspected.url);
      return;
    }
    if (!inspected.ok) {
      setSelected(null);
      setPreviewUrl(null);
      setError(inspected.error);
      return;
    }

    setSelected(file);
    setPreviewUrl(inspected.url);
  }

  function openPicker() {
    if (busy !== null) return;
    inputRef.current?.click();
  }

  function cancelSelection() {
    selectionSeq.current++;
    setSelected(null);
    setPreviewUrl(null);
    setError(null);
  }

  async function saveLogo() {
    if (!selected || busy !== null) return;
    setBusy("upload");
    setError(null);
    setSuccess(null);

    try {
      const formData = new FormData();
      formData.append("file", selected);
      const res = await fetch("/api/school-logo", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json().catch(() => ({}))) as {
        logoUrl?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Could not upload the logo. Please try again.");
      }

      setLogoUrl(data.logoUrl ?? null);
      setSelected(null);
      setPreviewUrl(null);
      setSuccess(
        "School logo updated. It now appears across dashboards, reports and printed documents.",
      );
      router.refresh();
    } catch (ex) {
      setError(
        ex instanceof Error
          ? ex.message
          : "Could not upload the logo. Please try again.",
      );
    } finally {
      setBusy(null);
    }
  }

  async function removeLogo() {
    if (busy !== null) return;
    setBusy("remove");
    setError(null);
    setSuccess(null);

    try {
      const res = await fetch("/api/school-logo", { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Could not remove the logo. Please try again.");
      }

      selectionSeq.current++;
      setLogoUrl(null);
      setSelected(null);
      setPreviewUrl(null);
      setConfirmRemove(false);
      setSuccess("School logo removed. The default school icon is now shown.");
      router.refresh();
    } catch (ex) {
      setConfirmRemove(false);
      setError(
        ex instanceof Error
          ? ex.message
          : "Could not remove the logo. Please try again.",
      );
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="card p-5 sm:p-6 mb-4" aria-labelledby="school-logo-heading">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2
            id="school-logo-heading"
            className="font-display text-lg font-bold tracking-[-0.02em] text-ink"
          >
            School Logo &amp; Branding
          </h2>
          <p className="mt-1 max-w-2xl text-[13px] leading-5 text-muted">
            Upload your institution&apos;s official logo. It appears in the
            sidebar, dashboard header, reports and printed documents for
            everyone in your school.
          </p>
        </div>
        <Badge tone={previewUrl ? "amber" : logoUrl ? "green" : "gray"}>
          {previewUrl ? "Preview — not saved" : logoUrl ? "Logo active" : "Default icon"}
        </Badge>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-[180px_minmax(0,1fr)]">
        <div className="flex flex-col items-center gap-3 rounded-[12px] border border-line bg-paper/60 p-5">
          <SchoolLogo
            logoUrl={previewUrl ?? logoUrl}
            schoolName={schoolName}
            size={112}
            rounded="rounded-[18px]"
            allowBlobPreview={Boolean(previewUrl)}
          />
          <div className="w-full min-w-0 text-center">
            <div className="truncate text-[13px] font-bold text-ink">
              {schoolName}
            </div>
            <div className="mt-0.5 text-[11px] text-muted">
              {previewUrl
                ? "Preview — not saved yet"
                : logoUrl
                  ? "Current school logo"
                  : "Default school icon"}
            </div>
          </div>
        </div>

        <div className="min-w-0 space-y-3.5">
          <input
            ref={inputRef}
            id="school-logo-file"
            type="file"
            aria-label="School logo file"
            accept={SCHOOL_LOGO_INPUT_ACCEPT}
            className="sr-only"
            disabled={busy !== null}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              void chooseFile(file);
            }}
          />

          <button
            type="button"
            onClick={openPicker}
            disabled={busy !== null}
            onDragOver={(e) => {
              e.preventDefault();
              if (busy === null) setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (busy === null) void chooseFile(e.dataTransfer.files?.[0]);
            }}
            className={`w-full rounded-[12px] border border-dashed px-4 py-5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
              dragOver
                ? "border-forest bg-forest-soft"
                : "border-line bg-white hover:border-forest/40 hover:bg-forest-mist/50"
            }`}
          >
            <span className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-forest-soft text-forest">
                <Icon name="upload" className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold text-ink">
                  {selected
                    ? "Choose a different image"
                    : logoUrl
                      ? "Drop a new logo here or click to browse"
                      : "Drop your logo here or click to browse"}
                </span>
                <span className="mt-1 block text-xs leading-5 text-muted">
                  PNG, JPG or WebP · square 512×512 px recommended · maximum 2 MB
                </span>
              </span>
            </span>
          </button>

          {selected ? (
            <div className="flex flex-wrap items-center gap-2 rounded-[10px] border border-line bg-paper/60 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-bold text-ink">
                  {selected.name}
                </div>
                <div className="text-[11px] text-muted">
                  {formatBytes(selected.size)} · preview only, not saved yet
                </div>
              </div>
              <button
                type="button"
                className="btn-primary btn-sm"
                onClick={() => void saveLogo()}
                disabled={busy !== null}
              >
                {busy === "upload" ? (
                  <>
                    <span
                      className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none"
                      aria-hidden="true"
                    />
                    Uploading…
                  </>
                ) : (
                  <>
                    <Icon name="check" className="h-3.5 w-3.5" />
                    Save logo
                  </>
                )}
              </button>
              <button
                type="button"
                className="btn-ghost btn-sm"
                onClick={cancelSelection}
                disabled={busy !== null}
              >
                Cancel
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn-primary"
                onClick={openPicker}
                disabled={busy !== null}
              >
                <Icon name="upload" className="h-4 w-4" />
                {logoUrl ? "Change logo" : "Upload logo"}
              </button>
              {logoUrl && (
                <button
                  type="button"
                  className="btn-danger"
                  onClick={() => {
                    setError(null);
                    setSuccess(null);
                    setConfirmRemove(true);
                  }}
                  disabled={busy !== null}
                >
                  <Icon name="trash" className="h-4 w-4" />
                  Remove logo
                </button>
              )}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[10px] border border-danger/20 bg-danger-soft px-3 py-2.5 text-xs font-semibold leading-5 text-danger"
            >
              <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-[10px] border border-forest/20 bg-forest-soft px-3 py-2.5 text-xs font-semibold leading-5 text-forest"
            >
              <Icon name="check" className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{success}</span>
            </div>
          )}

          <ul className="grid gap-1.5 pt-0.5 text-[11.5px] leading-5 text-muted sm:grid-cols-2">
            <li className="flex items-start gap-1.5">
              <Icon name="check" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest" />
              PNG, JPG / JPEG or WebP
            </li>
            <li className="flex items-start gap-1.5">
              <Icon name="check" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest" />
              512 × 512 px square recommended (min 64 × 64)
            </li>
            <li className="flex items-start gap-1.5">
              <Icon name="check" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest" />
              Transparent backgrounds supported
            </li>
            <li className="flex items-start gap-1.5">
              <Icon name="check" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest" />
              Max {Math.round(SCHOOL_LOGO_MAX_BYTES / (1024 * 1024))} MB · resized to 512 × 512 automatically
            </li>
          </ul>
        </div>
      </div>

      <Modal
        open={confirmRemove}
        onClose={() => {
          if (busy === null) setConfirmRemove(false);
        }}
        title="Remove school logo?"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-danger-soft text-danger">
            <Icon name="alert" className="h-4 w-4" />
          </div>
          <p className="text-sm leading-6 text-inksoft">
            The uploaded logo will be deleted and the default school icon will
            appear across dashboards, reports and printed documents.
          </p>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            className="btn-ghost"
            onClick={() => setConfirmRemove(false)}
            disabled={busy !== null}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn-danger"
            onClick={() => void removeLogo()}
            disabled={busy !== null}
          >
            {busy === "remove" ? (
              <>
                <span
                  className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none"
                  aria-hidden="true"
                />
                Removing…
              </>
            ) : (
              "Remove logo"
            )}
          </button>
        </div>
      </Modal>
    </section>
  );
}
