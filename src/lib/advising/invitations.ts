import { z } from "zod";
import type { Tone } from "@/components/ui/badge";

/**
 * Advisor-initiated invitations (drizzle/0024_advising_invitations.sql, 0027_invitation_token.sql).
 * An advisor invites by email, and nothing the advisor sees may depend on whether an account
 * uses that address: the outcome of creating an invitation, the status shown in the list (a
 * decline reads "Waiting" until it expires) and the withdraw result are the same either way.
 * The student acts only through a one-time link that the advisor sends them.
 */

export const INVITATION_TTL_DAYS = 30;
export const MAX_OPEN_INVITATIONS = 50;
export const INVITATION_MESSAGE_MAX = 500;

export const invitationInputSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254, "Use an email address of at most 254 characters")
    .email("Enter a valid email address"),
  message: z
    .string()
    .max(INVITATION_MESSAGE_MAX, `Keep the message to ${INVITATION_MESSAGE_MAX} characters`)
    .optional()
    .nullable()
    .transform((s) => (s && s.trim() ? s.trim() : null)),
});

/** What app_create_advising_invitation() returns. None of these reveals an account. */
export const CREATE_OUTCOMES = ["created", "already_invited", "limit", "self"] as const;
export type CreateInvitationOutcome = (typeof CREATE_OUTCOMES)[number];

export function isCreateOutcome(v: unknown): v is CreateInvitationOutcome {
  return typeof v === "string" && (CREATE_OUTCOMES as readonly string[]).includes(v);
}

/**
 * What the advisor sees next to the one-time link after saving an invitation. Deliberately says
 * nothing about whether the address belongs to an account.
 */
export const INVITATION_SAVED_MESSAGE =
  "Invitation saved. It shows as Waiting until the student accepts.";
export const INVITATION_LINK_INSTRUCTIONS = `Send this link to the student yourself, for example from your institutional email. It works once, only for an account with the address you entered, and expires in ${INVITATION_TTL_DAYS} days.`;
export const LINK_SHOWN_ONCE = "Link shown once at creation";

/** The one message a student sees for any link that does not work for them, whatever the reason. */
export const INVALID_LINK_MESSAGE = "This invitation link is not valid for your account.";

export const CREATE_FAILURE_MESSAGES: Record<
  Exclude<CreateInvitationOutcome, "created">,
  string
> = {
  already_invited:
    "You already have an open invitation for that email. Withdraw it first if you want to send a new message.",
  limit: `You have ${MAX_OPEN_INVITATIONS} open invitations. Withdraw some, or wait for them to expire, before sending more.`,
  self: "You cannot invite yourself.",
};

/** Statuses the advisor can see (masked in the database by app_advisor_invitations()). */
export const ADVISOR_INVITATION_STATUS = {
  waiting: { label: "Waiting", tone: "warning" },
  accepted: { label: "Accepted", tone: "success" },
  withdrawn: { label: "Withdrawn", tone: "neutral" },
  expired: { label: "Expired", tone: "neutral" },
} as const satisfies Record<string, { label: string; tone: Tone }>;
export type AdvisorInvitationStatus = keyof typeof ADVISOR_INVITATION_STATUS;

export function isAdvisorInvitationStatus(v: unknown): v is AdvisorInvitationStatus {
  return typeof v === "string" && v in ADVISOR_INVITATION_STATUS;
}
