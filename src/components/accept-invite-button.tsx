"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function AcceptInviteButton({
  token,
  label = "Join group",
  className = "btn btn-primary",
}: {
  token: string;
  label?: string;
  className?: string;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function join() {
    setPending(true);
    setError("");

    try {
      const response = await fetch(
        `/api/invites/${encodeURIComponent(token)}`,
        { method: "POST" },
      );
      const body = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(body.error ?? "Could not join that group");
        return;
      }

      router.push(`/groups/${body.groupId}`);
      router.refresh();
    } catch {
      setError("Could not join that group. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        className={className}
        onClick={join}
        disabled={pending}
      >
        {pending ? "Joining…" : label}
      </button>
      {error ? (
        <p role="alert" className="text-sm text-negative">
          {error}
        </p>
      ) : null}
    </div>
  );
}
