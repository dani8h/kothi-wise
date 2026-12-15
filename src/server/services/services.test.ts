import { beforeEach, describe, expect, it } from "vitest";
import type { CreateExpenseInput } from "@/lib/validators";
import { DomainError, type DomainErrorKind } from "../domain/errors";
import {
  createTestEnvironment,
  createTestUser,
  sleep,
  type TestEnvironment,
} from "../testing";

let env: TestEnvironment;

beforeEach(() => {
  env = createTestEnvironment();
});

/** Asserts a promise rejects with a domain error of the given kind. */
async function expectDomainError(promise: Promise<unknown>, kind: DomainErrorKind) {
  const error = await promise.then(
    () => {
      throw new Error(`expected a "${kind}" error, but it succeeded`);
    },
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(DomainError);
  expect((error as DomainError).kind).toBe(kind);
}

/** A group owned by the first user, with every user as a member. */
async function groupOf(count: number) {
  const users = [];
  for (let i = 0; i < count; i += 1) {
    users.push(await createTestUser(env, `Person ${i + 1}`));
    await sleep(2); // distinct join times, so "longest-standing" is well defined
  }

  const { id: groupId } = await env.services.groups.create({
    ownerId: users[0].id,
    name: "Trip",
    currency: "INR",
  });

  for (const user of users.slice(1)) {
    await sleep(2);
    await env.store.memberships.add({ groupId, userId: user.id, role: "member" });
  }

  return { groupId, users };
}

function evenSplit(paidById: string, amount: string, userIds: string[]): CreateExpenseInput {
  return {
    description: "Dinner",
    amount,
    paidById,
    splitMode: "equal",
    participants: userIds.map((userId) => ({ userId })),
  };
}

describe("users", () => {
  it("registers, then refuses the same email in any case", async () => {
    await env.services.users.register({
      name: "Danish",
      email: "Danish@Example.test",
      password: "long-enough-password",
    });

    await expectDomainError(
      env.services.users.register({
        name: "Impostor",
        email: "  danish@example.TEST ",
        password: "another-password",
      }),
      "conflict",
    );
  });

  it("verifies credentials without saying which part was wrong", async () => {
    await env.services.users.register({
      name: "Danish",
      email: "danish@example.test",
      password: "correct-password",
    });

    expect(
      await env.services.users.verifyCredentials("DANISH@example.test", "correct-password"),
    ).toMatchObject({ email: "danish@example.test" });
    expect(
      await env.services.users.verifyCredentials("danish@example.test", "wrong-password"),
    ).toBeNull();
    expect(
      await env.services.users.verifyCredentials("nobody@example.test", "correct-password"),
    ).toBeNull();
  });
});

describe("groups", () => {
  it("makes the creator the owner", async () => {
    const { groupId, users } = await groupOf(1);
    expect(await env.store.memberships.find(groupId, users[0].id)).toMatchObject({
      role: "owner",
    });
  });

  it("hides a group from non-members entirely", async () => {
    const { groupId } = await groupOf(1);
    const outsider = await createTestUser(env);

    await expectDomainError(
      env.services.groups.getOverview({ groupId, viewerId: outsider.id }),
      "not_found",
    );
  });

  it("lets only the owner change settings", async () => {
    const { groupId, users } = await groupOf(2);

    await expectDomainError(
      env.services.groups.update({
        groupId,
        actorId: users[1].id,
        changes: { currency: "USD" },
      }),
      "forbidden",
    );

    await env.services.groups.update({
      groupId,
      actorId: users[0].id,
      changes: { currency: "USD" },
    });
    expect((await env.store.groups.findById(groupId))?.currency).toBe("USD");
  });

  it("leaves untouched fields alone on a partial update", async () => {
    const { groupId, users } = await groupOf(1);

    await env.services.groups.update({
      groupId,
      actorId: users[0].id,
      changes: { name: "Renamed" },
    });

    expect(await env.store.groups.findById(groupId)).toMatchObject({
      name: "Renamed",
      currency: "INR",
    });
  });
});

describe("expenses", () => {
  it("writes the expense, its splits and its log entry together", async () => {
    const { groupId, users } = await groupOf(2);
    const ids = users.map((user) => user.id);

    const expenseId = await env.services.expenses.create({
      groupId,
      actorId: ids[0],
      input: evenSplit(ids[0], "5000.00", ids),
    });

    const expense = await env.store.expenses.findById(groupId, expenseId);
    expect(expense?.splits.map((split) => split.amountCents)).toEqual([250000, 250000]);

    const [entry] = await env.store.activity.listForGroup(groupId, 10);
    expect(entry).toMatchObject({
      action: "expense.created",
      entityId: expenseId,
      summary: 'added "Dinner" (INR 5000.00)',
    });

    const overview = await env.services.groups.getOverview({ groupId, viewerId: ids[0] });
    expect(overview.members.find((m) => m.userId === ids[1])?.netCents).toBe(-250000);
  });

  it("refuses a payer or participant from outside the group", async () => {
    const { groupId, users } = await groupOf(1);
    const outsider = await createTestUser(env);

    await expectDomainError(
      env.services.expenses.create({
        groupId,
        actorId: users[0].id,
        input: evenSplit(outsider.id, "10.00", [users[0].id]),
      }),
      "invalid",
    );
    await expectDomainError(
      env.services.expenses.create({
        groupId,
        actorId: users[0].id,
        input: evenSplit(users[0].id, "10.00", [users[0].id, outsider.id]),
      }),
      "invalid",
    );

    // Nothing was half-written by the failed attempts.
    expect(await env.store.expenses.listForGroup(groupId)).toEqual([]);
    expect(await env.store.activity.listForGroup(groupId, 10)).toEqual([]);
  });

  it("refuses non-members as if the group did not exist", async () => {
    const { groupId, users } = await groupOf(1);
    const outsider = await createTestUser(env);

    await expectDomainError(
      env.services.expenses.create({
        groupId,
        actorId: outsider.id,
        input: evenSplit(users[0].id, "10.00", [users[0].id]),
      }),
      "not_found",
    );
  });

  it("replaces splits on edit and logs before and after", async () => {
    const { groupId, users } = await groupOf(2);
    const ids = users.map((user) => user.id);
    const expenseId = await env.services.expenses.create({
      groupId,
      actorId: ids[0],
      input: evenSplit(ids[0], "100.00", ids),
    });

    await env.services.expenses.update({
      groupId,
      expenseId,
      actorId: ids[1],
      input: {
        ...evenSplit(ids[0], "100.00", ids),
        splitMode: "percent",
        participants: [
          { userId: ids[0], value: 62.5 },
          { userId: ids[1], value: 37.5 },
        ],
      },
    });

    const expense = await env.store.expenses.findById(groupId, expenseId);
    expect(expense?.splits).toEqual([
      { userId: ids[0], amountCents: 6250, weight: 62.5 },
      { userId: ids[1], amountCents: 3750, weight: 37.5 },
    ]);

    const [latest] = await env.store.activity.listForGroup(groupId, 10);
    expect(latest).toMatchObject({ action: "expense.updated", actorId: ids[1] });
  });

  it("logs deletions so the audit trail outlives the expense", async () => {
    const { groupId, users } = await groupOf(1);
    const id = users[0].id;
    const expenseId = await env.services.expenses.create({
      groupId,
      actorId: id,
      input: evenSplit(id, "12.00", [id]),
    });

    await env.services.expenses.delete({ groupId, expenseId, actorId: id });

    expect(await env.store.expenses.findById(groupId, expenseId)).toBeNull();
    const actions = (await env.store.activity.listForGroup(groupId, 10)).map(
      (entry) => entry.action,
    );
    expect(actions).toContain("expense.deleted");
  });
});

describe("settlements", () => {
  it("clears a debt", async () => {
    const { groupId, users } = await groupOf(2);
    const [payer, debtor] = users.map((user) => user.id);
    await env.services.expenses.create({
      groupId,
      actorId: payer,
      input: evenSplit(payer, "50.00", [payer, debtor]),
    });

    await env.services.settlements.create({
      groupId,
      actorId: debtor,
      input: { toUserId: payer, amount: "25.00" },
    });

    const overview = await env.services.groups.getOverview({ groupId, viewerId: payer });
    expect(overview.members.every((member) => member.netCents === 0)).toBe(true);
    expect(overview.transfers).toEqual([]);
  });

  it("refuses paying yourself or someone outside the group", async () => {
    const { groupId, users } = await groupOf(1);
    const outsider = await createTestUser(env);

    await expectDomainError(
      env.services.settlements.create({
        groupId,
        actorId: users[0].id,
        input: { toUserId: users[0].id, amount: "5.00" },
      }),
      "invalid",
    );
    await expectDomainError(
      env.services.settlements.create({
        groupId,
        actorId: users[0].id,
        input: { toUserId: outsider.id, amount: "5.00" },
      }),
      "invalid",
    );
  });
});

describe("invites", () => {
  it("joins once, and is harmless to accept twice", async () => {
    const { groupId, users } = await groupOf(1);
    const friend = await createTestUser(env);
    const invite = await env.services.invites.create({ groupId, actorId: users[0].id });

    const first = await env.services.invites.accept({
      token: invite.token,
      userId: friend.id,
      userEmail: friend.email,
    });
    const second = await env.services.invites.accept({
      token: invite.token,
      userId: friend.id,
      userEmail: friend.email,
    });

    expect(first).toEqual({ groupId, alreadyMember: false });
    expect(second).toEqual({ groupId, alreadyMember: true });
    expect((await env.store.invites.findByToken(invite.token))?.acceptedCount).toBe(1);
  });

  it("only lets the addressed person use an emailed invite", async () => {
    const { groupId, users } = await groupOf(1);
    const intended = await createTestUser(env);
    const someoneElse = await createTestUser(env);
    const invite = await env.services.invites.create({
      groupId,
      actorId: users[0].id,
      email: intended.email.toUpperCase(),
    });

    await expectDomainError(
      env.services.invites.accept({
        token: invite.token,
        userId: someoneElse.id,
        userEmail: someoneElse.email,
      }),
      "forbidden",
    );

    await expect(
      env.services.invites.accept({
        token: invite.token,
        userId: intended.id,
        userEmail: intended.email,
      }),
    ).resolves.toMatchObject({ alreadyMember: false });
  });

  it("refuses a revoked invite", async () => {
    const { groupId, users } = await groupOf(1);
    const friend = await createTestUser(env);
    const invite = await env.services.invites.create({ groupId, actorId: users[0].id });
    await env.services.invites.revoke({ groupId, inviteId: invite.id, actorId: users[0].id });

    await expectDomainError(
      env.services.invites.accept({
        token: invite.token,
        userId: friend.id,
        userEmail: friend.email,
      }),
      "gone",
    );
    expect((await env.services.invites.preview(invite.token)).state).toBe("revoked");
  });
});

describe("leaving and removing members", () => {
  it("blocks leaving while you still owe money", async () => {
    const { groupId, users } = await groupOf(2);
    const [payer, debtor] = users.map((user) => user.id);
    await env.services.expenses.create({
      groupId,
      actorId: payer,
      input: evenSplit(payer, "50.00", [payer, debtor]),
    });

    await expectDomainError(
      env.services.groups.removeMember({ groupId, actorId: debtor, targetId: debtor }),
      "conflict",
    );
  });

  it("hands ownership to the longest-standing member when the owner leaves", async () => {
    const { groupId, users } = await groupOf(3);

    const result = await env.services.groups.removeMember({
      groupId,
      actorId: users[0].id,
      targetId: users[0].id,
    });

    expect(result).toEqual({ groupDeleted: false, promotedOwnerId: users[1].id });
    expect((await env.store.memberships.find(groupId, users[1].id))?.role).toBe("owner");
  });

  it("deletes the group when the last member leaves", async () => {
    const { groupId, users } = await groupOf(1);

    const result = await env.services.groups.removeMember({
      groupId,
      actorId: users[0].id,
      targetId: users[0].id,
    });

    expect(result.groupDeleted).toBe(true);
    expect(await env.store.groups.findById(groupId)).toBeNull();
  });

  it("does not let an ordinary member remove someone else", async () => {
    const { groupId, users } = await groupOf(3);

    await expectDomainError(
      env.services.groups.removeMember({
        groupId,
        actorId: users[1].id,
        targetId: users[2].id,
      }),
      "forbidden",
    );
  });
});
