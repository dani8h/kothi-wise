"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatCents } from "@/lib/money";
import { Avatar } from "./avatar";

export interface MemberListItem {
  userId: string;
  name: string;
  email: string;
  image: string | null;
  role: "owner" | "member";
  netCents: number;
}

export function MemberList({
  groupId,
  currency,
  members,
  currentUserId,
  viewerIsOwner,
}: {
  groupId: string;
  currency: string;
  members: MemberListItem[];
  currentUserId: string;
  viewerIsOwner: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function removeMember(userId: string, isSelf: boolean) {
    const question = isSelf
      ? "Leave this group?"
      : "Remove this person from the group?";
    if (!window.confirm(question)) return;

    setBusy(userId);
    setError("");

    try {
      const response = await fetch(
        `/api/groups/${groupId}/members/${userId}`,
        { method: "DELETE" },
      );
      const body = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(body.error ?? "Could not update the group");
        return;
      }

      if (isSelf) {
        router.push("/dashboard");
      }
      router.refresh();
    } catch {
      setError("Could not update the group. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-3">
      {error ? (
        <p role="alert" className="alert-error">
          {error}
        </p>
      ) : null}

      <ul className="space-y-2">
        {members.map((member) => {
          const isSelf = member.userId === currentUserId;

          return (
            <li key={member.userId} className="flex items-center gap-3">
              <Avatar name={member.name} image={member.image} size={32} />

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {isSelf ? "You" : member.name}
                  {member.role === "owner" ? (
                    <span className="chip ml-2">owner</span>
                  ) : null}
                </p>
                <p
                  className={`text-xs tabular-nums ${
                    member.netCents > 0
                      ? "text-positive"
                      : member.netCents < 0
                        ? "text-negative"
                        : "text-muted"
                  }`}
                >
                  {member.netCents === 0
                    ? "settled up"
                    : member.netCents > 0
                      ? `gets back ${formatCents(member.netCents, currency)}`
                      : `owes ${formatCents(-member.netCents, currency)}`}
                </p>
              </div>

              {isSelf || viewerIsOwner ? (
                <button
                  type="button"
                  className="btn btn-ghost px-2 py-1 text-xs"
                  disabled={busy === member.userId}
                  onClick={() => removeMember(member.userId, isSelf)}
                >
                  {busy === member.userId
                    ? "…"
                    : isSelf
                      ? "Leave"
                      : "Remove"}
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
