import { parseAmountToCents } from "@/lib/money";
import type { CreateSettlementInput } from "@/lib/validators";
import { invalid, notFound } from "../domain/errors";
import type { DataStore, Repositories } from "../repositories/types";
import { settlementSummary } from "./activity";
import { displayName, groupOrThrow, requireMembership } from "./shared";

async function namesFor(
  repos: Pick<Repositories, "users">,
  userIds: string[],
): Promise<Map<string, string>> {
  const users = await repos.users.findManyByIds(userIds);
  return new Map(users.map((user) => [user.id, displayName(user)]));
}

export function createSettlementService(store: DataStore) {
  return {
    /** Record a repayment between two members, and log it. */
    async create({
      groupId,
      actorId,
      input,
    }: {
      groupId: string;
      actorId: string;
      input: CreateSettlementInput;
    }): Promise<string> {
      const id = crypto.randomUUID();

      await store.transaction(async (tx) => {
        await requireMembership(tx, groupId, actorId);
        const group = await groupOrThrow(tx, groupId);

        const fromUserId = input.fromUserId ?? actorId;
        if (fromUserId === input.toUserId) {
          throw invalid("A payment needs two different people");
        }

        const amountCents = parseAmountToCents(input.amount);
        if (amountCents <= 0) throw invalid("The amount must be greater than zero");

        const [from, to] = await Promise.all([
          tx.memberships.find(groupId, fromUserId),
          tx.memberships.find(groupId, input.toUserId),
        ]);
        if (!from || !to) {
          throw invalid("Both people in a payment must be members of the group");
        }

        const names = await namesFor(tx, [fromUserId, input.toUserId]);

        await tx.settlements.create({
          id,
          groupId,
          fromUserId,
          toUserId: input.toUserId,
          amountCents,
          note: input.note || null,
          createdById: actorId,
        });

        await tx.activity.append({
          groupId,
          actorId,
          action: "settlement.created",
          entityId: id,
          summary: settlementSummary(
            "created",
            names.get(fromUserId) ?? "someone",
            names.get(input.toUserId) ?? "someone",
            amountCents,
            group.currency,
          ),
          amountCents,
          metadata: { fromUserId, toUserId: input.toUserId, note: input.note },
        });
      });

      return id;
    },

    /** Remove a recorded repayment, and log the removal. */
    async delete({
      groupId,
      settlementId,
      actorId,
    }: {
      groupId: string;
      settlementId: string;
      actorId: string;
    }): Promise<void> {
      await store.transaction(async (tx) => {
        await requireMembership(tx, groupId, actorId);
        const group = await groupOrThrow(tx, groupId);

        const existing = await tx.settlements.findById(groupId, settlementId);
        if (!existing) throw notFound("That payment does not exist");

        const names = await namesFor(tx, [existing.fromUserId, existing.toUserId]);

        await tx.settlements.delete(settlementId);

        await tx.activity.append({
          groupId,
          actorId,
          action: "settlement.deleted",
          entityId: settlementId,
          summary: settlementSummary(
            "deleted",
            names.get(existing.fromUserId) ?? "someone",
            names.get(existing.toUserId) ?? "someone",
            existing.amountCents,
            group.currency,
          ),
          amountCents: existing.amountCents,
          metadata: {
            fromUserId: existing.fromUserId,
            toUserId: existing.toUserId,
            note: existing.note,
          },
        });
      });
    },
  };
}
