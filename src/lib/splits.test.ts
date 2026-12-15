import { describe, expect, it } from "vitest";
import { sumCents } from "./money";
import { resolveSplits, SplitError } from "./splits";

const PEOPLE = ["alice", "bob", "carol"];

function equalParticipants() {
  return PEOPLE.map((userId) => ({ userId }));
}

describe("resolveSplits — equal", () => {
  it("splits evenly between everyone picked", () => {
    const result = resolveSplits({
      totalCents: 3000,
      mode: "equal",
      participants: equalParticipants(),
    });

    expect(result.map((split) => split.amountCents)).toEqual([1000, 1000, 1000]);
  });

  it("reconciles odd amounts to the total", () => {
    const result = resolveSplits({
      totalCents: 1000,
      mode: "equal",
      participants: equalParticipants(),
    });

    expect(result.map((split) => split.amountCents)).toEqual([334, 333, 333]);
    expect(sumCents(result.map((split) => split.amountCents))).toBe(1000);
  });
});

describe("resolveSplits — exact", () => {
  it("uses the amounts given", () => {
    const result = resolveSplits({
      totalCents: 1000,
      mode: "exact",
      participants: [
        { userId: "alice", value: 600 },
        { userId: "bob", value: 400 },
      ],
    });

    expect(result).toEqual([
      { userId: "alice", amountCents: 600, weight: null },
      { userId: "bob", amountCents: 400, weight: null },
    ]);
  });

  it("refuses amounts that do not add up to the total", () => {
    expect(() =>
      resolveSplits({
        totalCents: 1000,
        mode: "exact",
        participants: [
          { userId: "alice", value: 600 },
          { userId: "bob", value: 300 },
        ],
      }),
    ).toThrow(SplitError);
  });
});

describe("resolveSplits — shares", () => {
  it("weights each person by their share count", () => {
    const result = resolveSplits({
      totalCents: 1200,
      mode: "shares",
      participants: [
        { userId: "alice", value: 2 },
        { userId: "bob", value: 1 },
        { userId: "carol", value: 1 },
      ],
    });

    expect(result.map((split) => split.amountCents)).toEqual([600, 300, 300]);
    expect(result.map((split) => split.weight)).toEqual([2, 1, 1]);
  });

  it("requires a value for everyone", () => {
    expect(() =>
      resolveSplits({
        totalCents: 1200,
        mode: "shares",
        participants: [{ userId: "alice", value: 2 }, { userId: "bob" }],
      }),
    ).toThrow(SplitError);
  });
});

describe("resolveSplits — percent", () => {
  it("applies the percentages", () => {
    const result = resolveSplits({
      totalCents: 10000,
      mode: "percent",
      participants: [
        { userId: "alice", value: 50 },
        { userId: "bob", value: 30 },
        { userId: "carol", value: 20 },
      ],
    });

    expect(result.map((split) => split.amountCents)).toEqual([5000, 3000, 2000]);
  });

  it("still reconciles when the percentages do not divide cleanly", () => {
    const result = resolveSplits({
      totalCents: 1000,
      mode: "percent",
      participants: [
        { userId: "alice", value: 33.33 },
        { userId: "bob", value: 33.33 },
        { userId: "carol", value: 33.34 },
      ],
    });

    expect(sumCents(result.map((split) => split.amountCents))).toBe(1000);
  });

  it("refuses percentages that do not add up to 100", () => {
    expect(() =>
      resolveSplits({
        totalCents: 1000,
        mode: "percent",
        participants: [
          { userId: "alice", value: 50 },
          { userId: "bob", value: 30 },
        ],
      }),
    ).toThrow(SplitError);
  });
});

describe("resolveSplits — guard rails", () => {
  it("rejects a non-positive total", () => {
    expect(() =>
      resolveSplits({
        totalCents: 0,
        mode: "equal",
        participants: equalParticipants(),
      }),
    ).toThrow(SplitError);
  });

  it("rejects an empty participant list", () => {
    expect(() =>
      resolveSplits({ totalCents: 1000, mode: "equal", participants: [] }),
    ).toThrow(SplitError);
  });

  it("rejects the same person twice", () => {
    expect(() =>
      resolveSplits({
        totalCents: 1000,
        mode: "equal",
        participants: [{ userId: "alice" }, { userId: "alice" }],
      }),
    ).toThrow(SplitError);
  });
});
