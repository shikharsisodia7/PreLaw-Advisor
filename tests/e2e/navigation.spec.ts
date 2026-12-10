import { expect, test } from "@playwright/test";
import { NAV_GROUPS, WORKSPACE_GROUPS } from "../../src/components/layout/nav-data";
import { signInShared } from "./helpers";

// Every visible navigation item must lead somewhere real.

test("every public navigation destination responds", async ({ request }) => {
  for (const g of NAV_GROUPS)
    for (const l of g.links) {
      const res = await request.get(l.href);
      expect(res.status(), l.href).toBe(200);
    }
});

test("the portal tabs and section sidebars list every page and every link works", async ({
  page,
}) => {
  test.setTimeout(240_000);
  await signInShared(page, "nav");
  await page.goto("/dashboard");
  const tabs = page.getByRole("navigation", { name: "Portal sections" });
  for (const g of WORKSPACE_GROUPS.filter((x) => x.tab !== false))
    await expect(tabs.getByRole("link", { name: g.label, exact: true })).toBeVisible();
  await expect(tabs.getByRole("link", { name: "Dashboard", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
  for (const g of WORKSPACE_GROUPS)
    for (const l of g.links) {
      const res = await page.goto(l.href);
      expect(res?.status(), l.href).toBe(200);
      await expect(page.locator("h1").first(), l.href).toBeVisible();
      // Public explorers linked from the sidebar render outside the workspace layout, and the
      // dashboard has no sidebar.
      if (l.explorer || g.key === "dashboard") continue;
      const sidebar = page.getByRole("navigation", { name: "Workspace" }).first();
      await expect(sidebar.getByRole("heading", { name: g.label }), l.href).toBeVisible();
      await expect(sidebar.getByRole("link", { name: l.label }), l.href).toHaveAttribute(
        "aria-current",
        "page",
      );
    }
});

test("signed-out visitors are sent to sign-in from new workspace areas", async ({ page }) => {
  for (const path of ["/lsat", "/finances", "/advising/sharing", "/saved-opportunities"]) {
    await page.goto(path);
    await expect(page, path).toHaveURL(
      new RegExp(`/sign-in\\?next=${encodeURIComponent(path).replace(/\//g, "%2F")}`),
    );
  }
});

test("unknown workspace records return a real 404", async ({ page }) => {
  test.setTimeout(120_000);
  await signInShared(page, "nf");
  const missing = "00000000-0000-4000-8000-000000000000";
  for (const path of [
    `/essays/${missing}`,
    `/applications/${missing}`,
    `/lsat/scores/${missing}`,
    `/finances/${missing}`,
    `/finances/${missing}/edit`,
    `/interviews/a/${missing}`,
    `/interviews/q/not-a-question`,
    `/advising/sharing/${missing}`,
    "/essays/not-a-uuid",
    "/advising/invitations/not-a-real-invitation-token-000000000000000",
  ]) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(404);
  }
});
