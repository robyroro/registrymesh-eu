import { expect, Page } from "@playwright/test";

export async function login(page: Page, email = "demo@registrymesh.local", password = "DemoAccess!2026") {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.locator('[data-page="dashboard"]')).toBeVisible();
}

export async function stable(page: Page, marker: string) {
  await expect(page.locator(`[data-page="${marker}"]`)).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
}
