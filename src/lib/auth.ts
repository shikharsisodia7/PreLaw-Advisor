import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { authAccount, authSession, authUser, authVerification } from "@/db/schema";
import { getDb } from "@/lib/db/client";
import { actionEmail, emailConfigured, sendEmail } from "@/lib/email";
import { PILOT_CLOSED_MESSAGE, signupAllowed } from "@/lib/pilot";
import { consumeRateLimit } from "@/lib/rate-limit";
import { deleteAllUserObjects } from "@/lib/storage";

function appUrl(): string {
  if (process.env.BETTER_AUTH_URL) return process.env.BETTER_AUTH_URL;
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL)
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
}

const trustedOrigins = [
  appUrl(),
  ...(process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : []),
  ...(process.env.TRUSTED_ORIGINS?.split(",")
    .map((s) => s.trim())
    .filter(Boolean) ?? []),
];

export const auth = betterAuth({
  appName: "PreLaw Advisor",
  baseURL: appUrl(),
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins,
  database: drizzleAdapter(getDb(), {
    provider: "pg",
    schema: {
      user: authUser,
      session: authSession,
      account: authAccount,
      verification: authVerification,
    },
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 10,
    maxPasswordLength: 128,
    // Verification is enforced whenever an email provider is configured.
    requireEmailVerification: emailConfigured(),
    revokeSessionsOnPasswordReset: true,
    resetPasswordTokenExpiresIn: 60 * 60,
    sendResetPassword: async ({ user, url }) => {
      await sendEmail({
        to: user.email,
        subject: "Reset your PreLaw Advisor password",
        ...actionEmail({
          heading: "Reset your password",
          body: "Someone (hopefully you) asked to reset the password for your PreLaw Advisor account. This link expires in one hour.",
          actionLabel: "Choose a new password",
          url,
        }),
      });
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    expiresIn: 60 * 60 * 24,
    sendVerificationEmail: async ({ user, url }) => {
      await sendEmail({
        to: user.email,
        subject: "Confirm your PreLaw Advisor email",
        ...actionEmail({
          heading: "Confirm your email address",
          body: "Confirm this address to finish creating your PreLaw Advisor account.",
          actionLabel: "Confirm email",
          url,
        }),
      });
    },
  },
  user: {
    deleteUser: {
      enabled: true,
      // Private files are removed from object storage; database rows cascade from auth_user.
      beforeDelete: async (user) => {
        await deleteAllUserObjects(user.id);
      },
    },
  },
  databaseHooks: {
    user: {
      create: {
        // Controlled pilot: only invited addresses can create an account (src/lib/pilot.ts).
        before: (user) =>
          signupAllowed(user.email)
            ? Promise.resolve()
            : Promise.reject(new APIError("FORBIDDEN", { message: PILOT_CLOSED_MESSAGE })),
      },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 14,
    updateAge: 60 * 60 * 24,
  },
  rateLimit: {
    enabled: process.env.NODE_ENV === "production" || process.env.AUTH_RATE_LIMIT === "1",
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 8 },
      "/sign-up/email": { window: 3600, max: 10 },
      "/request-password-reset": { window: 3600, max: 5 },
      "/send-verification-email": { window: 3600, max: 5 },
    },
    customStorage: { consume: (key, rule) => consumeRateLimit(`auth:${key}`, rule) },
  },
  advanced: {
    useSecureCookies: appUrl().startsWith("https://"),
    ipAddress: { ipAddressHeaders: ["x-vercel-forwarded-for", "x-real-ip", "x-forwarded-for"] },
  },
  plugins: [nextCookies()],
});

export type Session = typeof auth.$Infer.Session;
