import { centsToDecimalString } from "@/lib/money";
import type { ActivityAction, ActivityEntityType } from "../domain/types";
import type { DataStore } from "../repositories/types";
import { displayName, requireMembership } from "./shared";

export function expenseSummary(
  action: "created" | "updated" | "deleted",
  description: string,
  amountCents: number,
  currency: string,
): string {
  const verb =
    action === "created" ? "added" : action === "updated" ? "edited" : "deleted";
  return `${verb} "${description}" (${currency} ${centsToDecimalString(amountCents)})`;
}

export function settlementSummary(
  action: "created" | "deleted",
  fromName: string,
  toName: string,
  amountCents: number,
  currency: string,
): string {
  const amount = `${currency} ${centsToDecimalString(amountCents)}`;
  return action === "created"
    ? `recorded a payment of ${amount} from ${fromName} to ${toName}`
    : `removed a payment of ${amount} from ${fromName} to ${toName}`;
}

export interface ActivityItem {
  id: string;
  action: ActivityAction;
  entityType: ActivityEntityType;
  entityId: string;
  summary: string;
  amountCents: number | null;
  createdAt: Date;
  actorName: string;
}

export function createActivityService(store: DataStore) {
  return {
    /** Most recent activity for a group, newest first. Members only. */
    async listForGroup({
      groupId,
      viewerId,
      limit = 50,
    }: {
      groupId: string;
      viewerId: string;
      limit?: number;
    }): Promise<ActivityItem[]> {
      await requireMembership(store, groupId, viewerId);

      const entries = await store.activity.listForGroup(groupId, limit);
      const actors = await store.users.findManyByIds(
        entries.flatMap((entry) => (entry.actorId ? [entry.actorId] : [])),
      );
      const nameById = new Map(actors.map((actor) => [actor.id, displayName(actor)]));

      return entries.map((entry) => ({
        id: entry.id,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        summary: entry.summary,
        amountCents: entry.amountCents,
        createdAt: entry.createdAt,
        actorName:
          (entry.actorId && nameById.get(entry.actorId)) || "Someone who left",
      }));
    },
  };
}
