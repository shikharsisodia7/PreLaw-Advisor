import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const WIDTHS = [1440, 390];

/** Dark theme for every page this test opens, as a saved choice and as the system setting. */
export async function useDark(page: Page) {
  await page.addInitScript(() => localStorage.setItem("pla-theme", "dark"));
  await page.emulateMedia({ colorScheme: "dark" });
}

/**
 * `url` in dark mode at desktop and phone width: WCAG 2.0, 2.1 and 2.2 A/AA rules pass, the page
 * does not scroll sideways, and the `dark` class is still on <html> after hydration (a hydration
 * mismatch re-renders the root and used to drop it, leaving a light page).
 */
export async function auditDark(page: Page, url: string) {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(url);
    await page.evaluate(() => document.fonts.ready);
    // Give React time to hydrate so a client re-render that drops the class is caught. On a
    // deployed site the network may never go idle: a signed-out visitor's prefetch of a workspace
    // link is redirected to sign-in and the router leaves that stream unread. Cap the wait; five
    // seconds after load is ample for hydration either way.
    const idle = await page
      .waitForLoadState("networkidle", { timeout: 5000 })
      .then(() => true)
      .catch(() => false);
    if (!idle) await page.waitForFunction(() => document.readyState === "complete");
    await expect(page.locator("html"), `${url} at ${width}px`).toHaveClass(/\bdark\b/);
    const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    const found = results.violations.map(
      (v) =>
        `${v.id} (${v.impact}): ${v.help}\n` +
        v.nodes
          .slice(0, 4)
          .map(
            (n) => `    ${n.target.join(" ")} — ${n.failureSummary?.split("\n")[1]?.trim() ?? ""}`,
          )
          .join("\n"),
    );
    expect(found, `${url} at ${width}px\n${found.join("\n")}`).toEqual([]);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `${url} scrolls sideways at ${width}px`).toBeLessThanOrEqual(1);
  }
}
