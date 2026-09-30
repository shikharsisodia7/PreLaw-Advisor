import { headers } from "next/headers";
import { clientIp } from "@/lib/client-ip";
import { consumeRateLimit } from "@/lib/rate-limit";

/** Free-text searches run pattern matches on the database, so each caller gets a fair share. */
export async function searchAllowed(scope: string): Promise<boolean> {
  const r = await consumeRateLimit(`search:${scope}:${clientIp(await headers())}`, {
    window: 60,
    max: 60,
  });
  return r.allowed;
}

export function TooManySearches() {
  return (
    <div className="page-x py-20">
      <h1 className="t-h2">Too many searches</h1>
      <p className="text-fg-muted mt-3 max-w-xl">
        Searches are limited to keep the site available for everyone. Wait a minute and try again.
      </p>
    </div>
  );
}
