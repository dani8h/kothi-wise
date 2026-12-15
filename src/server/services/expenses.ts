import { parseAmountToCents } from "@/lib/money";
import { resolveSplits, SplitError, type SplitMode } from "@/lib/splits";
import type { CreateExpenseInput } from "@/lib/validators";
import { invalid, notFound } from "../domain/errors";
import type { ExpenseSplit } from "../domain/types";
import type { DataStore, Repositories } from "../repositories/types";
import { expenseSummary } from "./activity";
import { groupOrThrow, requireMembership } from "./shared";

/** Convert a participant's raw input into the number `resolveSplits` wants. */
function participantValue(
  mode: SplitMode,
  raw: string | number | undefined,
): number | undefined {
  if (mode === "equal") return undefined;

  if (raw === undefined || raw === "") {
    throw new SplitError("Every person in the split needs a value");
  }

  // Exact amounts are money, so they go through the cents parser.
  if (mode === "exact") return parseAmountToCents(raw);

  const value = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(value)) {
    throw new SplitError(`"${raw}" is not a valid number`);
  }
  return value;
}

function positiveAmount(raw: string | number): number {
  const amountCents = parseAmountToCents(raw);
  if (amountCents <= 0) throw invalid("The amount must be greater than zero");
  return amountCents;
}

function readDate(raw: string | undefined, fallback: Date): Date {
  const date = raw ? new Date(raw) : fallback;
  if (Number.isNaN(date.getTime())) throw invalid("That date could not be read");
  return date;
}

/** Whoever paid and everyone in the split must belong to the group. */
async function assertParticipantsAreMembers(
  repos: Pick<Repositories, "memberships">,
  groupId: string,
  input: CreateExpenseInput,
): Promise<void> {
  const members = new Set(
    (await repos.memberships.listForGroup(groupId)).map((member) => member.userId),
  );

  if (!members.has(input.paidById)) {
    throw invalid("Whoever paid must be a member of the group");
  }
  if (input.participants.some((participant) => !members.has(participant.userId))) {
    throw invalid("Everyone in the split must be a member of the group");
  }
}

function splitsFor(amountCents: number, input: CreateExpenseInput): ExpenseSplit[] {
  return resolveSplits({
    totalCents: amountCents,
    mode: input.splitMode,
    participants: input.participants.map((participant) => ({
      userId: participant.userId,
      value: participantValue(input.splitMode, participant.value),
    })),
  }).map((split) => ({
    userId: split.userId,
    amountCents: split.amountCents,
    weight: split.weight ?? null,
  }));
}

export function createExpenseService(store: DataStore) {
  return {
    /**
     * Record an expense. The expense, its splits and its activity-log entry
     * are written in one transaction: all three exist, or none do.
     */
    async create({
      groupId,
      actorId,
      input,
    }: {
      groupId: string;
      actorId: string;
      input: CreateExpenseInput;
    }): Promise<string> {
      const id = crypto.randomUUID();

      await store.transaction(async (tx) => {
        await requireMembership(tx, groupId, actorId);
        const group = await groupOrThrow(tx, groupId);

        const amountCents = positiveAmount(input.amount);
        await assertParticipantsAreMembers(tx, groupId, input);
        const splits = splitsFor(amountCents, input);
        const spentAt = readDate(input.spentAt, new Date());

        await tx.expenses.create({
          id,
          groupId,
          description: input.description,
          amountCents,
          paidById: input.paidById,
          splitMode: input.splitMode,
          notes: input.notes || null,
          spentAt,
          createdById: actorId,
          splits,
        });

        await tx.activity.append({
          groupId,
          actorId,
          action: "expense.created",
          entityId: id,
          summary: expenseSummary("created", input.description, amountCents, group.currency),
          amountCents,
          metadata: { paidById: input.paidById, splitMode: input.splitMode, splits },
        });
      });

      return id;
    },

    /** Replace an expense's details and splits, and log the change. */
    async update({
      groupId,
      expenseId,
      actorId,
      input,
    }: {
      groupId: string;
      expenseId: string;
      actorId: string;
      input: CreateExpenseInput;
    }): Promise<void> {
      await store.transaction(async (tx) => {
        await requireMembership(tx, groupId, actorId);
        const group = await groupOrThrow(tx, groupId);

        const existing = await tx.expenses.findById(groupId, expenseId);
        if (!existing) throw notFound("That expense does not exist");

        const amountCents = positiveAmount(input.amount);
        await assertParticipantsAreMembers(tx, groupId, input);
        const splits = splitsFor(amountCents, input);
        const spentAt = readDate(input.spentAt, existing.spentAt);

        await tx.expenses.update(expenseId, {
          description: input.description,
          amountCents,
          paidById: input.paidById,
          splitMode: input.splitMode,
          notes: input.notes || null,
          spentAt,
          splits,
        });

        await tx.activity.append({
          groupId,
          actorId,
          action: "expense.updated",
          entityId: expenseId,
          summary: expenseSummary("updated", input.description, amountCents, group.currency),
          amountCents,
          metadata: {
            before: {
              description: existing.description,
              amountCents: existing.amountCents,
              paidById: existing.paidById,
            },
            after: {
              description: input.description,
              amountCents,
              paidById: input.paidById,
              splits,
            },
          },
        });
      });
    },

    /** Delete an expense and its splits, and log the removal. */
    async delete({
      groupId,
      expenseId,
      actorId,
    }: {
      groupId: string;
      expenseId: string;
      actorId: string;
    }): Promise<void> {
      await store.transaction(async (tx) => {
        await requireMembership(tx, groupId, actorId);
        const group = await groupOrThrow(tx, groupId);

        const existing = await tx.expenses.findById(groupId, expenseId);
        if (!existing) throw notFound("That expense does not exist");

        await tx.expenses.delete(expenseId);

        await tx.activity.append({
          groupId,
          actorId,
          action: "expense.deleted",
          entityId: expenseId,
          summary: expenseSummary(
            "deleted",
            existing.description,
            existing.amountCents,
            group.currency,
          ),
          amountCents: existing.amountCents,
          metadata: {
            description: existing.description,
            amountCents: existing.amountCents,
            paidById: existing.paidById,
            splitMode: existing.splitMode,
            splits: existing.splits.map((split) => ({
              userId: split.userId,
              amountCents: split.amountCents,
            })),
          },
        });
      });
    },
  };
}
