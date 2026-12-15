import { and, desc, eq, inArray } from "drizzle-orm";
import { settlements } from "@/db/schema";
import type { Settlement } from "../../domain/types";
import type { SettlementRepository } from "../types";
import { type SqliteContext, unique } from "./context";

type SettlementRow = typeof settlements.$inferSelect;

function toSettlement(row: SettlementRow): Settlement {
  return {
    id: row.id,
    groupId: row.groupId,
    fromUserId: row.fromUserId,
    toUserId: row.toUserId,
    amountCents: row.amountCents,
    note: row.note,
    settledAt: row.settledAt,
    createdById: row.createdById,
    createdAt: row.createdAt,
  };
}

export function createSettlementRepository({
  db,
  run,
}: SqliteContext): SettlementRepository {
  return {
    findById: (groupId, settlementId) =>
      run(() => {
        const row = db
          .select()
          .from(settlements)
          .where(
            and(eq(settlements.id, settlementId), eq(settlements.groupId, groupId)),
          )
          .get();
        return row ? toSettlement(row) : null;
      }),

    listForGroup: (groupId) =>
      run(() =>
        db
          .select()
          .from(settlements)
          .where(eq(settlements.groupId, groupId))
          .orderBy(desc(settlements.settledAt))
          .all()
          .map(toSettlement),
      ),

    listForGroups: (groupIds) =>
      run(() => {
        if (groupIds.length === 0) return [];
        return db
          .select()
          .from(settlements)
          .where(inArray(settlements.groupId, unique(groupIds)))
          .orderBy(desc(settlements.settledAt))
          .all()
          .map(toSettlement);
      }),

    create: (input) =>
      run(() => {
        db.insert(settlements)
          .values({
            id: input.id,
            groupId: input.groupId,
            fromUserId: input.fromUserId,
            toUserId: input.toUserId,
            amountCents: input.amountCents,
            note: input.note,
            createdById: input.createdById,
            ...(input.settledAt ? { settledAt: input.settledAt } : {}),
          })
          .run();
      }),

    delete: (id) =>
      run(() => {
        db.delete(settlements).where(eq(settlements.id, id)).run();
      }),
  };
}
