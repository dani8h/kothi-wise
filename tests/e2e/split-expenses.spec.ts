import { expect, test, type Page } from "@playwright/test";

const PASSWORD = "test-password-123";

function uniqueEmail(label: string): string {
  return `${label}-${Date.now()}-${Math.floor(Math.random() * 1000)}@example.test`;
}

async function register(page: Page, name: string, email: string) {
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
}

/** Expand the "Dinner" row and open its edit form. */
async function openEditor(page: Page) {
  await page.getByText("Dinner", { exact: true }).click();
  await page.getByRole("button", { name: "Edit expense" }).click();
}

test("two people share an expense and the balances line up", async ({
  browser,
}) => {
  const ownerContext = await browser.newContext();
  const friendContext = await browser.newContext();
  const owner = await ownerContext.newPage();
  const friend = await friendContext.newPage();

  try {
    // --- Owner signs up and creates a group -------------------------------
    await owner.goto("/register");
    await register(owner, "Ada Owner", uniqueEmail("owner"));
    await owner.waitForURL("**/dashboard");

    await owner.getByRole("button", { name: "New group" }).click();
    await owner.getByLabel("Name").fill("Lisbon trip");
    await owner.getByRole("button", { name: "Create group" }).click();

    await owner.waitForURL(/\/groups\/[0-9a-f-]+$/);
    await expect(
      owner.getByRole("heading", { name: "Lisbon trip", exact: true }),
    ).toBeVisible();

    // --- Owner creates an invite link -------------------------------------
    await owner.getByRole("button", { name: "Create invite link" }).click();
    const inviteLink = owner.locator("input[readonly]");
    await expect(inviteLink).toBeVisible();
    const inviteUrl = await inviteLink.inputValue();
    expect(inviteUrl).toContain("/invite/");

    // --- Friend signs up through the invite and joins ---------------------
    await friend.goto(inviteUrl);
    await expect(
      friend.getByRole("heading", { name: "Join Lisbon trip" }),
    ).toBeVisible();

    await friend.getByRole("link", { name: "Create an account" }).click();
    await friend.waitForURL(/\/register/);
    await register(friend, "Bob Friend", uniqueEmail("friend"));

    // Back on the invite page, now signed in.
    await friend.waitForURL(/\/invite\//);
    await friend.getByRole("button", { name: "Join group" }).click();

    // Wait for the redirect, not just for text that was already on screen.
    await friend.waitForURL(/\/groups\/[0-9a-f-]+$/);
    await expect(
      friend.getByRole("heading", { name: "Lisbon trip", exact: true }),
    ).toBeVisible();

    // Ordinary members get no group settings, so no rename, currency change
    // or delete.
    await expect(
      friend.getByRole("button", { name: "Edit group settings" }),
    ).toHaveCount(0);

    // --- Owner adds an expense split evenly -------------------------------
    await owner.reload();
    await expect(owner.getByText("2 members")).toBeVisible();

    await owner.getByRole("button", { name: "Add expense" }).click();
    await owner.getByLabel("What was it for?").fill("Dinner");
    await owner.getByLabel("Amount (USD)").fill("48.00");
    await owner.getByRole("button", { name: "Save expense" }).click();

    // "Dinner" also appears in the activity log, so match the row exactly.
    await expect(owner.getByText("Dinner", { exact: true })).toBeVisible();
    await expect(owner.getByText("you lent $24.00")).toBeVisible();

    // --- Owner edits the amount -------------------------------------------
    await openEditor(owner);
    await expect(owner.getByLabel("Amount (USD)")).toHaveValue("48.00");
    await owner.getByLabel("Amount (USD)").fill("60.00");
    await owner.getByRole("button", { name: "Save changes" }).click();

    await expect(owner.getByText("you lent $30.00")).toBeVisible();

    // --- Owner switches it to fractional percentages ----------------------
    await openEditor(owner);
    await owner.getByRole("button", { name: "Percentages" }).click();
    const percentInputs = owner.getByLabel(/percent value for/);
    await percentInputs.nth(0).fill("62.5");
    await percentInputs.nth(1).fill("37.5");
    await owner.getByRole("button", { name: "Save changes" }).click();

    await expect(owner.getByText("you lent $22.50")).toBeVisible();

    // Reopening shows the exact percentages back, not rounded ones.
    await openEditor(owner);
    await expect(owner.getByLabel(/percent value for/).nth(0)).toHaveValue(
      "62.5",
    );
    await expect(owner.getByLabel(/percent value for/).nth(1)).toHaveValue(
      "37.5",
    );
    await owner.getByRole("button", { name: "Cancel" }).click();

    // --- The friend owes their 37.5% --------------------------------------
    await friend.reload();
    await expect(friend.getByText("you owe $22.50")).toBeVisible();
    // The member list shows the same balance from the other direction.
    await expect(friend.getByText("owes $22.50", { exact: true })).toBeVisible();
    // "you owe", not "you owes", in the settle-up suggestion.
    await expect(friend.getByText("owe", { exact: true })).toBeVisible();

    // --- The friend settles up --------------------------------------------
    await friend.getByRole("button", { name: "Record payment" }).first().click();
    await friend.getByRole("button", { name: "Save payment" }).click();

    await expect(friend.getByText("Settled up").first()).toBeVisible();
    await expect(
      friend.getByText("Everyone is settled up. Nothing to pay."),
    ).toBeVisible();

    // --- The activity log recorded every change ---------------------------
    await owner.reload();
    await expect(owner.getByText(/added "Dinner"/)).toBeVisible();
    await expect(owner.getByText(/edited "Dinner"/).first()).toBeVisible();
    await expect(owner.getByText(/recorded a payment of/)).toBeVisible();

    // --- And the owner is square again ------------------------------------
    await expect(owner.getByText("Settled up").first()).toBeVisible();
  } finally {
    await ownerContext.close();
    await friendContext.close();
  }
});
