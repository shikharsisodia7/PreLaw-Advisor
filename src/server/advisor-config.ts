import "server-only";

/**
 * True when the AI Gateway can be reached: an API key, or a Vercel deployment, where the
 * gateway authenticates with the project's OIDC token. On Vercel that token arrives in the
 * request header rather than always in the environment. If the call still fails, the advisor
 * falls back to showing the verified records. AI_ADVISOR_DISABLED=1 turns it off.
 */
export function advisorConfigured(): boolean {
  if (process.env.AI_ADVISOR_DISABLED === "1") return false;
  return Boolean(
    process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN || process.env.VERCEL === "1",
  );
}
