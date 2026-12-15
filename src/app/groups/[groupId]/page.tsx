import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ExpenseList } from "@/components/expense-list";
import { AddExpenseForm } from "@/components/expense-form";
import { GroupSettings } from "@/components/group-settings";
import { InvitePanel } from "@/components/invite-panel";
import { MemberList } from "@/components/member-list";
import { SettleUpForm } from "@/components/settle-up-form";
import { auth } from "@/lib/auth";
import { formatDate, formatDateTime, formatShortDate } from "@/lib/format";
import { formatCents } from "@/lib/money";
import { isDomainError, services } from "@/server";

export default async function GroupPage({
  params,
}: PageProps<"/groups/[groupId]">) {
  const { groupId } = await params;
  const session = await auth();
  if (!session?.user?.id) {
    redirect(`/login?next=/groups/${groupId}`);
  }

  const userId = session.user.id;

  // Not a member? The service says not-found, exactly as if the group did
  // not exist, and the page shows a 404.
  const overview = await services.groups
    .getOverview({ groupId, viewerId: userId })
    .catch((error: unknown) => {
      if (isDomainError(error, "not_found")) notFound();
      throw error;
    });

  const [invites, activity] = await Promise.all([
    services.invites.listForGroup({ groupId, viewerId: userId }),
    services.activity.listForGroup({ groupId, viewerId: userId, limit: 25 }),
  ]);

  const me = overview.members.find((member) => member.userId === userId);
  const viewerIsOwner = me?.role === "owner";
  const currency = overview.currency;

  const memberOptions = overview.members.map((member) => ({
    userId: member.userId,
    name: member.name,
  }));

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8">
      <Link href="/dashboard" className="hint hover:text-foreground">
        ← All groups
      </Link>

      <header className="mt-3 mb-7 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">{overview.name}</h1>
          <p className="mt-1 text-sm text-muted">
            {overview.members.length} member
            {overview.members.length === 1 ? "" : "s"} ·{" "}
            {formatCents(overview.totalSpentCents, currency)} spent in total
            {overview.description ? ` · ${overview.description}` : ""}
          </p>
        </div>
        <span className="chip mt-1.5 shrink-0">{currency}</span>
      </header>

      <div className="mb-7 card p-5">
        <p className="text-sm text-muted">Your balance in this group</p>
        <p
          className={`mt-1 text-3xl font-bold tracking-tight tabular-nums ${
            (me?.netCents ?? 0) > 0
              ? "text-positive"
              : (me?.netCents ?? 0) < 0
                ? "text-negative"
                : ""
          }`}
        >
          {me?.netCents === 0
            ? "Settled up"
            : (me?.netCents ?? 0) > 0
              ? `+${formatCents(me?.netCents ?? 0, currency)}`
              : formatCents(me?.netCents ?? 0, currency)}
        </p>
        <p className="mt-1 text-sm text-muted">
          {me?.netCents === 0
            ? "You do not owe anything and nothing is owed to you."
            : (me?.netCents ?? 0) > 0
              ? "This is what the group owes you."
              : "This is what you owe the group."}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold">Expenses</h2>
          </div>

          <AddExpenseForm
            groupId={groupId}
            currency={currency}
            members={memberOptions}
            currentUserId={userId}
          />

          <ExpenseList
            groupId={groupId}
            currency={currency}
            currentUserId={userId}
            members={memberOptions}
            expenses={overview.expenses.map((expense) => ({
              ...expense,
              spentAtLabel: formatDate(expense.spentAt),
              spentAtDate: expense.spentAt.toISOString().slice(0, 10),
            }))}
          />
        </section>

        <aside className="space-y-6">
          <div className="card p-5">
            <h2 className="mb-3 font-semibold">Settle up</h2>
            <SettleUpForm
              groupId={groupId}
              currency={currency}
              members={memberOptions}
              currentUserId={userId}
              suggestions={overview.transfers}
            />
          </div>

          <div className="card p-5">
            <h2 className="mb-3 font-semibold">Members</h2>
            <MemberList
              groupId={groupId}
              currency={currency}
              currentUserId={userId}
              viewerIsOwner={viewerIsOwner}
              members={overview.members.map((member) => ({
                userId: member.userId,
                name: member.name,
                email: member.email,
                image: member.image,
                role: member.role,
                netCents: member.netCents,
              }))}
            />
          </div>

          <div className="card p-5">
            <h2 className="mb-3 font-semibold">Invite people</h2>
            <InvitePanel
              groupId={groupId}
              invites={invites.map((invite) => ({
                id: invite.id,
                token: invite.token,
                email: invite.email,
                expiresAtLabel: formatShortDate(invite.expiresAt),
                acceptedCount: invite.acceptedCount,
              }))}
            />
          </div>

          {viewerIsOwner ? (
            <div className="card p-5">
              <h2 className="mb-3 font-semibold">Group settings</h2>
              <GroupSettings
                groupId={groupId}
                name={overview.name}
                description={overview.description}
                currency={currency}
                memberCount={overview.members.length}
                expenseCount={overview.expenses.length}
              />
            </div>
          ) : null}

          {overview.settlements.length > 0 ? (
            <div className="card p-5">
              <h2 className="mb-3 font-semibold">Payments</h2>
              <ul className="space-y-2 text-sm">
                {overview.settlements.map((settlement) => (
                  <li key={settlement.id} className="flex justify-between gap-3">
                    <span className="min-w-0">
                      <span className="font-medium">
                        {settlement.from.id === userId
                          ? "You"
                          : settlement.from.name}
                      </span>{" "}
                      <span className="text-muted">paid</span>{" "}
                      <span className="font-medium">
                        {settlement.to.id === userId ? "you" : settlement.to.name}
                      </span>
                    </span>
                    <span className="shrink-0 tabular-nums text-muted">
                      {formatCents(settlement.amountCents, currency)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="card p-5">
            <h2 className="mb-3 font-semibold">Activity</h2>
            {activity.length === 0 ? (
              <p className="text-sm text-muted">Nothing has happened yet.</p>
            ) : (
              <ol className="space-y-3">
                {activity.map((item) => (
                  <li key={item.id} className="text-sm">
                    <p>
                      <span className="font-medium">
                        {item.actorName === (me?.name ?? "")
                          ? "You"
                          : item.actorName}
                      </span>{" "}
                      <span className="text-muted">{item.summary}</span>
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {formatDateTime(item.createdAt)}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
