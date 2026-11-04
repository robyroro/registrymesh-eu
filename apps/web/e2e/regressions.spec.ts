import { expect, test } from "@playwright/test";
import { login, stable } from "./helpers";

const API = "http://127.0.0.1:8123";

test.beforeEach(async ({ page }) => {
  await login(page);
});

async function investigations(page: import("@playwright/test").Page) {
  return page.evaluate(async (api) => {
    const response = await fetch(`${api}/api/v1/investigations`, {
      credentials: "include",
    });
    return response.json();
  }, API);
}

test("report builder honors the investigation deep link", async ({ page }) => {
  const list = await investigations(page);
  const target = list.items[1];
  await page.goto(`/reports?investigation_id=${target.id}`);
  await stable(page, "report-builder");
  await expect(page.locator(".report-cover h1")).toHaveText(target.title);
});

test("evidence library passes the investigation deep-link filter to the API", async ({
  page,
}) => {
  const list = await investigations(page);
  const target = list.items[1];
  const responsePromise = page.waitForResponse((response) =>
    response.url().includes("/api/v1/evidence"),
  );
  await page.goto(`/evidence?investigation_id=${target.id}`);
  await stable(page, "evidence-library");
  const response = await responsePromise;
  expect(new URL(response.url()).searchParams.get("investigation_id")).toBe(
    target.id,
  );
});

test("timeline passes the entity deep-link filter to the API", async ({
  page,
}) => {
  const entities = await page.evaluate(async (api) => {
    const response = await fetch(`${api}/api/v1/entities?page_size=1`, {
      credentials: "include",
    });
    return response.json();
  }, API);
  const target = entities.items[0];
  const responsePromise = page.waitForResponse((response) =>
    response.url().includes("/api/v1/timeline"),
  );
  await page.goto(`/timeline?entity_id=${target.id}`);
  await stable(page, "timeline");
  const response = await responsePromise;
  expect(new URL(response.url()).searchParams.get("entity_id")).toBe(target.id);
});

test("search renders imported names as text instead of executable HTML", async ({
  page,
}) => {
  await page.goto("/imports");
  await page.getByLabel("Choose CSV or JSON file").setInputFiles({
    name: "unsafe-name.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      'name,registration_number,jurisdiction\n"<img src=x onerror=window.__registrymesh_xss=1>Unsafe Fixture",XSS-1,RO\n',
    ),
  });
  await page.getByRole("button", { name: /Preview file/ }).click();
  await expect(page.getByText("Map source columns")).toBeVisible();
  await page.getByRole("button", { name: /Run import/ }).click();
  await expect(page.getByText(/records normalized successfully/)).toBeVisible();

  await page.goto("/search");
  await page.getByLabel("Search all records").fill("Unsafe");
  await expect(page.getByText(/Unsafe Fixture/)).toBeVisible();
  await expect(page.locator(".search-result img[src='x']")).toHaveCount(0);
  expect(
    await page.evaluate(() =>
      Boolean(
        (window as typeof window & { __registrymesh_xss?: number })
          .__registrymesh_xss,
      ),
    ),
  ).toBe(false);
});
