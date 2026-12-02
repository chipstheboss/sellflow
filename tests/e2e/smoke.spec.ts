import { expect, test } from "@playwright/test";

test("shows the SellFlow home page", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "SellFlow" })).toBeVisible();
});

test("checks PostgreSQL, Redis and SMTP from the web container", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.ok()).toBeTruthy();
  expect(await response.json()).toEqual({
    healthy: true,
    services: { postgres: "up", redis: "up", smtp: "up" },
  });
});
