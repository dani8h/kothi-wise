import { describe, expect, it } from "vitest";
import {
  AmountError,
  centsToDecimalString,
  parseAmountToCents,
  splitByWeights,
  splitEqually,
  sumCents,
} from "./money";

describe("parseAmountToCents", () => {
  it.each([
    ["12.34", 1234],
    ["0.05", 5],
    ["7", 700],
    ["7.5", 750],
    ["1,234.50", 123450],
    ["  12.3  ", 1230],
    ["-4.20", -420],
  ])("reads %s as %i cents", (input, expected) => {
    expect(parseAmountToCents(input)).toBe(expected);
  });

  it("accepts numbers", () => {
    expect(parseAmountToCents(12.34)).toBe(1234);
    expect(parseAmountToCents(0.1)).toBe(10);
  });

  it.each(["", "abc", "1.234", "1.2.3", "$5", "NaN"])(
    "rejects %s",
    (input) => {
      expect(() => parseAmountToCents(input)).toThrow(AmountError);
    },
  );
});

describe("centsToDecimalString", () => {
  it.each([
    [1234, "12.34"],
    [5, "0.05"],
    [0, "0.00"],
    [-420, "-4.20"],
  ])("renders %i as %s", (cents, expected) => {
    expect(centsToDecimalString(cents)).toBe(expected);
  });
});

describe("splitEqually", () => {
  it("divides evenly when it can", () => {
    expect(splitEqually(1000, 4)).toEqual([250, 250, 250, 250]);
  });

  it("gives the leftover cents to the first people", () => {
    expect(splitEqually(1000, 3)).toEqual([334, 333, 333]);
    expect(splitEqually(10, 4)).toEqual([3, 3, 2, 2]);
  });

  it("never loses or invents a cent", () => {
    for (let total = 1; total <= 300; total += 1) {
      for (let count = 1; count <= 8; count += 1) {
        expect(sumCents(splitEqually(total, count))).toBe(total);
      }
    }
  });

  it("rejects nonsense input", () => {
    expect(() => splitEqually(100, 0)).toThrow(AmountError);
    expect(() => splitEqually(10.5, 2)).toThrow(AmountError);
  });
});

describe("splitByWeights", () => {
  it("splits in proportion", () => {
    expect(splitByWeights(1000, [2, 1])).toEqual([667, 333]);
    expect(splitByWeights(900, [1, 1, 1])).toEqual([300, 300, 300]);
  });

  it("gives rounding cents to whoever was shortchanged most", () => {
    expect(splitByWeights(1000, [1, 1, 1])).toEqual([334, 333, 333]);
  });

  it("handles a zero weight", () => {
    expect(splitByWeights(1000, [1, 0, 1])).toEqual([500, 0, 500]);
  });

  it("always sums to the total", () => {
    const weightSets = [
      [1, 2, 3],
      [5, 5, 1],
      [1],
      [7, 1, 1, 1],
      [33.3, 33.3, 33.4],
    ];
    for (const weights of weightSets) {
      for (let total = 1; total <= 200; total += 1) {
        expect(sumCents(splitByWeights(total, weights))).toBe(total);
      }
    }
  });

  it("rejects weights that add up to nothing", () => {
    expect(() => splitByWeights(100, [0, 0])).toThrow(AmountError);
    expect(() => splitByWeights(100, [])).toThrow(AmountError);
    expect(() => splitByWeights(100, [-1, 2])).toThrow(AmountError);
  });
});
