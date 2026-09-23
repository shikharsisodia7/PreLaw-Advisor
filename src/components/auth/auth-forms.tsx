"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, Input } from "@/components/ui/form";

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

export function SignInForm({ next }: { next?: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const router = useRouter();
  const dest = safeRedirectPath(next);
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        setPending(true);
        const fd = new FormData(e.currentTarget);
        const { error: err } = await authClient.signIn.email({
          email: String(fd.get("email")),
          password: String(fd.get("password")),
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
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </Button>
      <p className="flex justify-between text-sm">
        <Link className="text-primary hover:underline" href="/forgot-password">
          Forgot password?
        </Link>
        <Link
          className="text-primary hover:underline"
          href={`/sign-up${next ? `?next=${encodeURIComponent(dest)}` : ""}`}
        >
          Create an account
        </Link>
      </p>
    </form>
  );
}

export function SignUpForm({ next }: { next?: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const router = useRouter();
  const dest = safeRedirectPath(next);
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        const fd = new FormData(e.currentTarget);
        const password = String(fd.get("password"));
        if (password !== String(fd.get("confirm"))) {
          setError("Passwords don't match.");
          return;
        }
        if (!fd.get("terms")) {
          setError("Please accept the terms to continue.");
          return;
        }
        setPending(true);
        const email = String(fd.get("email"));
        const { data, error: err } = await authClient.signUp.email({
          name: String(fd.get("name")).trim(),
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
        />
      </Field>
      <Field label="Confirm password" htmlFor="confirm" required>
        <Input
          id="confirm"
          name="confirm"
          type="password"
          autoComplete="new-password"
          minLength={10}
          required
        />
      </Field>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="terms" className="mt-0.5 h-4 w-4 accent-[var(--primary)]" />
        <span>
          I agree to the{" "}
          <Link href="/terms" className="text-primary hover:underline" target="_blank">
            terms of use
          </Link>{" "}
          and understand PreLaw Advisor provides educational planning information, not legal advice.
        </span>
      </label>
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Creating account…" : "Create account"}
      </Button>
      <p className="text-center text-sm">
        Already have an account?{" "}
        <Link
          className="text-primary hover:underline"
          href={`/sign-in${next ? `?next=${encodeURIComponent(dest)}` : ""}`}
        >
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
          email: String(fd.get("email")),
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
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Sending…" : "Send reset link"}
      </Button>
    </form>
  );
}

export function ResetPasswordForm({ token }: { token: string | null }) {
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
        const pw = String(fd.get("password"));
        if (pw !== String(fd.get("confirm"))) {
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
      <Button type="submit" className="w-full" disabled={pending || !token}>
        {pending ? "Saving…" : "Set new password"}
      </Button>
    </form>
  );
}
