"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, Input } from "@/components/ui/form";

/** A text field's value; every field read here is a password input, so it is always a string. */
function formText(fd: FormData, name: string): string {
  const v = fd.get(name);
  return typeof v === "string" ? v : "";
}

export function ChangePasswordForm() {
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="grid max-w-md gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const fd = new FormData(form);
        const newPassword = formText(fd, "new");
        if (newPassword !== formText(fd, "confirm")) {
          setMsg({ tone: "error", text: "New passwords don't match." });
          return;
        }
        setBusy(true);
        const { error } = await authClient.changePassword({
          currentPassword: formText(fd, "current"),
          newPassword,
          revokeOtherSessions: true,
        });
        setBusy(false);
        if (error)
          setMsg({
            tone: "error",
            text: /invalid password/i.test(error.message ?? "")
              ? "Your current password is incorrect."
              : "Password could not be changed.",
          });
        else {
          form.reset();
          setMsg({ tone: "success", text: "Password changed." });
        }
      }}
    >
      <Field label="Current password" htmlFor="current" required>
        <Input
          id="current"
          name="current"
          type="password"
          autoComplete="current-password"
          required
        />
      </Field>
      <Field label="New password" htmlFor="new" hint="At least 10 characters." required>
        <Input
          id="new"
          name="new"
          type="password"
          autoComplete="new-password"
          minLength={10}
          maxLength={128}
          required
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
        />
      </Field>
      {msg ? <FormMessage tone={msg.tone}>{msg.text}</FormMessage> : null}
      <div>
        <Button type="submit" variant="secondary" disabled={busy}>
          {busy ? "Saving…" : "Change password"}
        </Button>
      </div>
    </form>
  );
}

export function AccountDeletion({ email }: Readonly<{ email: string }>) {
  const [typed, setTyped] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <form
      className="grid max-w-md gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (typed.trim().toLowerCase() !== email.toLowerCase()) {
          setError("Type your email address exactly to confirm.");
          return;
        }
        setBusy(true);
        setError(null);
        const { error: err } = await authClient.deleteUser({ password });
        setBusy(false);
        if (err)
          setError(
            /password/i.test(err.message ?? "")
              ? "Your password is incorrect."
              : "Your account could not be deleted. Please try again.",
          );
        else {
          router.push("/?deleted=1");
          router.refresh();
        }
      }}
    >
      <Field label={`Type ${email} to confirm`} htmlFor="confirm-email" required>
        <Input
          id="confirm-email"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          autoComplete="off"
        />
      </Field>
      <Field label="Password" htmlFor="del-password" required>
        <Input
          id="del-password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          required
        />
      </Field>
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
      <div>
        <Button type="submit" variant="danger" disabled={busy}>
          {busy ? "Deleting…" : "Permanently delete my account"}
        </Button>
      </div>
    </form>
  );
}
