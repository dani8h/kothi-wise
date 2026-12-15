import { expect, test, type Page } from "@playwright/test";

const PASSWORD = "test-password-123";

function uniqueEmail(label: string): string {
  return `${label}-${Date.now()}-${Math.floor(Math.random() * 1000)}@example.test`;
}

/**
 * Nothing should push the page wider than the viewport — that is what makes a
 * phone scroll sideways.
 */
async function expectNoSidewaysScroll(page: Page, label: string) {
  const { scrollWidth, clientWidth, widest } = await page.evaluate(() => {
    const doc = document.documentElement;
    const widest = [...document.querySelectorAll("*")]
      .filter((element) => element.getBoundingClientRect().right > doc.clientWidth + 1)
      .map((element) => `${element.tagName}.${element.className}`)
      .slice(0, 3);
    return { scrollWidth: doc.scrollWidth, clientWidth: doc.clientWidth, widest };
  });

  expect(
    scrollWidth,
    `${label} scrolls sideways (${scrollWidth}px in a ${clientWidth}px viewport). Culprits: ${
      widest.join(", ") || "none identified"
    }`,
  ).toBeLessThanOrEqual(clientWidth + 1);
}

// These checks are about phone layout, so they only run in the mobile project.
test.skip(({ isMobile }) => !isMobile, "phone-width layout checks");

test("public pages fit the viewport", async ({ page }) => {
  for (const path of ["/", "/login", "/register", "/invite/not-a-real-token"]) {
    await page.goto(path);
    await expect(page.locator("main")).toBeVisible();
    await expectNoSidewaysScroll(page, path);
  }
});

test("signed-in pages fit the viewport", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("Name").fill("Mobile Tester");
  await page.getByLabel("Email").fill(uniqueEmail("mobile"));
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/dashboard");

  await expectNoSidewaysScroll(page, "/dashboard (empty)");

  await page.getByRole("button", { name: "New group" }).click();
  await page.getByLabel("Name").fill("A group with a fairly long name");
  await page.getByRole("button", { name: "Create group" }).click();
  await page.waitForURL(/\/groups\/[0-9a-f-]+$/);

  await expectNoSidewaysScroll(page, "/groups/[id] (empty)");

  // The expense form is the densest layout in the app.
  await page.getByRole("button", { name: "Add expense" }).click();
  await page.getByLabel("What was it for?").fill("A long expense description");
  await page.getByLabel("Amount (USD)").fill("123.45");
  await expectNoSidewaysScroll(page, "add expense form");

  await page.getByRole("button", { name: "Percentages" }).click();
  await page.getByLabel(/percent value for/).first().fill("100");
  await expectNoSidewaysScroll(page, "add expense form (percentages)");

  await page.getByRole("button", { name: "Save expense" }).click();
  // The description also shows in the activity log, so match the row exactly.
  await expect(
    page.getByText("A long expense description", { exact: true }),
  ).toBeVisible();
  await expectNoSidewaysScroll(page, "/groups/[id] (with an expense)");

  // Group settings, where the currency is changed.
  await page.getByRole("button", { name: "Edit group settings" }).click();
  await page.getByLabel("Currency").selectOption("INR");
  await expectNoSidewaysScroll(page, "group settings");

  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("₹123.45").first()).toBeVisible();
  await expectNoSidewaysScroll(page, "/groups/[id] (after currency change)");

  await page.goto("/dashboard");
  await expect(page.getByText("A group with a fairly long name")).toBeVisible();
  await expectNoSidewaysScroll(page, "/dashboard (with a group)");
});
