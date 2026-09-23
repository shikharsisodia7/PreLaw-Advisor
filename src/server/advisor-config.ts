import "server-only";

/** True when an AI Gateway credential is available (the advisor works without one). */
export function advisorConfigured(): boolean {
  return Boolean(process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN);
}
