"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, Input } from "@/components/ui/form";

/** A text field's value; every field read here is a text input, so it is always a string. */
function formText(fd: FormData, name: string): string {
  const v = fd.get(name);
  return typeof v === "string" ? v : "";
}

function friendly(message: string | undefined, fallback: string): string {
  if (!message) return fallback;
  if (/invalid email or password/i.test(message))
    return "That email and password don't match an account.";
  if (/email not verified/i.test(message))
    return "Confirm your email address first — we sent you a link.";
  if (/already exists/i.test(message))
    return "An account with this email already exists. Try signing in.";
  if (/too many/i.test(message)) return "Too many attempts. Please wait a minute and try again.";
  if (/password.*(short|long)/i.test(message)) return "Passwords must be 10–128 characters.";
  return fallback;
}

/**
 * The switch between signing in and creating an account, as two tabs across the top of the
 * card. They are links (each is its own page), with the current one marked for screen readers.
 */
export function AuthTabs({
  current,
  next,
}: Readonly<{ current: "sign-in" | "sign-up"; next?: string }>) {
  const q = next ? `?next=${encodeURIComponent(safeRedirectPath(next))}` : "";
  const tabs = [
    { key: "sign-in", href: `/sign-in${q}`, label: "Sign in" },
    { key: "sign-up", href: `/sign-up${q}`, label: "Create account" },
  ] as const;
  return (
    <nav
      aria-label="Account"
      className="border-border -mx-6 -mt-6 mb-7 overflow-hidden rounded-t-lg border-b sm:-mx-8 sm:-mt-8"
    >
      <ul className="grid grid-cols-2">
        {tabs.map((t) => {
          const active = t.key === current;
          return (
            <li key={t.key}>
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={
                  active
                    ? "text-fg block px-4 py-4 text-center font-bold shadow-[inset_0_-3px_0_var(--primary)]"
                    : "text-fg-muted hover:text-fg hover:bg-surface-muted block px-4 py-4 text-center font-semibold"
                }
              >
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** States the asterisk convention once, above the first field. */
function RequiredNote() {
  return (
    <p className="text-fg-muted text-sm">
      Fields marked{" "}
      <span className="text-danger font-bold" aria-hidden>
        *
      </span>
      <span className="sr-only">with an asterisk</span> are required.
    </p>
  );
}

export function SignInForm({ next }: Readonly<{ next?: string }>) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const router = useRouter();
  const dest = safeRedirectPath(next);
  const nextQuery = next ? `?next=${encodeURIComponent(dest)}` : "";
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        setPending(true);
        const fd = new FormData(e.currentTarget);
        const { error: err } = await authClient.signIn.email({
          email: formText(fd, "email"),
          password: formText(fd, "password"),
        });
        setPending(false);
        if (err) {
          setError(friendly(err.message, "Sign-in failed. Please try again."));
          return;
        }
        router.push(dest);
        router.refresh();
      }}
    >
      <RequiredNote />
      <Field label="Email" htmlFor="email" required>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Password" htmlFor="password" required>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </Field>
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </Button>
      <p className="border-border flex flex-wrap justify-between gap-x-4 gap-y-2 border-t pt-4 text-sm">
        <Link className="link" href="/forgot-password">
          Forgot password?
        </Link>
        <span>
          New here?{" "}
          <Link className="link" href={`/sign-up${nextQuery}`}>
            Create an account
          </Link>
        </span>
      </p>
    </form>
  );
}

export function SignUpForm({ next }: Readonly<{ next?: string }>) {
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ confirm?: string; terms?: string }>({});
  const [pending, setPending] = useState(false);
  const router = useRouter();
  const dest = safeRedirectPath(next);
  const nextQuery = next ? `?next=${encodeURIComponent(dest)}` : "";
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        const fd = new FormData(e.currentTarget);
        const password = formText(fd, "password");
        const problems: { confirm?: string; terms?: string } = {};
        if (password !== formText(fd, "confirm")) problems.confirm = "Passwords don't match.";
        if (!fd.get("terms")) problems.terms = "Please accept the terms to continue.";
        setFieldErrors(problems);
        if (problems.confirm || problems.terms) {
          setError("Please correct the highlighted fields.");
          return;
        }
        setPending(true);
        const email = formText(fd, "email");
        const { data, error: err } = await authClient.signUp.email({
          name: formText(fd, "name").trim(),
          email,
          password,
          callbackURL: dest,
        });
        setPending(false);
        if (err) {
          setError(friendly(err.message, "We couldn't create your account. Please try again."));
          return;
        }
        if (data && "token" in data && data.token) {
          router.push("/profile?welcome=1");
          router.refresh();
        } else {
          router.push(`/verify-email?email=${encodeURIComponent(email)}`);
        }
      }}
    >
      <RequiredNote />
      <Field label="Your name" htmlFor="name" required>
        <Input id="name" name="name" autoComplete="name" required maxLength={120} />
      </Field>
      <Field label="Email" htmlFor="email" required>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Password" htmlFor="password" required hint="At least 10 characters.">
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={10}
          maxLength={128}
          required
          aria-describedby="password-hint"
        />
      </Field>
      <Field label="Confirm password" htmlFor="confirm" required error={fieldErrors.confirm}>
        <Input
          id="confirm"
          name="confirm"
          type="password"
          autoComplete="new-password"
          minLength={10}
          required
          aria-invalid={fieldErrors.confirm ? true : undefined}
          aria-describedby={fieldErrors.confirm ? "confirm-error" : undefined}
        />
      </Field>
      <div>
        <label className="flex items-start gap-2.5 text-sm">
          <input
            type="checkbox"
            name="terms"
            className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--primary)]"
            aria-invalid={fieldErrors.terms ? true : undefined}
            aria-describedby={fieldErrors.terms ? "terms-error" : undefined}
          />
          <span>
            I agree to the{" "}
            <Link href="/terms" className="link" target="_blank">
              terms of use
            </Link>{" "}
            and understand PreLaw Advisor provides educational planning information, not legal
            advice.
            <span className="text-danger" aria-hidden>
              {" "}
              *
            </span>
          </span>
        </label>
        {fieldErrors.terms ? (
          <p id="terms-error" className="text-danger mt-1.5 pl-6.5 text-xs font-medium">
            {fieldErrors.terms}
          </p>
        ) : null}
      </div>
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Creating account…" : "Create account"}
      </Button>
      <p className="border-border border-t pt-4 text-center text-sm">
        Already have an account?{" "}
        <Link className="link" href={`/sign-in${nextQuery}`}>
          Sign in
        </Link>
      </p>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (sent) {
    return (
      <FormMessage tone="success">
        If an account exists for that email, we&rsquo;ve sent a link to reset the password. The link
        expires in one hour.
      </FormMessage>
    );
  }
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setPending(true);
        setError(null);
        const fd = new FormData(e.currentTarget);
        const { error: err } = await authClient.requestPasswordReset({
          email: formText(fd, "email"),
          redirectTo: "/reset-password",
        });
        setPending(false);
        // Do not reveal whether the account exists; only surface rate limiting.
        if (err && /too many/i.test(err.message ?? ""))
          setError("Too many requests. Please wait and try again.");
        else setSent(true);
      }}
    >
      <Field label="Email" htmlFor="email" required>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </Field>
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Sending…" : "Send reset link"}
      </Button>
      <p className="border-border border-t pt-4 text-sm">
        <Link className="link" href="/sign-in">
          Back to sign in
        </Link>
      </p>
    </form>
  );
}

export function ResetPasswordForm({ token }: Readonly<{ token: string | null }>) {
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(
    token ? null : "This reset link is invalid or has expired. Request a new one.",
  );
  const [pending, setPending] = useState(false);
  if (done) {
    return (
      <FormMessage tone="success">
        Your password was changed.{" "}
        <Link href="/sign-in" className="font-medium underline">
          Sign in
        </Link>{" "}
        with your new password.
      </FormMessage>
    );
  }
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!token) return;
        const fd = new FormData(e.currentTarget);
        const pw = formText(fd, "password");
        if (pw !== formText(fd, "confirm")) {
          setError("Passwords don't match.");
          return;
        }
        setPending(true);
        const { error: err } = await authClient.resetPassword({ newPassword: pw, token });
        setPending(false);
        if (err)
          setError(
            friendly(err.message, "This reset link is invalid or has expired. Request a new one."),
          );
        else setDone(true);
      }}
    >
      <Field label="New password" htmlFor="password" required hint="At least 10 characters.">
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={10}
          maxLength={128}
          required
          disabled={!token}
          aria-describedby="password-hint"
        />
      </Field>
      <Field label="Confirm new password" htmlFor="confirm" required>
        <Input
          id="confirm"
          name="confirm"
          type="password"
          autoComplete="new-password"
          minLength={10}
          required
          disabled={!token}
        />
      </Field>
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
      <Button type="submit" size="lg" className="w-full" disabled={pending || !token}>
        {pending ? "Saving…" : "Set new password"}
      </Button>
      {!token ? (
        <p className="text-sm">
          <Link className="link" href="/forgot-password">
            Request a new reset link
          </Link>
        </p>
      ) : null}
    </form>
  );
}
