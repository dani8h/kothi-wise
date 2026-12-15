"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { centsToDecimalString, formatCents } from "@/lib/money";
import type { SplitMode } from "@/lib/splits";
import {
  ExpenseForm,
  type ExpenseFormInitial,
  type ExpenseFormMember,
} from "./expense-form";

export interface ExpenseListItem {
  id: string;
  description: string;
  amountCents: number;
  splitMode: SplitMode;
  notes: string | null;
  /** Pre-formatted on the server so the markup hydrates identically. */
  spentAtLabel: string;
  /** yyyy-mm-dd, used to prefill the edit form. */
  spentAtDate: string;
  paidBy: { id: string; name: string };
  splits: {
    userId: string;
    name: string;
    amountCents: number;
    weight: number | null;
  }[];
}

const MODE_LABELS: Record<string, string> = {
  equal: "Split equally",
  exact: "Exact amounts",
  shares: "By shares",
  percent: "By percentage",
};

/** Rebuild the form's starting values from a saved expense. */
function toFormInitial(expense: ExpenseListItem): ExpenseFormInitial {
  return {
    id: expense.id,
    description: expense.description,
    amount: centsToDecimalString(expense.amountCents),
    paidById: expense.paidBy.id,
    splitMode: expense.splitMode,
    notes: expense.notes ?? "",
    spentAtDate: expense.spentAtDate,
    participants: expense.splits.map((split) => ({
      userId: split.userId,
      value:
        expense.splitMode === "exact"
          ? centsToDecimalString(split.amountCents)
          : split.weight === null
            ? ""
            : String(split.weight),
    })),
  };
}

export function ExpenseList({
  groupId,
  currency,
  expenses,
  members,
  currentUserId,
}: {
  groupId: string;
  currency: string;
  expenses: ExpenseListItem[];
  members: ExpenseFormMember[];
  currentUserId: string;
}) {
  const router = useRouter();
  const [expanded, setExpanded] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function remove(expenseId: string) {
    if (!window.confirm("Delete this expense? This cannot be undone.")) return;

    setDeleting(expenseId);
    setError("");

    try {
      const response = await fetch(
        `/api/groups/${groupId}/expenses/${expenseId}`,
        { method: "DELETE" },
      );

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        setError(body.error ?? "Could not delete that expense");
        return;
      }

      setExpanded(null);
      router.refresh();
    } catch {
      setError("Could not delete that expense. Please try again.");
    } finally {
      setDeleting(null);
    }
  }

  if (expenses.length === 0) {
    return (
      <div className="card p-8 text-center">
        <p className="font-medium">No expenses yet</p>
        <p className="mt-1.5 text-sm text-muted">
          Add the first one and everyone&apos;s share is worked out for you.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {error ? (
        <p role="alert" className="alert-error">
          {error}
        </p>
      ) : null}

      <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
        {expenses.map((expense) => {
          const myShare = expense.splits.find(
            (split) => split.userId === currentUserId,
          );
          const iPaid = expense.paidBy.id === currentUserId;
          const isOpen = expanded === expense.id;
          const isEditing = editing === expense.id;

          return (
            <li key={expense.id} className="px-4 py-3">
              <button
                type="button"
                className="w-full text-left"
                onClick={() => {
                  setExpanded(isOpen ? null : expense.id);
                  setEditing(null);
                }}
                aria-expanded={isOpen}
              >
                <div className="flex flex-col gap-0.5 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {expense.description}
                    </p>
                    <p className="mt-0.5 text-sm text-muted">
                      {iPaid ? "You" : expense.paidBy.name} paid{" "}
                      {formatCents(expense.amountCents, currency)} ·{" "}
                      {expense.spentAtLabel}
                    </p>
                  </div>

                  <p
                    className={`shrink-0 text-sm tabular-nums sm:text-right ${
                      iPaid
                        ? "font-semibold text-positive"
                        : myShare
                          ? "font-semibold text-negative"
                          : "text-muted"
                    }`}
                  >
                    {iPaid && myShare
                      ? `you lent ${formatCents(
                          expense.amountCents - myShare.amountCents,
                          currency,
                        )}`
                      : iPaid
                        ? `you lent ${formatCents(expense.amountCents, currency)}`
                        : myShare
                          ? `you owe ${formatCents(myShare.amountCents, currency)}`
                          : "not involved"}
                  </p>
                </div>
              </button>

              {isOpen && isEditing ? (
                <div className="mt-3 rounded-xl border border-border p-4">
                  <h3 className="mb-4 font-semibold">Edit expense</h3>
                  <ExpenseForm
                    groupId={groupId}
                    currency={currency}
                    members={members}
                    currentUserId={currentUserId}
                    initial={toFormInitial(expense)}
                    onCancel={() => setEditing(null)}
                    onSaved={() => {
                      setEditing(null);
                      setExpanded(null);
                    }}
                  />
                </div>
              ) : isOpen ? (
                <div className="mt-3 rounded-xl bg-surface-muted p-3">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
                    {MODE_LABELS[expense.splitMode] ?? expense.splitMode}
                  </p>
                  <ul className="space-y-1 text-sm">
                    {expense.splits.map((split) => (
                      <li
                        key={split.userId}
                        className="flex justify-between gap-3"
                      >
                        <span>
                          {split.userId === currentUserId ? "You" : split.name}
                          {split.weight !== null &&
                          expense.splitMode !== "exact" ? (
                            <span className="text-muted">
                              {expense.splitMode === "percent"
                                ? ` · ${split.weight}%`
                                : ` · ${split.weight} share${
                                    split.weight === 1 ? "" : "s"
                                  }`}
                            </span>
                          ) : null}
                        </span>
                        <span className="tabular-nums text-muted">
                          {formatCents(split.amountCents, currency)}
                        </span>
                      </li>
                    ))}
                  </ul>

                  {expense.notes ? (
                    <p className="mt-3 border-t border-border pt-3 text-sm text-muted">
                      {expense.notes}
                    </p>
                  ) : null}

                  <div className="mt-3 flex gap-2 border-t border-border pt-3">
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => setEditing(expense.id)}
                    >
                      Edit expense
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger"
                      disabled={deleting === expense.id}
                      onClick={() => remove(expense.id)}
                    >
                      {deleting === expense.id ? "Deleting…" : "Delete"}
                    </button>
                  </div>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
