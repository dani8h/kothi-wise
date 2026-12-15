import { beforeEach, describe, expect, it } from "vitest";
import {
  createTestEnvironment,
  createTestUser,
  sleep,
  type TestEnvironment,
} from "../../testing";
import type { Repositories } from "../types";
import { StoreMisuseError } from "./store";

let env: TestEnvironment;

beforeEach(() => {
  env = createTestEnvironment();
});

async function groupWithOwner() {
  const owner = await createTestUser(env, "Owner");
  const { id: groupId } = await env.services.groups.create({
    ownerId: owner.id,
    name: "Trip",
    currency: "USD",
  });
  return { owner, groupId };
}

describe("unit of work", () => {
  it("commits every write made through the transaction", async () => {
    await env.store.transaction(async (tx) => {
      await tx.users.create({ name: "A", email: "a@example.test", passwordHash: "x" });
      await tx.users.create({ name: "B", email: "b@example.test", passwordHash: "x" });
    });

    expect(await env.store.users.findByEmail("a@example.test")).not.toBeNull();
    expect(await env.store.users.findByEmail("b@example.test")).not.toBeNull();
  });

  it("rolls back every write when the work throws", async () => {
    await expect(
      env.store.transaction(async (tx) => {
        await tx.users.create({ name: "A", email: "a@example.test", passwordHash: "x" });
        throw new Error("changed my mind");
      }),
    ).rejects.toThrow("changed my mind");

    expect(await env.store.users.findByEmail("a@example.test")).toBeNull();
  });

  it("returns what the work returns", async () => {
    const result = await env.store.transaction(async () => 42);
    expect(result).toBe(42);
  });
});

describe("isolation on a shared connection", () => {
  // SQLite has one connection for the whole app. Without the connection
  // lock, a query from another request could run in the middle of someone
  // else's transaction and see rows that were never committed.

  it("makes an outside read wait until the transaction commits", async () => {
    const events: string[] = [];

    const transaction = env.store.transaction(async (tx) => {
      await tx.users.create({ name: "Slow", email: "slow@example.test", passwordHash: "x" });
      events.push("tx inserted");
      await sleep(30); // real I/O: the event loop is free to run other work
      events.push("tx committing");
    });

    await sleep(5); // let the transaction take the connection first
    const outside = env.store.users
      .findByEmail("slow@example.test")
      .then((user) => events.push(`outside read: ${user ? "found" : "missing"}`));

    await Promise.all([transaction, outside]);

    expect(events).toEqual(["tx inserted", "tx committing", "outside read: found"]);
  });

  it("never lets an outside read see rows that get rolled back", async () => {
    const transaction = env.store
      .transaction(async (tx) => {
        await tx.users.create({ name: "Ghost", email: "ghost@example.test", passwordHash: "x" });
        await sleep(30);
        throw new Error("abort");
      })
      .catch(() => undefined);

    await sleep(5);
    const seen = await env.store.users.findByEmail("ghost@example.test");
    await transaction;

    expect(seen).toBeNull();
  });
});

describe("misuse is rejected instead of deadlocking", () => {
  it("rejects the outer store inside a transaction", async () => {
    await expect(
      env.store.transaction(async () => {
        await env.store.users.findById("anything");
      }),
    ).rejects.toBeInstanceOf(StoreMisuseError);

    // And the connection is still usable afterwards.
    await expect(env.store.users.findById("anything")).resolves.toBeNull();
  });

  it("rejects nested transactions", async () => {
    await expect(
      env.store.transaction(async () => env.store.transaction(async () => undefined)),
    ).rejects.toBeInstanceOf(StoreMisuseError);
  });

  it("rejects transaction repositories used after the transaction ended", async () => {
    let leaked: Repositories | undefined;
    await env.store.transaction(async (tx) => {
      leaked = tx;
    });

    await expect(leaked!.users.findById("anything")).rejects.toBeInstanceOf(
      StoreMisuseError,
    );
  });
});

describe("aggregate writes", () => {
  it("saves an expense and its splits together, or neither", async () => {
    const { owner, groupId } = await groupWithOwner();

    // The second split points at a user that does not exist, so the foreign
    // key rejects it — and the expense row must not survive on its own.
    await expect(
      env.store.expenses.create({
        id: crypto.randomUUID(),
        groupId,
        description: "Half-written",
        amountCents: 1000,
        paidById: owner.id,
        splitMode: "equal",
        notes: null,
        spentAt: new Date(),
        createdById: owner.id,
        splits: [
          { userId: owner.id, amountCents: 500, weight: null },
          { userId: "no-such-user", amountCents: 500, weight: null },
        ],
      }),
    ).rejects.toThrow();

    expect(await env.store.expenses.listForGroup(groupId)).toEqual([]);
  });

  it("keeps splits in the order they were added", async () => {
    const { owner, groupId } = await groupWithOwner();
    const others = [await createTestUser(env), await createTestUser(env)];
    for (const user of others) {
      await env.store.memberships.add({ groupId, userId: user.id, role: "member" });
    }

    const order = [others[1].id, owner.id, others[0].id];
    const id = crypto.randomUUID();
    await env.store.expenses.create({
      id,
      groupId,
      description: "Ordered",
      amountCents: 300,
      paidById: owner.id,
      splitMode: "equal",
      notes: null,
      spentAt: new Date(),
      createdById: owner.id,
      splits: order.map((userId) => ({ userId, amountCents: 100, weight: null })),
    });

    const saved = await env.store.expenses.findById(groupId, id);
    expect(saved?.splits.map((split) => split.userId)).toEqual(order);
  });

  it("cascades a group delete to everything inside it", async () => {
    const { owner, groupId } = await groupWithOwner();
    await env.services.expenses.create({
      groupId,
      actorId: owner.id,
      input: {
        description: "Dinner",
        amount: "20.00",
        paidById: owner.id,
        splitMode: "equal",
        participants: [{ userId: owner.id }],
      },
    });

    await env.store.groups.delete(groupId);

    expect(await env.store.memberships.listForUser(owner.id)).toEqual([]);
    expect(await env.store.expenses.listForGroup(groupId)).toEqual([]);
    expect(await env.store.activity.listForGroup(groupId, 10)).toEqual([]);
  });
});
