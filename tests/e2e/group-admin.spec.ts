import { expect, test } from "@playwright/test";

const PASSWORD = "test-password-123";

function uniqueEmail(label: string): string {
  return `${label}-${Date.now()}-${Math.floor(Math.random() * 1000)}@example.test`;
}

test("the owner can delete a group, but only after typing its name", async ({
  page,
}) => {
  await page.goto("/register");
  await page.getByLabel("Name").fill("Owner Who Deletes");
  await page.getByLabel("Email").fill(uniqueEmail("deleter"));
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/dashboard");

  // --- A group with something in it ---------------------------------------
  await page.getByRole("button", { name: "New group" }).click();
  await page.getByLabel("Name").fill("Doomed group");
  await page.getByRole("button", { name: "Create group" }).click();
  await page.waitForURL(/\/groups\/[0-9a-f-]+$/);

  await page.getByRole("button", { name: "Add expense" }).click();
  await page.getByLabel("What was it for?").fill("Last supper");
  await page.getByLabel("Amount (USD)").fill("30.00");
  await page.getByRole("button", { name: "Save expense" }).click();
  await expect(page.getByText("Last supper", { exact: true })).toBeVisible();

  // --- The danger zone spells out what goes ---------------------------------
  await page.getByRole("button", { name: "Edit group settings" }).click();
  await expect(
    page.getByText(/removes it for all 1 member, along with 1 expense/),
  ).toBeVisible();
  await expect(page.getByText(/cannot be undone/)).toBeVisible();

  await page.getByRole("button", { name: "Delete group" }).click();

  const confirmButton = page.getByRole("button", {
    name: "Delete permanently",
  });

  // Nothing happens until the name matches exactly.
  await expect(confirmButton).toBeDisabled();
  await page.getByLabel(/to confirm/).fill("doomed group");
  await expect(confirmButton).toBeDisabled();
  await page.getByLabel(/to confirm/).fill("Doomed group");
  await expect(confirmButton).toBeEnabled();

  await confirmButton.click();

  // --- Gone ----------------------------------------------------------------
  await page.waitForURL("**/dashboard");
  await expect(page.getByText("Doomed group")).toHaveCount(0);
  await expect(page.getByText("No groups yet")).toBeVisible();

  // Signing out redirects relatively, so it stays on the host you came in on
  // rather than jumping to localhost.
  const origin = new URL(page.url()).origin;
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL(`${origin}/`);
  await expect(page.getByRole("link", { name: "Get started" })).toBeVisible();
});
