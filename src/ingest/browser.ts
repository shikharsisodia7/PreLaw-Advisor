import type { Browser, LaunchOptions } from "@playwright/test";

/**
 * The single place that starts a browser for CLI jobs and dev scripts.
 *
 * When a Playwright server endpoint is configured (`PLAYWRIGHT_WS_ENDPOINT`, or the
 * `PW_TEST_CONNECT_WS_ENDPOINT` that `@playwright/test` itself reads), the browser runs there
 * (for example a `mcr.microsoft.com/playwright` container) and nothing is launched on the host.
 * Localhost URLs are tunnelled through the connection, so a local `next start` stays reachable.
 * Without an endpoint the browser is launched locally as before.
 *
 * Direct `chromium.launch()` calls elsewhere are rejected by a unit test.
 */
export function browserEndpoint(): string | undefined {
  return (
    process.env.PLAYWRIGHT_WS_ENDPOINT?.trim() ||
    process.env.PW_TEST_CONNECT_WS_ENDPOINT?.trim() ||
    undefined
  );
}

export async function launchBrowser(opts: LaunchOptions = {}): Promise<Browser> {
  const { chromium } = await import("@playwright/test");
  const endpoint = browserEndpoint();
  if (endpoint) {
    return chromium.connect(endpoint, {
      exposeNetwork: process.env.PW_TEST_CONNECT_EXPOSE_NETWORK ?? "<loopback>",
      timeout: 120_000,
    });
  }
  return chromium.launch(opts);
}
