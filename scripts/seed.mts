import { hash } from "bcryptjs";
import { loadEnv } from "./load-env";

loadEnv();

// Imported after loadEnv so the composition root sees DATABASE_URL.
// The seed writes through the same repositories the app uses, so it keeps
// working unchanged when the store moves to another database.
const { store } = await import("@/server");
const { resolveSplits } = await import("@/lib/splits");
const { parseAmountToCents } = await import("@/lib/money");
const { expenseSummary, settlementSummary } = await import(
  "@/server/services/activity"
);

const PASSWORD = "password123";
const GROUP_NAME = "Lisbon trip";
const CURRENCY = "USD";
const DAY_MS = 24 * 60 * 60 * 1000;

const PEOPLE = [
  { name: "Ada Lovelace", email: "ada@example.com" },
  { name: "Grace Hopper", email: "grace@example.com" },
  { name: "Linus Torvalds", email: "linus@example.com" },
];

const passwordHash = await hash(PASSWORD, 12);

async function upsertUser(name: string, email: string) {
  return (
    (await store.users.findByEmail(email)) ??
    (await store.users.create({ name, email, passwordHash }))
  );
}

const [ada, grace, linus] = [
  await upsertUser(PEOPLE[0].name, PEOPLE[0].email),
  await upsertUser(PEOPLE[1].name, PEOPLE[1].email),
  await upsertUser(PEOPLE[2].name, PEOPLE[2].email),
];

// Start from a clean demo group each run.
const adasGroups = await store.groups.findManyByIds(
  (await store.memberships.listForUser(ada.id)).map((m) => m.groupId),
);
for (const old of adasGroups) {
  if (old.name === GROUP_NAME && old.createdById === ada.id) {
    await store.groups.delete(old.id);
  }
}

const groupId = crypto.randomUUID();

await store.transaction(async (tx) => {
  await tx.groups.create({
    id: groupId,
    name: GROUP_NAME,
    description: "Flights, the apartment and far too much pastel de nata",
    currency: CURRENCY,
    createdById: ada.id,
  });
  await tx.memberships.add({ groupId, userId: ada.id, role: "owner" });
  await tx.memberships.add({ groupId, userId: grace.id, role: "member" });
  await tx.memberships.add({ groupId, userId: linus.id, role: "member" });
});

interface DemoExpense {
  description: string;
  amount: string;
  paidBy: string;
  mode: "equal" | "shares" | "percent";
  participants: { userId: string; value?: number }[];
  daysAgo: number;
}

const everyone = [{ userId: ada.id }, { userId: grace.id }, { userId: linus.id }];

const DEMO_EXPENSES: DemoExpense[] = [
  {
    description: "Apartment for the week",
    amount: "960.00",
    paidBy: ada.id,
    mode: "equal",
    participants: everyone,
    daysAgo: 9,
  },
  {
    description: "Groceries",
    amount: "48.50",
    paidBy: grace.id,
    mode: "equal",
    participants: everyone,
    daysAgo: 7,
  },
  {
    description: "Rental car",
    amount: "214.00",
    paidBy: linus.id,
    mode: "shares",
    participants: [
      { userId: ada.id, value: 1 },
      { userId: grace.id, value: 1 },
      { userId: linus.id, value: 2 },
    ],
    daysAgo: 5,
  },
  {
    description: "Tasting menu",
    amount: "187.35",
    paidBy: ada.id,
    mode: "percent",
    participants: [
      { userId: ada.id, value: 50 },
      { userId: grace.id, value: 25 },
      { userId: linus.id, value: 25 },
    ],
    daysAgo: 2,
  },
];

for (const demo of DEMO_EXPENSES) {
  const amountCents = parseAmountToCents(demo.amount);
  const splits = resolveSplits({
    totalCents: amountCents,
    mode: demo.mode,
    participants: demo.participants,
  }).map((split) => ({ ...split, weight: split.weight ?? null }));

  const id = crypto.randomUUID();
  const spentAt = new Date(Date.now() - demo.daysAgo * DAY_MS);

  await store.transaction(async (tx) => {
    await tx.expenses.create({
      id,
      groupId,
      description: demo.description,
      amountCents,
      paidById: demo.paidBy,
      splitMode: demo.mode,
      notes: null,
      spentAt,
      createdById: demo.paidBy,
      splits,
    });
    await tx.activity.append({
      groupId,
      actorId: demo.paidBy,
      action: "expense.created",
      entityId: id,
      summary: expenseSummary("created", demo.description, amountCents, CURRENCY),
      amountCents,
      metadata: { splitMode: demo.mode, splits },
      createdAt: spentAt,
    });
  });
}

// Grace pays Ada back part of what she owes.
const settlementId = crypto.randomUUID();
const settlementAmount = parseAmountToCents("150.00");
const settledAt = new Date(Date.now() - DAY_MS);

await store.transaction(async (tx) => {
  await tx.settlements.create({
    id: settlementId,
    groupId,
    fromUserId: grace.id,
    toUserId: ada.id,
    amountCents: settlementAmount,
    note: "Bank transfer",
    createdById: grace.id,
    settledAt,
  });
  await tx.activity.append({
    groupId,
    actorId: grace.id,
    action: "settlement.created",
    entityId: settlementId,
    summary: settlementSummary(
      "created",
      "Grace Hopper",
      "Ada Lovelace",
      settlementAmount,
      CURRENCY,
    ),
    amountCents: settlementAmount,
    metadata: { fromUserId: grace.id, toUserId: ada.id },
    createdAt: settledAt,
  });
});

console.log(`Seeded "${GROUP_NAME}" with ${DEMO_EXPENSES.length} expenses.`);
console.log("Demo logins (password for all three: %s):", PASSWORD);
for (const person of PEOPLE) {
  console.log(`  ${person.email}`);
}
