/**
 * Currencies offered in the UI.
 *
 * All of these have two minor units, which matches how amounts are stored
 * (integer cents). Zero-decimal currencies such as JPY are deliberately left
 * out: they would display rounded shares that no longer add up on screen.
 */
export const CURRENCIES = [
  { code: "USD", label: "US dollar" },
  { code: "EUR", label: "Euro" },
  { code: "GBP", label: "British pound" },
  { code: "INR", label: "Indian rupee" },
  { code: "AED", label: "UAE dirham" },
  { code: "CAD", label: "Canadian dollar" },
  { code: "AUD", label: "Australian dollar" },
  { code: "NZD", label: "New Zealand dollar" },
  { code: "SGD", label: "Singapore dollar" },
  { code: "CHF", label: "Swiss franc" },
  { code: "SEK", label: "Swedish krona" },
  { code: "ZAR", label: "South African rand" },
] as const;

export type CurrencyCode = (typeof CURRENCIES)[number]["code"];

export const DEFAULT_CURRENCY: CurrencyCode = "USD";
