import { describe, expect, it } from "vitest";
import { balancesForUser, computeNetBalances, simplifyDebts } from "./balances";

const MEMBERS = ["alice", "bob", "carol"];

describe("computeNetBalances", () => {
  it("credits the payer and debits each share", () => {
    const net = computeNetBalances({
      memberIds: MEMBERS,
      expenses: [
        {
          paidById: "alice",
          amountCents: 3000,
          splits: [
            { userId: "alice", amountCents: 1000 },
            { userId: "bob", amountCents: 1000 },
            { userId: "carol", amountCents: 1000 },
          ],
        },
      ],
      settlements: [],
    });

    expect(net).toEqual({ alice: 2000, bob: -1000, carol: -1000 });
  });

  it("always sums to zero across the group", () => {
    const net = computeNetBalances({
      memberIds: MEMBERS,
      expenses: [
        {
          paidById: "bob",
          amountCents: 1000,
          splits: [
            { userId: "alice", amountCents: 334 },
            { userId: "bob", amountCents: 333 },
            { userId: "carol", amountCents: 333 },
          ],
        },
        {
          paidById: "carol",
          amountCents: 4550,
          splits: [
            { userId: "alice", amountCents: 2275 },
            { userId: "carol", amountCents: 2275 },
          ],
        },
      ],
      settlements: [],
    });

    const total = Object.values(net).reduce((sum, value) => sum + value, 0);
    expect(total).toBe(0);
  });

  it("moves a settlement back the other way", () => {
    const net = computeNetBalances({
      memberIds: ["alice", "bob"],
      expenses: [
        {
          paidById: "alice",
          amountCents: 2000,
          splits: [
            { userId: "alice", amountCents: 1000 },
            { userId: "bob", amountCents: 1000 },
          ],
        },
      ],
      settlements: [
        { fromUserId: "bob", toUserId: "alice", amountCents: 1000 },
      ],
    });

    expect(net).toEqual({ alice: 0, bob: 0 });
  });

  it("starts members with no activity at zero", () => {
    const net = computeNetBalances({
      memberIds: MEMBERS,
      expenses: [],
      settlements: [],
    });

    expect(net).toEqual({ alice: 0, bob: 0, carol: 0 });
  });
});

describe("simplifyDebts", () => {
  it("points every debtor at a creditor", () => {
    const transfers = simplifyDebts({ alice: 2000, bob: -1000, carol: -1000 });

    expect(transfers).toEqual([
      { fromUserId: "bob", toUserId: "alice", amountCents: 1000 },
      { fromUserId: "carol", toUserId: "alice", amountCents: 1000 },
    ]);
  });

  it("returns nothing when the group is settled", () => {
    expect(simplifyDebts({ alice: 0, bob: 0 })).toEqual([]);
  });

  it("uses at most n-1 transfers and clears every balance", () => {
    const net = { a: 5000, b: 2500, c: -3000, d: -4500 };
    const transfers = simplifyDebts(net);

    expect(transfers.length).toBeLessThanOrEqual(
      Object.keys(net).length - 1,
    );

    const settled = { ...net };
    for (const transfer of transfers) {
      settled[transfer.fromUserId as keyof typeof settled] +=
        transfer.amountCents;
      settled[transfer.toUserId as keyof typeof settled] -=
        transfer.amountCents;
    }
    expect(Object.values(settled)).toEqual([0, 0, 0, 0]);
  });

  it("is deterministic", () => {
    const net = { a: 1500, b: -500, c: -1000 };
    expect(simplifyDebts(net)).toEqual(simplifyDebts(net));
  });
});

describe("balancesForUser", () => {
  it("shows what the user owes as a negative number", () => {
    const rows = balancesForUser("bob", {
      alice: 2000,
      bob: -1000,
      carol: -1000,
    });

    expect(rows).toEqual([{ otherUserId: "alice", amountCents: -1000 }]);
  });

  it("shows what the user is owed as a positive number", () => {
    const rows = balancesForUser("alice", {
      alice: 2000,
      bob: -1000,
      carol: -1000,
    });

    expect(rows).toEqual([
      { otherUserId: "bob", amountCents: 1000 },
      { otherUserId: "carol", amountCents: 1000 },
    ]);
  });
});
