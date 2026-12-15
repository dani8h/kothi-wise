"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { centsToDecimalString, formatCents } from "@/lib/money";

export interface SettleMember {
  userId: string;
  name: string;
}

export interface SettleSuggestion {
  fromUserId: string;
  toUserId: string;
  amountCents: number;
}

export function SettleUpForm({
  groupId,
  currency,
  members,
  currentUserId,
  suggestions,
}: {
  groupId: string;
  currency: string;
  members: SettleMember[];
  currentUserId: string;
  suggestions: SettleSuggestion[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [fromUserId, setFromUserId] = useState(currentUserId);
  const [toUserId, setToUserId] = useState(
    members.find((member) => member.userId !== currentUserId)?.userId ?? "",
  );
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const nameOf = (userId: string) =>
    userId === currentUserId
      ? "you"
      : (members.find((member) => member.userId === userId)?.name ?? "someone");

  function prefill(suggestion: SettleSuggestion) {
    setFromUserId(suggestion.fromUserId);
    setToUserId(suggestion.toUserId);
    setAmount(centsToDecimalString(suggestion.amountCents));
    setError("");
    setOpen(true);
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");

    try {
      const response = await fetch(`/api/groups/${groupId}/settlements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fromUserId, toUserId, amount, note }),
      });

      const body = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(body.error ?? "Could not record the payment");
        return;
      }

      setAmount("");
      setNote("");
      setOpen(false);
      router.refresh();
    } catch {
      setError("Could not record the payment. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-3">
      {suggestions.length === 0 ? (
        <p className="text-sm text-muted">
          Everyone is settled up. Nothing to pay.
        </p>
      ) : (
        <ul className="space-y-2">
          {suggestions.map((suggestion) => (
            <li
              key={`${suggestion.fromUserId}-${suggestion.toUserId}`}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-muted px-3 py-2.5 text-sm"
            >
              <span>
                <span className="font-medium capitalize">
                  {nameOf(suggestion.fromUserId)}
                </span>{" "}
                <span className="text-muted">
                  {suggestion.fromUserId === currentUserId ? "owe" : "owes"}
                </span>{" "}
                <span className="font-medium">
                  {nameOf(suggestion.toUserId)}
                </span>{" "}
                <span className="font-semibold tabular-nums">
                  {formatCents(suggestion.amountCents, currency)}
                </span>
              </span>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => prefill(suggestion)}
              >
                Record payment
              </button>
            </li>
          ))}
        </ul>
      )}

      {!open ? (
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => setOpen(true)}
        >
          Record a payment
        </button>
      ) : (
        <form
          onSubmit={onSubmit}
          className="space-y-3 rounded-xl border border-border p-4"
        >
          {error ? (
            <p role="alert" className="alert-error">
              {error}
            </p>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="settle-from">
                Who paid
              </label>
              <select
                id="settle-from"
                className="input"
                value={fromUserId}
                onChange={(event) => setFromUserId(event.target.value)}
              >
                {members.map((member) => (
                  <option key={member.userId} value={member.userId}>
                    {member.userId === currentUserId ? "You" : member.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="settle-to">
                Who received it
              </label>
              <select
                id="settle-to"
                className="input"
                value={toUserId}
                onChange={(event) => setToUserId(event.target.value)}
              >
                {members.map((member) => (
                  <option key={member.userId} value={member.userId}>
                    {member.userId === currentUserId ? "You" : member.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="settle-amount">
                Amount ({currency})
              </label>
              <input
                id="settle-amount"
                className="input"
                required
                inputMode="decimal"
                placeholder="20.00"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
              />
            </div>
            <div>
              <label className="label" htmlFor="settle-note">
                Note <span className="font-normal text-muted">(optional)</span>
              </label>
              <input
                id="settle-note"
                className="input"
                maxLength={200}
                placeholder="Bank transfer"
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </div>
          </div>

          <div className="flex gap-2">
            <button type="submit" className="btn btn-primary" disabled={pending}>
              {pending ? "Saving…" : "Save payment"}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setOpen(false);
                setError("");
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
