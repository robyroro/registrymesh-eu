import { expect, test } from "@playwright/test";
import path from "node:path";
import { login, openGraphEdge, stable } from "./helpers";

const out = path.resolve("../../screenshots");
async function shot(page: import("@playwright/test").Page, name: string) {
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: path.join(out, name),
    fullPage: true,
    animations: "disabled",
  });
}

test("capture the verified product gallery", async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await login(page);
  await shot(page, "01-dashboard.png");
  await page.goto("/investigations");
  await stable(page, "investigations");
  await shot(page, "02-investigations.png");
  await page.goto("/investigations/featured");
  await stable(page, "investigation-overview");
  await shot(page, "03-investigation-overview.png");
  await page.goto("/entities/featured");
  await stable(page, "company-profile");
  await shot(page, "04-company-profile.png");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await stable(page, "dashboard");
  await shot(page, "16-mobile-dashboard.png");
  await page.goto("/entities/featured");
  await stable(page, "company-profile");
  await shot(page, "17-mobile-entity.png");
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/sources/featured");
  await stable(page, "source-provenance");
  await shot(page, "05-source-provenance.png");
  // Earlier import regressions add isolated entities. Pick a sourced root
  // explicitly instead of depending on whichever entity sorts first today.
  const relationships = await page.request.get("http://127.0.0.1:8123/api/v1/relationships?page_size=100");
  expect(relationships.ok()).toBe(true);
  const root = (await relationships.json()).items.find((edge: { confidence: number }) => edge.confidence >= 0.4)?.from_entity_id;
  expect(root).toBeTruthy();
  await page.goto(`/graph?root=${encodeURIComponent(root)}`);
  await stable(page, "graph-explorer");
  await shot(page, "06-graph-explorer.png");
  await openGraphEdge(page);
  await expect(
    page.getByRole("dialog", { name: "Graph edge evidence" }),
  ).toBeVisible();
  await shot(page, "07-graph-edge-evidence.png");
  await page.goto("/resolution");
  await stable(page, "entity-resolution-review");
  await shot(page, "08-entity-resolution-review.png");
  await page.goto("/imports");
  await page
    .getByLabel("Choose CSV or JSON file")
    .setInputFiles(path.resolve("public/sample-data/company-import.csv"));
  await page.getByRole("button", { name: /Preview file/ }).click();
  await expect(page.getByText("Map source columns")).toBeVisible();
  await shot(page, "09-import-mapping.png");
  await page.getByRole("button", { name: /Run import/ }).click();
  await expect(page.getByText(/records normalized successfully/)).toBeVisible();
  await shot(page, "10-import-results.png");
  await page.goto("/timeline");
  await stable(page, "timeline");
  await shot(page, "11-timeline.png");
  await page.goto("/evidence");
  await stable(page, "evidence-library");
  await shot(page, "12-evidence-library.png");
  await page.goto("/reports");
  await stable(page, "report-builder");
  await shot(page, "13-report-builder.png");
  await page.goto("/quality");
  await stable(page, "data-quality");
  await shot(page, "14-data-quality.png");
  await page.goto("/settings");
  await stable(page, "settings");
  await shot(page, "15-settings.png");
  expect(errors, `Browser console errors:\n${errors.join("\n")}`).toEqual([]);
});
