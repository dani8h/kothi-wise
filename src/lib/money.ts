/**
 * All money in this app is stored and computed as integer minor units
 * ("cents"), so splitting never loses or invents a fraction of a cent.
 */

export class AmountError extends Error {}

const AMOUNT_PATTERN = /^-?\d{1,13}(\.\d{1,2})?$/;

/** Parse user input such as "12.34" or 12.3 into integer cents. */
export function parseAmountToCents(input: string | number): number {
  const raw =
    typeof input === "number"
      ? Number.isFinite(input)
        ? input.toFixed(2)
        : "NaN"
      : input.trim().replace(/[,\s]/g, "");

  if (!AMOUNT_PATTERN.test(raw)) {
    throw new AmountError(`"${input}" is not a valid amount`);
  }

  const negative = raw.startsWith("-");
  const [whole, fraction = ""] = raw.replace("-", "").split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return negative ? -cents : cents;
}

/** Render integer cents as a decimal string, e.g. 1234 -> "12.34". */
export function centsToDecimalString(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.trunc(cents));
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/** Localised currency string for display. */
export function formatCents(cents: number, currency = "USD"): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
    }).format(cents / 100);
  } catch {
    return `${currency} ${centsToDecimalString(cents)}`;
  }
}

/**
 * Split a total into `count` parts as evenly as possible.
 * The leftover cents are handed to the first recipients, so the parts always
 * add back up to the total exactly.
 */
export function splitEqually(totalCents: number, count: number): number[] {
  if (!Number.isInteger(totalCents)) {
    throw new AmountError("totalCents must be an integer");
  }
  if (!Number.isInteger(count) || count < 1) {
    throw new AmountError("count must be a positive integer");
  }

  const sign = totalCents < 0 ? -1 : 1;
  const abs = Math.abs(totalCents);
  const base = Math.floor(abs / count);
  const remainder = abs - base * count;

  return Array.from(
    { length: count },
    (_, index) => sign * (base + (index < remainder ? 1 : 0)),
  );
}

/**
 * Split a total in proportion to `weights` using the largest-remainder
 * method, so the result sums to the total exactly and the rounding goes to
 * whoever was shortchanged most.
 */
export function splitByWeights(totalCents: number, weights: number[]): number[] {
  if (!Number.isInteger(totalCents)) {
    throw new AmountError("totalCents must be an integer");
  }
  if (weights.length === 0) {
    throw new AmountError("at least one weight is required");
  }
  if (weights.some((weight) => !Number.isFinite(weight) || weight < 0)) {
    throw new AmountError("weights must be non-negative numbers");
  }

  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  if (totalWeight <= 0) {
    throw new AmountError("weights must add up to more than zero");
  }

  const sign = totalCents < 0 ? -1 : 1;
  const abs = Math.abs(totalCents);

  const exact = weights.map((weight) => (abs * weight) / totalWeight);
  const floors = exact.map((value) => Math.floor(value));
  let remainder = abs - floors.reduce((sum, value) => sum + value, 0);

  const order = exact
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);

  const result = [...floors];
  for (const { index } of order) {
    if (remainder <= 0) break;
    result[index] += 1;
    remainder -= 1;
  }

  return result.map((value) => sign * value);
}

export function sumCents(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0);
}
