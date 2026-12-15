import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { expenseSplits, expenses } from "@/db/schema";
import type { Expense, ExpenseSplit } from "../../domain/types";
import type { ExpenseRepository } from "../types";
import { type SqliteContext, type SqliteDb, unique } from "./context";

type ExpenseRow = typeof expenses.$inferSelect;

/** Load the splits for a batch of expenses in one query and attach them. */
function withSplits(db: SqliteDb, rows: ExpenseRow[]): Expense[] {
  if (rows.length === 0) return [];

  const splitRows = db
    .select()
    .from(expenseSplits)
    .where(inArray(expenseSplits.expenseId, unique(rows.map((row) => row.id))))
    // Insertion order, so people appear in the order they were added.
    .orderBy(sql`rowid`)
    .all();

  const splitsByExpense = new Map<string, ExpenseSplit[]>();
  for (const split of splitRows) {
    const list = splitsByExpense.get(split.expenseId) ?? [];
    list.push({
      userId: split.userId,
      amountCents: split.amountCents,
      weight: split.weight,
    });
    splitsByExpense.set(split.expenseId, list);
  }

  return rows.map((row) => ({
    id: row.id,
    groupId: row.groupId,
    description: row.description,
    amountCents: row.amountCents,
    paidById: row.paidById,
    splitMode: row.splitMode,
    notes: row.notes,
    spentAt: row.spentAt,
    createdById: row.createdById,
    createdAt: row.createdAt,
    splits: splitsByExpense.get(row.id) ?? [],
  }));
}

function splitRows(expenseId: string, splits: ExpenseSplit[]) {
  return splits.map((split) => ({
    expenseId,
    userId: split.userId,
    amountCents: split.amountCents,
    weight: split.weight,
  }));
}

export function createExpenseRepository({
  db,
  connection,
  run,
}: SqliteContext): ExpenseRepository {
  const newestFirst = [desc(expenses.spentAt), desc(expenses.createdAt)];

  return {
    findById: (groupId, expenseId) =>
      run(() => {
        const row = db
          .select()
          .from(expenses)
          .where(and(eq(expenses.id, expenseId), eq(expenses.groupId, groupId)))
          .get();
        return row ? withSplits(db, [row])[0] : null;
      }),

    listForGroup: (groupId) =>
      run(() =>
        withSplits(
          db,
          db
            .select()
            .from(expenses)
            .where(eq(expenses.groupId, groupId))
            .orderBy(...newestFirst)
            .all(),
        ),
      ),

    listForGroups: (groupIds) =>
      run(() => {
        if (groupIds.length === 0) return [];
        return withSplits(
          db,
          db
            .select()
            .from(expenses)
            .where(inArray(expenses.groupId, unique(groupIds)))
            .orderBy(...newestFirst)
            .all(),
        );
      }),

    // The expense and its splits are one aggregate. Each write below runs in
    // its own transaction, which becomes a savepoint when the caller already
    // has a unit of work open.

    create: (input) =>
      run(() =>
        connection.transaction(() => {
          db.insert(expenses)
            .values({
              id: input.id,
              groupId: input.groupId,
              description: input.description,
              amountCents: input.amountCents,
              paidById: input.paidById,
              splitMode: input.splitMode,
              notes: input.notes,
              spentAt: input.spentAt,
              createdById: input.createdById,
            })
            .run();

          if (input.splits.length > 0) {
            db.insert(expenseSplits).values(splitRows(input.id, input.splits)).run();
          }
        })(),
      ),

    update: (id, changes) =>
      run(() =>
        connection.transaction(() => {
          db.update(expenses)
            .set({
              description: changes.description,
              amountCents: changes.amountCents,
              paidById: changes.paidById,
              splitMode: changes.splitMode,
              notes: changes.notes,
              spentAt: changes.spentAt,
            })
            .where(eq(expenses.id, id))
            .run();

          db.delete(expenseSplits).where(eq(expenseSplits.expenseId, id)).run();

          if (changes.splits.length > 0) {
            db.insert(expenseSplits).values(splitRows(id, changes.splits)).run();
          }
        })(),
      ),

    delete: (id) =>
      run(() =>
        connection.transaction(() => {
          // Explicit rather than relying on the cascade.
          db.delete(expenseSplits).where(eq(expenseSplits.expenseId, id)).run();
          db.delete(expenses).where(eq(expenses.id, id)).run();
        })(),
      ),
  };
}
