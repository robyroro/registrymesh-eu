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

export async function openGraphEdge(page: Page) {
  const edge = page.locator(".react-flow__edge-interaction").first();
  await expect(edge).toBeVisible();
  // The bounding-box center of a curved SVG edge may be empty space. Click
  // the actual midpoint of its interaction path, without forcing a miss.
  const point = await edge.evaluate((element) => {
    const path = element as SVGPathElement;
    const midpoint = path.getPointAtLength(path.getTotalLength() / 2);
    const transform = path.getScreenCTM();
    if (!transform) throw new Error("Graph edge has no screen transform");
    const screenPoint = new DOMPoint(midpoint.x, midpoint.y).matrixTransform(transform);
    return { x: screenPoint.x, y: screenPoint.y };
  });
  await page.mouse.click(point.x, point.y);
}
