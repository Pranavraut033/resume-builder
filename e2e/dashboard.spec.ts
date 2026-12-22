import { expect, test } from "@playwright/test";

test("loads the job dashboard", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Jobs" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Add job" })).toBeVisible();
});

test("Add job navigates to the new job page", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("link", { name: "Add job" }).click();

  await expect(page).toHaveURL(/\/job\/new/);
});
