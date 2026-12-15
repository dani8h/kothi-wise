import { desc, eq } from "drizzle-orm";
import { activityLog } from "@/db/schema";
import type { ActivityEntry } from "../../domain/types";
import type { ActivityRepository } from "../types";
import type { SqliteContext } from "./context";

type ActivityRow = typeof activityLog.$inferSelect;

function toEntry(row: ActivityRow): ActivityEntry {
  return {
    id: row.id,
    groupId: row.groupId,
    actorId: row.actorId,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    summary: row.summary,
    amountCents: row.amountCents,
    metadata: row.metadata,
    createdAt: row.createdAt,
  };
}

export function createActivityRepository({
  db,
  run,
}: SqliteContext): ActivityRepository {
  return {
    append: (entry) =>
      run(() => {
        db.insert(activityLog)
          .values({
            groupId: entry.groupId,
            actorId: entry.actorId,
            action: entry.action,
            entityType: entry.action.startsWith("expense.") ? "expense" : "settlement",
            entityId: entry.entityId,
            summary: entry.summary,
            amountCents: entry.amountCents,
            metadata: entry.metadata ?? null,
            ...(entry.createdAt ? { createdAt: entry.createdAt } : {}),
          })
          .run();
      }),

    listForGroup: (groupId, limit) =>
      run(() =>
        db
          .select()
          .from(activityLog)
          .where(eq(activityLog.groupId, groupId))
          .orderBy(desc(activityLog.createdAt))
          .limit(limit)
          .all()
          .map(toEntry),
      ),
  };
}
