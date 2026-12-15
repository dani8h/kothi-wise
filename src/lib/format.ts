/**
 * Dates are formatted with a fixed locale and time zone so a server render
 * and a client render always produce the same string. Locale-dependent
 * formatting inside client components causes hydration mismatches.
 */

const DATE = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

const SHORT_DATE = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

const DATE_TIME = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "UTC",
});

function toDate(value: Date | string | number): Date {
  return value instanceof Date ? value : new Date(value);
}

export function formatDate(value: Date | string | number): string {
  return DATE.format(toDate(value));
}

export function formatShortDate(value: Date | string | number): string {
  return SHORT_DATE.format(toDate(value));
}

export function formatDateTime(value: Date | string | number): string {
  return DATE_TIME.format(toDate(value));
}
