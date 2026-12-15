"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CURRENCIES } from "@/lib/currencies";

export function GroupSettings({
  groupId,
  name: initialName,
  description: initialDescription,
  currency: initialCurrency,
  memberCount,
  expenseCount,
}: {
  groupId: string;
  name: string;
  description: string | null;
  currency: string;
  memberCount: number;
  expenseCount: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState(initialDescription ?? "");
  const [currency, setCurrency] = useState(initialCurrency);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);

  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);

  const currencyChanged = currency !== initialCurrency;
  // Checked against the saved name, not the editable field above it.
  const canDelete = confirmText.trim() === initialName;

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    setSaved(false);

    try {
      const response = await fetch(`/api/groups/${groupId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description, currency }),
      });

      const body = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(body.error ?? "Could not save the group settings");
        return;
      }

      setSaved(true);
      router.refresh();
    } catch {
      setError("Could not save the group settings. Please try again.");
    } finally {
      setPending(false);
    }
  }

  async function deleteGroup() {
    setDeleting(true);
    setError("");

    try {
      const response = await fetch(`/api/groups/${groupId}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        setError(body.error ?? "Could not delete the group");
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Could not delete the group. Please try again.");
    } finally {
      setDeleting(false);
    }
  }

  function closePanel() {
    setOpen(false);
    setName(initialName);
    setDescription(initialDescription ?? "");
    setCurrency(initialCurrency);
    setConfirmingDelete(false);
    setConfirmText("");
    setError("");
    setSaved(false);
  }

  if (!open) {
    return (
      <button
        type="button"
        className="btn btn-secondary w-full"
        onClick={() => setOpen(true)}
      >
        Edit group settings
      </button>
    );
  }

  return (
    <div className="space-y-5">
      {error ? (
        <p role="alert" className="alert-error">
          {error}
        </p>
      ) : null}

      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="label" htmlFor="settings-name">
            Group name
          </label>
          <input
            id="settings-name"
            className="input"
            required
            maxLength={80}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setSaved(false);
            }}
          />
        </div>

        <div>
          <label className="label" htmlFor="settings-description">
            Description{" "}
            <span className="font-normal text-muted">(optional)</span>
          </label>
          <input
            id="settings-description"
            className="input"
            maxLength={300}
            placeholder="What is this group for?"
            value={description}
            onChange={(event) => {
              setDescription(event.target.value);
              setSaved(false);
            }}
          />
        </div>

        <div>
          <label className="label" htmlFor="settings-currency">
            Currency
          </label>
          <select
            id="settings-currency"
            className="input"
            value={currency}
            onChange={(event) => {
              setCurrency(event.target.value);
              setSaved(false);
            }}
          >
            {CURRENCIES.map((option) => (
              <option key={option.code} value={option.code}>
                {option.code} — {option.label}
              </option>
            ))}
            {/* Keep whatever the group already uses selectable. */}
            {CURRENCIES.some(
              (option) => option.code === initialCurrency,
            ) ? null : (
              <option value={initialCurrency}>{initialCurrency}</option>
            )}
          </select>
          {currencyChanged ? (
            <p className="mt-1.5 text-sm text-warning">
              Existing amounts are relabelled, not converted. {initialCurrency}{" "}
              10.00 becomes {currency} 10.00.
            </p>
          ) : (
            <p className="hint mt-1.5">
              Every amount in this group is recorded in its currency.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" className="btn btn-primary" disabled={pending}>
            {pending ? "Saving…" : "Save settings"}
          </button>
          <button type="button" className="btn btn-ghost" onClick={closePanel}>
            Cancel
          </button>
          {saved ? (
            <span role="status" className="text-sm text-positive">
              Saved
            </span>
          ) : null}
        </div>
      </form>

      <div className="border-t border-border pt-4">
        <h3 className="text-sm font-semibold text-negative">Danger zone</h3>
        <p className="hint mt-1">
          Deleting this group removes it for all {memberCount} member
          {memberCount === 1 ? "" : "s"}, along with {expenseCount} expense
          {expenseCount === 1 ? "" : "s"}, every recorded payment, the
          outstanding balances and the activity log. This cannot be undone.
        </p>

        {!confirmingDelete ? (
          <button
            type="button"
            className="btn btn-danger mt-3"
            onClick={() => setConfirmingDelete(true)}
          >
            Delete group
          </button>
        ) : (
          <div className="mt-3 space-y-3">
            <div>
              <label className="label" htmlFor="settings-confirm-delete">
                Type{" "}
                <span className="font-mono text-negative">{initialName}</span>{" "}
                to confirm
              </label>
              <input
                id="settings-confirm-delete"
                className="input"
                autoComplete="off"
                placeholder={initialName}
                value={confirmText}
                onChange={(event) => setConfirmText(event.target.value)}
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-danger"
                disabled={!canDelete || deleting}
                onClick={deleteGroup}
              >
                {deleting ? "Deleting…" : "Delete permanently"}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setConfirmingDelete(false);
                  setConfirmText("");
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
