"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export interface ExistingInvite {
  id: string;
  token: string;
  email: string | null;
  /** Pre-formatted on the server so the markup hydrates identically. */
  expiresAtLabel: string;
  acceptedCount: number;
}

export function InvitePanel({
  groupId,
  invites,
}: {
  groupId: string;
  invites: ExistingInvite[];
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [expiresInDays, setExpiresInDays] = useState("14");
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function createInvite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    setLink("");
    setCopied(false);

    try {
      const response = await fetch(`/api/groups/${groupId}/invites`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(email.trim() ? { email: email.trim() } : {}),
          expiresInDays: Number(expiresInDays),
        }),
      });

      const body = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(body.error ?? "Could not create an invite");
        return;
      }

      setLink(body.invite.url);
      setEmail("");
      router.refresh();
    } catch {
      setError("Could not create an invite. Please try again.");
    } finally {
      setPending(false);
    }
  }

  async function revoke(inviteId: string) {
    await fetch(`/api/groups/${groupId}/invites/${inviteId}`, {
      method: "DELETE",
    });
    router.refresh();
  }

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Copying failed — select the link and copy it manually.");
    }
  }

  return (
    <div className="space-y-4">
      {error ? (
        <p role="alert" className="alert-error">
          {error}
        </p>
      ) : null}

      <form onSubmit={createInvite} className="space-y-3">
        <div>
          <label className="label" htmlFor="invite-email">
            Invite by email{" "}
            <span className="font-normal text-muted">(optional)</span>
          </label>
          <input
            id="invite-email"
            type="email"
            className="input"
            placeholder="friend@example.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <p className="hint mt-1.5">
            With an email, only that person can use the link and it shows up on
            their dashboard. Leave it blank for a link anyone can use.
          </p>
        </div>

        <div className="flex items-end gap-3">
          <div className="w-32">
            <label className="label" htmlFor="invite-expiry">
              Expires in
            </label>
            <select
              id="invite-expiry"
              className="input"
              value={expiresInDays}
              onChange={(event) => setExpiresInDays(event.target.value)}
            >
              <option value="1">1 day</option>
              <option value="7">7 days</option>
              <option value="14">14 days</option>
              <option value="30">30 days</option>
            </select>
          </div>
          <button type="submit" className="btn btn-primary" disabled={pending}>
            {pending ? "Creating…" : "Create invite link"}
          </button>
        </div>
      </form>

      {link ? (
        <div className="rounded-xl bg-surface-muted p-3">
          <p className="mb-2 text-sm font-medium">Share this link</p>
          <div className="flex gap-2">
            <input
              readOnly
              className="input font-mono text-xs"
              value={link}
              onFocus={(event) => event.currentTarget.select()}
            />
            <button
              type="button"
              className="btn btn-secondary shrink-0"
              onClick={() => copy(link)}
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
      ) : null}

      {invites.length > 0 ? (
        <div>
          <p className="mb-2 text-sm font-semibold">Active invites</p>
          <ul className="space-y-2">
            {invites.map((invite) => (
              <li
                key={invite.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border px-3 py-2 text-sm"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">
                    {invite.email ?? "Anyone with the link"}
                  </p>
                  <p className="text-xs text-muted">
                    {`Expires ${invite.expiresAtLabel}`}
                    {invite.acceptedCount > 0
                      ? ` · used ${invite.acceptedCount}×`
                      : ""}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() =>
                      copy(
                        `${window.location.origin}/invite/${invite.token}`,
                      )
                    }
                  >
                    Copy
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={() => revoke(invite.id)}
                  >
                    Revoke
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
