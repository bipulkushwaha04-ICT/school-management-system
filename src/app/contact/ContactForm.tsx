"use client";

import { useActionState, useCallback, useRef, useState } from "react";
import { submitContactInquiry, type ContactState } from "@/actions/contact";
import { containsCredentialPattern } from "@/lib/contact-safety";

const initialState: ContactState = { ok: false, message: "" };

const inputClass =
  "w-full rounded-[10px] border border-line bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/60 outline-none focus:border-forest/55 focus:ring-4 focus:ring-forest/10";

const SUBJECTS = [
  "School onboarding",
  "Product demonstration",
  "Pricing and plans",
  "Existing account support",
  "Technical question",
  "Other",
];

export function ContactForm({ defaultSubject }: { defaultSubject?: string }) {
  const initialSubject = defaultSubject && SUBJECTS.includes(defaultSubject) ? defaultSubject : "";
  const formRef = useRef<HTMLFormElement>(null);
  const [message, setMessage] = useState("");
  const credentialWarning = containsCredentialPattern(message);

  const submitAndReset = useCallback(
    async (previous: ContactState, formData: FormData) => {
      const result = await submitContactInquiry(previous, formData);
      if (result.ok) {
        formRef.current?.reset();
        setMessage("");
      }
      return result;
    },
    [],
  );

  const [state, formAction, pending] = useActionState(submitAndReset, initialState);

  const err = state.fieldErrors ?? {};

  return (
    <form ref={formRef} action={formAction} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="contact-name" className="lbl">Full name *</label>
          <input
            id="contact-name"
            name="name"
            required
            autoComplete="name"
            className={inputClass}
            placeholder="e.g. Ram Sharma"
            aria-invalid={Boolean(err.name)}
            aria-describedby={err.name ? "contact-name-error" : undefined}
          />
          {err.name && <p id="contact-name-error" className="mt-1.5 text-xs font-semibold text-danger">{err.name}</p>}
        </div>
        <div>
          <label htmlFor="contact-email" className="lbl">Email address *</label>
          <input
            id="contact-email"
            name="email"
            type="email"
            required
            autoComplete="email"
            className={inputClass}
            placeholder="you@school.edu.np"
            aria-invalid={Boolean(err.email)}
            aria-describedby={err.email ? "contact-email-error" : undefined}
          />
          {err.email && <p id="contact-email-error" className="mt-1.5 text-xs font-semibold text-danger">{err.email}</p>}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="contact-institution" className="lbl">Institution name</label>
          <input
            id="contact-institution"
            name="institution"
            autoComplete="organization"
            className={inputClass}
            placeholder="Your school or organization"
          />
        </div>
        <div>
          <label htmlFor="contact-subject" className="lbl">Subject *</label>
          <select
            id="contact-subject"
            name="subject"
            required
            defaultValue={initialSubject}
            className={inputClass}
            aria-invalid={Boolean(err.subject)}
            aria-describedby={err.subject ? "contact-subject-error" : undefined}
          >
            <option value="" disabled>Select a topic</option>
            {SUBJECTS.map((subject) => (
              <option key={subject}>{subject}</option>
            ))}
          </select>
          {err.subject && <p id="contact-subject-error" className="mt-1.5 text-xs font-semibold text-danger">{err.subject}</p>}
        </div>
      </div>

      <div>
        <label htmlFor="contact-message" className="lbl">Message *</label>
        <textarea
          id="contact-message"
          name="message"
          required
          rows={5}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          className={`${inputClass} resize-y`}
          placeholder="Tell us about your school — number of students, classes, and what you would like to improve."
          aria-invalid={Boolean(err.message) || credentialWarning}
          aria-describedby={
            err.message
              ? "contact-message-error"
              : credentialWarning
                ? "contact-credential-warning"
                : "contact-message-help"
          }
        />
        {err.message ? (
          <p id="contact-message-error" className="mt-1.5 text-xs font-semibold text-danger">{err.message}</p>
        ) : (
          <p id="contact-message-help" className="mt-1.5 text-xs text-muted">Please do not include passwords or sensitive student information.</p>
        )}
        {credentialWarning && (
          <div
            id="contact-credential-warning"
            role="alert"
            className="mt-2 rounded-[10px] border border-saffron/40 bg-saffron-soft px-3 py-2 text-xs font-semibold leading-5 text-saffron-dark"
          >
            It looks like you included a password or secret. Please remove it before sending — credential-like text is also removed automatically on the server.
          </div>
        )}
      </div>

      {/* Honeypot for bots */}
      <div className="hidden" aria-hidden="true">
        <label htmlFor="contact-website">Website</label>
        <input id="contact-website" name="website" tabIndex={-1} autoComplete="off" />
      </div>

      {state.message && (
        <div
          role={state.ok ? "status" : "alert"}
          className={`rounded-[10px] border px-4 py-3 text-sm font-semibold ${
            state.ok
              ? "border-forest/20 bg-forest-soft text-forest"
              : "border-danger/20 bg-danger-soft text-danger"
          }`}
        >
          {state.message}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <button type="submit" disabled={pending} className="btn-primary px-5 py-2.5">
          {pending ? "Sending…" : "Send message"}
        </button>
        <p className="text-xs text-muted">Your message is stored securely and reviewed by the SikhyaSetu team.</p>
      </div>
    </form>
  );
}
