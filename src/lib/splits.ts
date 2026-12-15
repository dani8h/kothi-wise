import { splitByWeights, splitEqually, sumCents } from "./money";

export type SplitMode = "equal" | "exact" | "shares" | "percent";

export class SplitError extends Error {}

export interface SplitParticipant {
  userId: string;
  /**
   * Meaning depends on the mode:
   *  - `exact`   integer cents this participant owes
   *  - `shares`  number of shares (e.g. 2 for a couple)
   *  - `percent` percentage of the total
   *  - `equal`   ignored
   */
  value?: number;
}

export interface ResolvedSplit {
  userId: string;
  amountCents: number;
  weight: number | null;
}

export interface ResolveSplitsOptions {
  totalCents: number;
  mode: SplitMode;
  participants: SplitParticipant[];
}

/**
 * Turn "who is involved and how" into an exact per-person amount in cents.
 * The resolved amounts always add up to `totalCents`.
 */
export function resolveSplits({
  totalCents,
  mode,
  participants,
}: ResolveSplitsOptions): ResolvedSplit[] {
  if (!Number.isInteger(totalCents) || totalCents <= 0) {
    throw new SplitError("The expense total must be a positive amount");
  }
  if (participants.length === 0) {
    throw new SplitError("Pick at least one person to split between");
  }

  const seen = new Set<string>();
  for (const participant of participants) {
    if (seen.has(participant.userId)) {
      throw new SplitError("The same person was added to the split twice");
    }
    seen.add(participant.userId);
  }

  const userIds = participants.map((participant) => participant.userId);

  switch (mode) {
    case "equal": {
      const amounts = splitEqually(totalCents, participants.length);
      return userIds.map((userId, index) => ({
        userId,
        amountCents: amounts[index],
        weight: null,
      }));
    }

    case "exact": {
      const amounts = participants.map((participant) =>
        requireValue(participant, "an amount"),
      );
      if (amounts.some((amount) => !Number.isInteger(amount) || amount < 0)) {
        throw new SplitError("Exact amounts must be whole, non-negative cents");
      }
      const total = sumCents(amounts);
      if (total !== totalCents) {
        throw new SplitError(
          `Exact amounts add up to ${total / 100}, but the expense total is ${
            totalCents / 100
          }`,
        );
      }
      return userIds.map((userId, index) => ({
        userId,
        amountCents: amounts[index],
        weight: null,
      }));
    }

    case "shares": {
      const weights = participants.map((participant) =>
        requireValue(participant, "a share count"),
      );
      if (weights.some((weight) => !Number.isInteger(weight) || weight < 0)) {
        throw new SplitError("Shares must be whole, non-negative numbers");
      }
      const amounts = splitByWeights(totalCents, weights);
      return userIds.map((userId, index) => ({
        userId,
        amountCents: amounts[index],
        weight: weights[index],
      }));
    }

    case "percent": {
      const weights = participants.map((participant) =>
        requireValue(participant, "a percentage"),
      );
      if (weights.some((weight) => weight < 0)) {
        throw new SplitError("Percentages cannot be negative");
      }
      const total = weights.reduce((sum, weight) => sum + weight, 0);
      if (Math.abs(total - 100) > 0.01) {
        throw new SplitError(
          `Percentages must add up to 100 (they add up to ${total})`,
        );
      }
      const amounts = splitByWeights(totalCents, weights);
      return userIds.map((userId, index) => ({
        userId,
        amountCents: amounts[index],
        weight: weights[index],
      }));
    }

    default: {
      const exhaustive: never = mode;
      throw new SplitError(`Unknown split mode: ${String(exhaustive)}`);
    }
  }
}

function requireValue(participant: SplitParticipant, label: string): number {
  if (participant.value === undefined || participant.value === null) {
    throw new SplitError(`Every person in the split needs ${label}`);
  }
  if (!Number.isFinite(participant.value)) {
    throw new SplitError(`Every person in the split needs ${label}`);
  }
  return participant.value;
}
