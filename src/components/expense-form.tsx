"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { formatCents, parseAmountToCents } from "@/lib/money";
import { resolveSplits, type SplitMode } from "@/lib/splits";

export interface ExpenseFormMember {
  userId: string;
  name: string;
}

/** Values that prefill the form when editing an existing expense. */
export interface ExpenseFormInitial {
  id: string;
  description: string;
  /** Decimal string, e.g. "48.00". */
  amount: string;
  paidById: string;
  splitMode: SplitMode;
  notes: string;
  /** yyyy-mm-dd, for the date input. */
  spentAtDate: string;
  participants: { userId: string; value: string }[];
}

const MODES: { value: SplitMode; label: string; hint: string }[] = [
  {
    value: "equal",
    label: "Equally",
    hint: "Split evenly between everyone picked",
  },
  { value: "exact", label: "Exact amounts", hint: "Type what each person owes" },
  {
    value: "shares",
    label: "Shares",
    hint: "e.g. 2 shares for a couple, 1 each for others",
  },
  { value: "percent", label: "Percentages", hint: "Must add up to 100%" },
];

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

export function ExpenseForm({
  groupId,
  currency,
  members,
  currentUserId,
  initial,
  onCancel,
  onSaved,
}: {
  groupId: string;
  currency: string;
  members: ExpenseFormMember[];
  currentUserId: string;
  /** Omit to add a new expense; pass values to edit an existing one. */
  initial?: ExpenseFormInitial;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const router = useRouter();
  const editing = initial !== undefined;

  const [description, setDescription] = useState(initial?.description ?? "");
  const [amount, setAmount] = useState(initial?.amount ?? "");
  const [paidById, setPaidById] = useState(initial?.paidById ?? currentUserId);
  const [splitMode, setSplitMode] = useState<SplitMode>(
    initial?.splitMode ?? "equal",
  );
  const [selected, setSelected] = useState<string[]>(
    initial
      ? initial.participants.map((participant) => participant.userId)
      : members.map((member) => member.userId),
  );
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      (initial?.participants ?? []).map((participant) => [
        participant.userId,
        participant.value,
      ]),
    ),
  );
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [spentAt, setSpentAt] = useState(initial?.spentAtDate ?? todayUtc());
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const participants = members.filter((member) =>
    selected.includes(member.userId),
  );

  // Live preview using the same maths the server runs.
  const preview = useMemo(() => {
    if (!amount.trim() || participants.length === 0) return null;
    try {
      const totalCents = parseAmountToCents(amount);
      if (totalCents <= 0) return null;

      const resolved = resolveSplits({
        totalCents,
        mode: splitMode,
        participants: participants.map((member) => ({
          userId: member.userId,
          value:
            splitMode === "equal"
              ? undefined
              : splitMode === "exact"
                ? parseAmountToCents(values[member.userId] ?? "0")
                : Number(values[member.userId] ?? 0),
        })),
      });

      return { shares: resolved, problem: null as string | null };
    } catch (cause) {
      return {
        shares: [],
        problem: cause instanceof Error ? cause.message : "Check the split",
      };
    }
  }, [amount, participants, splitMode, values]);

  function toggle(userId: string) {
    setSelected((current) =>
      current.includes(userId)
        ? current.filter((id) => id !== userId)
        : [...current, userId],
    );
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");

    const url = editing
      ? `/api/groups/${groupId}/expenses/${initial.id}`
      : `/api/groups/${groupId}/expenses`;

    try {
      const response = await fetch(url, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description,
          amount,
          paidById,
          splitMode,
          notes,
          // Noon UTC, so the date shown never drifts by a day.
          spentAt: `${spentAt}T12:00:00.000Z`,
          participants: participants.map((member) => ({
            userId: member.userId,
            ...(splitMode === "equal"
              ? {}
              : { value: values[member.userId] ?? "" }),
          })),
        }),
      });

      const body = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(
          body.error ??
            (editing
              ? "Could not save your changes"
              : "Could not save the expense"),
        );
        return;
      }

      onSaved();
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  }

  const activeMode = MODES.find((mode) => mode.value === splitMode);
  const fieldId = (name: string) =>
    editing ? `${name}-${initial.id}` : `new-${name}`;

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {error ? (
        <p role="alert" className="alert-error">
          {error}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <div>
          <label className="label" htmlFor={fieldId("description")}>
            What was it for?
          </label>
          <input
            id={fieldId("description")}
            className="input"
            required
            maxLength={140}
            placeholder="Groceries"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>
        <div>
          <label className="label" htmlFor={fieldId("amount")}>
            Amount ({currency})
          </label>
          <input
            id={fieldId("amount")}
            className="input"
            required
            inputMode="decimal"
            placeholder="48.00"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor={fieldId("paid-by")}>
            Paid by
          </label>
          <select
            id={fieldId("paid-by")}
            className="input"
            value={paidById}
            onChange={(event) => setPaidById(event.target.value)}
          >
            {members.map((member) => (
              <option key={member.userId} value={member.userId}>
                {member.userId === currentUserId ? "You" : member.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor={fieldId("date")}>
            Date
          </label>
          <input
            id={fieldId("date")}
            type="date"
            className="input"
            value={spentAt}
            onChange={(event) => setSpentAt(event.target.value)}
          />
        </div>
      </div>

      <fieldset>
        <legend className="label">How to split</legend>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          {MODES.map((mode) => (
            <button
              key={mode.value}
              type="button"
              onClick={() => setSplitMode(mode.value)}
              className={`btn ${
                splitMode === mode.value ? "btn-primary" : "btn-secondary"
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>
        {activeMode ? <p className="hint mt-2">{activeMode.hint}</p> : null}
      </fieldset>

      <div>
        <p className="label">Split between</p>
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border">
          {members.map((member) => {
            const checked = selected.includes(member.userId);
            const share = preview?.shares.find(
              (candidate) => candidate.userId === member.userId,
            );

            return (
              <li
                key={member.userId}
                className="flex items-center gap-2 bg-surface px-3 py-2.5 sm:gap-3"
              >
                <input
                  type="checkbox"
                  id={fieldId(`split-${member.userId}`)}
                  className="size-4 shrink-0 accent-brand"
                  checked={checked}
                  onChange={() => toggle(member.userId)}
                />
                <label
                  htmlFor={fieldId(`split-${member.userId}`)}
                  className="min-w-0 flex-1 truncate text-sm"
                >
                  {member.userId === currentUserId ? "You" : member.name}
                </label>

                {checked && splitMode !== "equal" ? (
                  <input
                    aria-label={`${splitMode} value for ${member.name}`}
                    className="input w-20 shrink-0 text-right sm:w-24"
                    inputMode="decimal"
                    placeholder={splitMode === "percent" ? "%" : "0"}
                    value={values[member.userId] ?? ""}
                    onChange={(event) =>
                      setValues((current) => ({
                        ...current,
                        [member.userId]: event.target.value,
                      }))
                    }
                  />
                ) : null}

                <span className="w-20 shrink-0 text-right text-sm tabular-nums text-muted sm:w-24">
                  {checked && share
                    ? formatCents(share.amountCents, currency)
                    : checked
                      ? "—"
                      : ""}
                </span>
              </li>
            );
          })}
        </ul>

        {preview?.problem ? (
          <p className="mt-2 text-sm text-warning">{preview.problem}</p>
        ) : null}
      </div>

      <div>
        <label className="label" htmlFor={fieldId("notes")}>
          Notes <span className="font-normal text-muted">(optional)</span>
        </label>
        <input
          id={fieldId("notes")}
          className="input"
          maxLength={500}
          placeholder="Anything worth remembering"
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
        />
      </div>

      <div className="flex gap-2">
        <button
          type="submit"
          className="btn btn-primary"
          disabled={pending || participants.length === 0}
        >
          {pending
            ? "Saving…"
            : editing
              ? "Save changes"
              : "Save expense"}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/** The "Add expense" button plus the form it reveals. */
export function AddExpenseForm({
  groupId,
  currency,
  members,
  currentUserId,
}: {
  groupId: string;
  currency: string;
  members: ExpenseFormMember[];
  currentUserId: string;
}) {
  const [open, setOpen] = useState(false);
  // Remounts the form on each open so it starts empty.
  const [formKey, setFormKey] = useState(0);

  if (!open) {
    return (
      <button
        type="button"
        className="btn btn-primary"
        onClick={() => setOpen(true)}
      >
        Add expense
      </button>
    );
  }

  return (
    <div className="card p-5">
      <h2 className="mb-4 font-semibold">Add an expense</h2>
      <ExpenseForm
        key={formKey}
        groupId={groupId}
        currency={currency}
        members={members}
        currentUserId={currentUserId}
        onCancel={() => {
          setOpen(false);
          setFormKey((value) => value + 1);
        }}
        onSaved={() => {
          setOpen(false);
          setFormKey((value) => value + 1);
        }}
      />
    </div>
  );
}
