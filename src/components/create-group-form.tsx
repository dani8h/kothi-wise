"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CURRENCIES, DEFAULT_CURRENCY } from "@/lib/currencies";

export function CreateGroupForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [currency, setCurrency] = useState<string>(DEFAULT_CURRENCY);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  function reset() {
    setName("");
    setDescription("");
    setCurrency(DEFAULT_CURRENCY);
    setError("");
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");

    try {
      const response = await fetch("/api/groups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description, currency }),
      });

      const body = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(body.error ?? "Could not create the group");
        return;
      }

      reset();
      setOpen(false);
      router.push(`/groups/${body.id}`);
    } catch {
      setError("Could not create the group. Please try again.");
    } finally {
      setPending(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        className="btn btn-primary"
        onClick={() => setOpen(true)}
      >
        New group
      </button>
    );
  }

  return (
    <div className="card w-full p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-semibold">New group</h2>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            setOpen(false);
            reset();
          }}
        >
          Cancel
        </button>
      </div>

      {error ? (
        <p role="alert" className="alert-error mb-4">
          {error}
        </p>
      ) : null}

      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="label" htmlFor="group-name">
            Name
          </label>
          <input
            id="group-name"
            className="input"
            required
            maxLength={80}
            placeholder="Lisbon trip"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
          <div>
            <label className="label" htmlFor="group-description">
              Description <span className="font-normal text-muted">(optional)</span>
            </label>
            <input
              id="group-description"
              className="input"
              maxLength={300}
              placeholder="Flights, food and the apartment"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>

          <div>
            <label className="label" htmlFor="group-currency">
              Currency
            </label>
            <select
              id="group-currency"
              className="input"
              value={currency}
              onChange={(event) => setCurrency(event.target.value)}
            >
              {CURRENCIES.map((option) => (
                <option key={option.code} value={option.code}>
                  {option.code} — {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? "Creating…" : "Create group"}
        </button>
      </form>
    </div>
  );
}
