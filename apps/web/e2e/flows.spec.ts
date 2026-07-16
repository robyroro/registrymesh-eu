import { expect, test } from "@playwright/test";
import path from "node:path";
import { login, stable } from "./helpers";

test.beforeEach(async ({ page }) => { await login(page); });

test("1. login and open the dashboard", async ({ page }) => {
  await expect(page.getByRole("heading", { name: /Good morning/ })).toBeVisible();
  await expect(page.getByText("Entities", { exact: true }).first()).toBeVisible();
});

test("2. create an investigation", async ({ page }) => {
  await page.goto("/investigations");
  await page.getByRole("button", { name: "New investigation" }).click();
  await page.getByLabel("Title").fill("E2E provenance review");
  await page.getByLabel("Description").fill("Automated test of the source-backed creation flow.");
  await page.getByRole("button", { name: /Create investigation/ }).click();
  await expect(page).toHaveURL(/\/investigations\/[a-f0-9-]+/);
  await expect(page.getByRole("heading", { name: "E2E provenance review" })).toBeVisible();
});

test("3. import a CSV file", async ({ page }) => {
  await page.goto("/imports");
  await page.getByLabel("Choose CSV or JSON file").setInputFiles(path.resolve("public/sample-data/company-import.csv"));
  await page.getByRole("button", { name: /Preview file/ }).click();
  await expect(page.getByText("Map source columns")).toBeVisible();
  await page.getByRole("button", { name: /Run import/ }).click();
  await expect(page.getByText(/records normalized successfully/)).toBeVisible();
});

test("4. review an entity-resolution candidate", async ({ page }) => {
  await page.goto("/resolution");
  await stable(page, "entity-resolution-review");
  await page.getByRole("button", { name: /Postpone/ }).click();
  await expect(page.getByText("Review required before merge")).toBeVisible();
});

test("5. inspect company source provenance", async ({ page }) => {
  await page.goto("/entities/featured");
  await stable(page, "company-profile");
  await page.getByRole("button", { name: /Registration number/ }).click();
  await expect(page.getByRole("dialog", { name: "Source provenance" })).toBeVisible();
  await expect(page.getByText("Record lineage")).toBeVisible();
});

test("6. explore a graph and inspect an edge", async ({ page }) => {
  await page.goto("/graph");
  await stable(page, "graph-explorer");
  await page.locator(".react-flow__edge").first().click({ force: true });
  await expect(page.getByRole("dialog", { name: "Graph edge evidence" })).toBeVisible();
});

test("7. save evidence to an investigation", async ({ page }) => {
  await page.goto("/evidence");
  await page.getByRole("button", { name: "Save evidence" }).click();
  await page.getByLabel("Evidence title").fill("E2E source excerpt");
  await page.getByRole("button", { name: "Save evidence" }).last().click();
  await expect(page.getByText("E2E source excerpt")).toBeVisible();
});

test("8. generate and download a report", async ({ page }) => {
  await page.goto("/reports");
  await page.getByRole("button", { name: /Generate source-backed report/ }).click();
  await expect(page.getByText("Report ready")).toBeVisible();
  await expect(page.getByRole("link", { name: /Download PDF/ })).toBeVisible();
});

test("9. switch between English and Romanian", async ({ page }) => {
  await page.getByRole("button", { name: "Switch language" }).click();
  await expect(page.getByRole("link", { name: "Panou" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Investigații" })).toBeVisible();
});

test("10. enforce viewer restrictions", async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await login(page, "viewer@registrymesh.local", "ViewerAccess!2026");
  await page.goto("/investigations");
  await expect(page.getByText("Viewer · read only")).toBeVisible();
  await expect(page.getByRole("button", { name: "New investigation" })).toHaveCount(0);
  const status = await page.evaluate(async () => (await fetch("http://127.0.0.1:8123/api/v1/investigations", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json", "X-RegistryMesh-Request": "1" }, body: JSON.stringify({ title: "Unauthorized write" }) })).status);
  expect(status).toBe(403);
  await context.close();
});
