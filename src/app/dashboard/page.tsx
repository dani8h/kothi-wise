import Link from "next/link";
import { redirect } from "next/navigation";
import { AcceptInviteButton } from "@/components/accept-invite-button";
import { CreateGroupForm } from "@/components/create-group-form";
import { auth } from "@/lib/auth";
import { formatCents } from "@/lib/money";
import { services } from "@/server";

export default async function DashboardPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login?next=/dashboard");

  const user = session.user;
  const [groups, invites] = await Promise.all([
    services.groups.listForUser(user.id),
    services.invites.listPendingForUser({
      userId: user.id,
      email: user.email ?? "",
    }),
  ]);

  // Balances across currencies are kept apart rather than added together.
  const owedByCurrency = new Map<string, number>();
  const owesByCurrency = new Map<string, number>();
  for (const group of groups) {
    const bucket = group.netCents >= 0 ? owedByCurrency : owesByCurrency;
    bucket.set(
      group.currency,
      (bucket.get(group.currency) ?? 0) + Math.abs(group.netCents),
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10">
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Your groups</h1>
          <p className="mt-1 text-sm text-muted">
            {groups.length === 0
              ? "Create a group to start splitting expenses."
              : `${groups.length} group${groups.length === 1 ? "" : "s"}`}
          </p>
        </div>
        <CreateGroupForm />
      </div>

      <div className="mb-8 grid gap-4 sm:grid-cols-2">
        <SummaryTile
          label="You are owed"
          totals={owedByCurrency}
          tone="positive"
        />
        <SummaryTile label="You owe" totals={owesByCurrency} tone="negative" />
      </div>

      {invites.length > 0 ? (
        <section className="mb-8">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">
            Invitations
          </h2>
          <ul className="space-y-3">
            {invites.map((invite) => (
              <li
                key={invite.token}
                className="card flex flex-wrap items-center justify-between gap-3 p-4"
              >
                <div>
                  <p className="font-medium">{invite.groupName}</p>
                  <p className="text-sm text-muted">
                    {invite.invitedBy} invited you
                  </p>
                </div>
                <AcceptInviteButton token={invite.token} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {groups.length === 0 ? (
        <div className="card p-10 text-center">
          <p className="font-medium">No groups yet</p>
          <p className="mx-auto mt-2 max-w-sm text-sm text-muted">
            A group is where you and the people you share costs with keep track
            of expenses. Create one, then invite the others with a link.
          </p>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {groups.map((group) => (
            <li key={group.id}>
              <Link
                href={`/groups/${group.id}`}
                className="card block p-5 transition-colors hover:border-brand"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{group.name}</p>
                    <p className="mt-0.5 text-sm text-muted">
                      {group.memberCount} member
                      {group.memberCount === 1 ? "" : "s"}
                    </p>
                  </div>
                  <span className="chip">{group.currency}</span>
                </div>

                <p
                  className={`mt-4 text-sm font-semibold ${
                    group.netCents > 0
                      ? "text-positive"
                      : group.netCents < 0
                        ? "text-negative"
                        : "text-muted"
                  }`}
                >
                  {group.netCents === 0
                    ? "Settled up"
                    : group.netCents > 0
                      ? `You are owed ${formatCents(group.netCents, group.currency)}`
                      : `You owe ${formatCents(-group.netCents, group.currency)}`}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SummaryTile({
  label,
  totals,
  tone,
}: {
  label: string;
  totals: Map<string, number>;
  tone: "positive" | "negative";
}) {
  const entries = [...totals.entries()].filter(([, amount]) => amount > 0);

  return (
    <div className="card p-5">
      <p className="text-sm text-muted">{label}</p>
      {entries.length === 0 ? (
        <p className="mt-1 text-2xl font-bold tracking-tight text-muted">—</p>
      ) : (
        <div className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1">
          {entries.map(([currency, amount]) => (
            <p
              key={currency}
              className={`text-2xl font-bold tracking-tight ${
                tone === "positive" ? "text-positive" : "text-negative"
              }`}
            >
              {formatCents(amount, currency)}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
