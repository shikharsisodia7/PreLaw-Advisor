"use client";

import { useRef, useState, useTransition } from "react";
import { createInvitation } from "@/server/actions/advising";
import {
  INVITATION_LINK_INSTRUCTIONS,
  INVITATION_MESSAGE_MAX,
  INVITATION_SAVED_MESSAGE,
} from "@/lib/advising/invitations";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, Input, Textarea } from "@/components/ui/form";

/**
 * Advisor: invite a student by email. On success the one-time link is shown here, once, from
 * component state only: it is never put in a URL, stored or logged, and it is gone when the
 * advisor leaves the page. The text shown is the same whether or not an account uses the
 * address.
 */
const COPY_MESSAGES: Record<"idle" | "copied" | "failed", string> = {
  idle: "",
  copied: "Copied to the clipboard.",
  failed: "Could not copy. Select the link and copy it yourself.",
};

export function InvitationForm() {
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState<"idle" | "copied" | "failed">("idle");
  const [pending, start] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied("copied");
    } catch {
      setCopied("failed");
    }
  }

  return (
    <div className="grid max-w-2xl gap-6">
      <form
        ref={formRef}
        className="grid gap-4"
        action={(fd) => {
          setError(null);
          setLink(null);
          setCopied("idle");
          start(async () => {
            const res = await createInvitation({
              email: String(fd.get("email") ?? ""),
              message: String(fd.get("message") ?? ""),
            });
            if (res.ok) {
              setLink(`${window.location.origin}/advising/invitations/${res.data.token}`);
              formRef.current?.reset();
            } else {
              setError(res.error);
            }
          });
        }}
      >
        <Field label="Student's email" htmlFor="email" required>
          <Input
            id="email"
            name="email"
            type="email"
            required
            maxLength={254}
            autoComplete="off"
            spellCheck={false}
            className="max-w-md"
          />
        </Field>
        <Field
          label="Message to the student (optional)"
          htmlFor="message"
          hint={`Up to ${INVITATION_MESSAGE_MAX} characters. The student sees it with your name and institution when they open the link.`}
        >
          <Textarea id="message" name="message" maxLength={INVITATION_MESSAGE_MAX} rows={3} />
        </Field>
        {error ? <FormMessage tone="error">{error}</FormMessage> : null}
        <div>
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Create invitation link"}
          </Button>
        </div>
      </form>

      {link ? (
        <section
          aria-labelledby="invite-link-heading"
          className="border-border bg-surface space-y-3 rounded-lg border p-4"
        >
          <h3 id="invite-link-heading" className="font-semibold">
            Invitation link
          </h3>
          <FormMessage tone="success">{INVITATION_SAVED_MESSAGE}</FormMessage>
          <p className="text-sm">{INVITATION_LINK_INSTRUCTIONS}</p>
          <Field label="Link (shown only now)" htmlFor="invite-link">
            <Input
              id="invite-link"
              readOnly
              value={link}
              className="font-mono text-sm"
              onFocus={(e) => e.currentTarget.select()}
            />
          </Field>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" size="sm" variant="secondary" onClick={copy}>
              Copy link
            </Button>
            <span className="t-meta" aria-live="polite">
              {COPY_MESSAGES[copied]}
            </span>
          </div>
        </section>
      ) : null}
    </div>
  );
}
