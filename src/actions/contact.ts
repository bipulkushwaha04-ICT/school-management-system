"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { contactInquiries } from "@/db/schema";
import { flashTo } from "@/actions/auth";
import { logAudit } from "@/lib/auth";
import { requirePlatformAdmin } from "@/lib/platform-auth";
import { consumeRateLimit, getClientIp } from "@/lib/rate-limit";
import { redactCredentials } from "@/lib/contact-safety";

export type ContactState = {
  ok: boolean;
  message: string;
  fieldErrors?: Partial<Record<"name" | "email" | "institution" | "subject" | "message", string>>;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function submitContactInquiry(
  _prev: ContactState,
  formData: FormData,
): Promise<ContactState> {
  // Honeypot field: real users never fill this hidden input.
  if (String(formData.get("website") ?? "").trim()) {
    return { ok: true, message: "Thanks — your message has been received." };
  }

  const ip = await getClientIp();
  const limit = await consumeRateLimit(`contact:ip:${ip}`, 5, 10 * 60_000);
  if (!limit.allowed) {
    await logAudit(null, "Contact form rate limited", "contact", undefined, `ip=${ip}`);
    const minutes = Math.max(1, Math.ceil(limit.retryAfterSeconds / 60));
    return {
      ok: false,
      message: `Too many messages from this connection. Please try again in about ${minutes} minute${minutes === 1 ? "" : "s"}.`,
    };
  }

  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const institution = String(formData.get("institution") ?? "").trim();
  const subject = String(formData.get("subject") ?? "").trim();
  const message = String(formData.get("message") ?? "").trim();

  const fieldErrors: ContactState["fieldErrors"] = {};
  if (name.length < 2 || name.length > 120) fieldErrors.name = "Enter your full name (2–120 characters).";
  if (!EMAIL_RE.test(email) || email.length > 254) fieldErrors.email = "Enter a valid email address.";
  if (institution.length > 160) fieldErrors.institution = "Institution name is too long.";
  if (subject.length < 2 || subject.length > 160) fieldErrors.subject = "Enter a short subject.";
  if (message.length < 10 || message.length > 5000) fieldErrors.message = "Write a message between 10 and 5,000 characters.";

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      message: "Please check the highlighted fields and try again.",
      fieldErrors,
    };
  }

  const { text: safeMessage, found: credentialRedacted } = redactCredentials(message);

  await db.insert(contactInquiries).values({
    name,
    email,
    institution: institution || null,
    subject,
    message: safeMessage,
  });

  revalidatePath("/superadmin/messages");

  return {
    ok: true,
    message: credentialRedacted
      ? "Thanks — your message has been received. For your security, password/secret-like text was removed from your message. If you shared a real password, please change it now."
      : "Thanks — your message has been received. We will reply by email.",
  };
}

export async function setInquiryStatus(formData: FormData) {
  await requirePlatformAdmin();
  const id = Number(formData.get("id"));
  const status = String(formData.get("status") ?? "handled");
  if (!Number.isSafeInteger(id) || id <= 0) {
    await flashTo("/superadmin/messages", "Invalid message.", true);
  }
  if (!["new", "handled"].includes(status)) {
    await flashTo("/superadmin/messages", "Invalid status.", true);
  }

  await db.update(contactInquiries).set({ status }).where(eq(contactInquiries.id, id));
  revalidatePath("/superadmin/messages");
  await flashTo(
    "/superadmin/messages",
    status === "handled" ? "Message marked as handled." : "Message reopened.",
  );
}
