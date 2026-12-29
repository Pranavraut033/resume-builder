import { expect, test } from "@playwright/test";

test.describe("new job form", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/job/new");
    // Skip these tests when the dev DB has no base profile yet — that's a
    // separate guard screen, not part of the form under test.
    const guard = page.getByRole("dialog").getByRole("heading", {
      name: "One life. A different page for each job.",
    });
    await expect(
      guard.or(page.getByRole("heading", { name: "Add job" }))
    ).toBeVisible();
    if (await guard.isVisible()) {
      test.skip();
    }
  });

  test("submit is disabled until a job description is entered", async ({
    page,
  }) => {
    // "Save job" with no AI model set up, "Analyze & Start" with one.
    const submit = page.getByRole("button", {
      name: /Analyze & Start|Save job/,
    });
    await expect(submit).toBeDisabled();

    await page
      .locator("#description")
      .fill("We are hiring a backend engineer.");

    // No model is needed any more: the description alone enables the button.
    await expect(submit).toBeEnabled();
  });

  test("toggling to 'Fetch from URL' swaps the input for a URL field", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Fetch from URL" }).click();

    await expect(
      page.getByPlaceholder("https://example.com/job-posting")
    ).toBeVisible();

    await page.getByRole("button", { name: "Job Description" }).click();

    await expect(page.locator("#description")).toBeVisible();
  });
});
