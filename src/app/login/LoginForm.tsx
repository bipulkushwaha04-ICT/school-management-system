"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { Icon } from "@/components/ui";

type LoginAction = (formData: FormData) => void | Promise<void>;

function SubmitButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="btn-primary group w-full gap-2 py-2.5 text-[15px]"
    >
      {pending ? (
        <>
          <span
            className="h-4 w-4 animate-spin rounded-full border-2 border-white/35 border-t-white"
            aria-hidden="true"
          />
          Signing in…
        </>
      ) : (
        <>
          Sign in
          <Icon
            name="arrow"
            className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
          />
        </>
      )}
    </button>
  );
}

export function LoginForm({
  action,
  error,
  next,
  defaultEmail,
}: {
  action: LoginAction;
  error?: string;
  next?: string | null;
  defaultEmail?: string;
}) {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <form action={action} className="mt-6 space-y-5">
      {next && <input type="hidden" name="next" value={next} />}

      {error && (
        <div
          id="login-error"
          role="alert"
          aria-live="polite"
          className="flex items-start gap-2.5 rounded-lg border border-danger/20 bg-danger-soft px-3.5 py-3 text-sm leading-relaxed text-danger"
        >
          <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div>
        <label htmlFor="login-email" className="lbl">
          Email address
        </label>
        <div className="relative">
          <Icon
            name="mail"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
          />
          <input
            id="login-email"
            name="email"
            type="email"
            required
            autoFocus
            autoComplete="username"
            inputMode="email"
            spellCheck={false}
            defaultValue={defaultEmail}
            placeholder="you@school.edu.np"
            aria-describedby={error ? "login-error" : undefined}
            className="inp py-2.5 pl-10"
          />
        </div>
      </div>

      <div>
        <div className="mb-1.5 flex items-baseline justify-between gap-3">
          <label htmlFor="login-password" className="lbl mb-0">
            Password
          </label>
          <span className="text-[11px] text-muted">Case-sensitive</span>
        </div>
        <div className="relative">
          <Icon
            name="lock"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
          />
          <input
            id="login-password"
            name="password"
            type={showPassword ? "text" : "password"}
            required
            autoComplete="current-password"
            placeholder="Enter your password"
            aria-describedby={error ? "login-error" : undefined}
            className="inp py-2.5 pl-10 pr-16"
          />
          <button
            type="button"
            onClick={() => setShowPassword((value) => !value)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            className="absolute inset-y-0 right-0 flex items-center gap-1 px-3 text-[11px] font-bold uppercase tracking-wide text-muted transition-colors hover:text-forest"
          >
            <Icon name={showPassword ? "eyeOff" : "eye"} className="h-3.5 w-3.5" />
            {showPassword ? "Hide" : "Show"}
          </button>
        </div>
      </div>

      <SubmitButton />
    </form>
  );
}
