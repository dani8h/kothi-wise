import { computeNetBalances, simplifyDebts, type Transfer } from "@/lib/balances";
import { conflict, forbidden, notFound } from "../domain/errors";
import type { Group, GroupChanges, Role, SplitMode } from "../domain/types";
import type { DataStore, Repositories } from "../repositories/types";
import {
  GROUP_NOT_FOUND,
  displayName,
  groupOrThrow,
  requireMembership,
  requireOwner,
} from "./shared";

export interface MemberSummary {
  userId: string;
  name: string;
  email: string;
  image: string | null;
  role: Role;
  joinedAt: Date;
  /** Positive: owed money. Negative: owes money. */
  netCents: number;
}

export interface ExpenseSummary {
  id: string;
  description: string;
  amountCents: number;
  splitMode: SplitMode;
  notes: string | null;
  spentAt: Date;
  paidBy: { id: string; name: string };
  splits: {
    userId: string;
    name: string;
    amountCents: number;
    /** The share count or percentage that produced the amount. */
    weight: number | null;
  }[];
}

export interface SettlementSummary {
  id: string;
  amountCents: number;
  note: string | null;
  settledAt: Date;
  from: { id: string; name: string };
  to: { id: string; name: string };
}

export interface GroupOverview {
  id: string;
  name: string;
  description: string | null;
  currency: string;
  createdAt: Date;
  members: MemberSummary[];
  expenses: ExpenseSummary[];
  settlements: SettlementSummary[];
  /** Minimal set of payments that would clear the group. */
  transfers: Transfer[];
  totalSpentCents: number;
}

export interface GroupListItem {
  id: string;
  name: string;
  description: string | null;
  currency: string;
  memberCount: number;
  /** The signed-in user's net position in this group. */
  netCents: number;
}

/**
 * Everything the group page shows. Takes repositories rather than the store,
 * so it can run inside a transaction when a decision depends on it.
 */
async function buildOverview(
  repos: Repositories,
  group: Group,
): Promise<GroupOverview> {
  const members = await repos.memberships.listForGroup(group.id);
  const expenseList = await repos.expenses.listForGroup(group.id);
  const settlementList = await repos.settlements.listForGroup(group.id);

  const nameById = new Map(
    members.map((member) => [member.userId, displayName(member.user)]),
  );

  // History can mention people who have since left the group.
  const formerIds = new Set<string>();
  for (const expense of expenseList) {
    if (!nameById.has(expense.paidById)) formerIds.add(expense.paidById);
  }
  for (const settlement of settlementList) {
    for (const id of [settlement.fromUserId, settlement.toUserId]) {
      if (!nameById.has(id)) formerIds.add(id);
    }
  }
  const formerNames = new Map(
    (await repos.users.findManyByIds([...formerIds])).map((user) => [
      user.id,
      displayName(user),
    ]),
  );
  const nameOf = (id: string) =>
    nameById.get(id) ?? formerNames.get(id) ?? "Former member";

  const net = computeNetBalances({
    memberIds: members.map((member) => member.userId),
    expenses: expenseList,
    settlements: settlementList,
  });

  return {
    id: group.id,
    name: group.name,
    description: group.description,
    currency: group.currency,
    createdAt: group.createdAt,
    members: members
      .map((member) => ({
        userId: member.userId,
        name: displayName(member.user),
        email: member.user.email,
        image: member.user.image,
        role: member.role,
        joinedAt: member.joinedAt,
        netCents: net[member.userId] ?? 0,
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    expenses: expenseList.map((expense) => ({
      id: expense.id,
      description: expense.description,
      amountCents: expense.amountCents,
      splitMode: expense.splitMode,
      notes: expense.notes,
      spentAt: expense.spentAt,
      paidBy: { id: expense.paidById, name: nameOf(expense.paidById) },
      splits: expense.splits.map((split) => ({
        userId: split.userId,
        name: nameById.get(split.userId) ?? "Former member",
        amountCents: split.amountCents,
        weight: split.weight,
      })),
    })),
    settlements: settlementList.map((settlement) => ({
      id: settlement.id,
      amountCents: settlement.amountCents,
      note: settlement.note,
      settledAt: settlement.settledAt,
      from: { id: settlement.fromUserId, name: nameOf(settlement.fromUserId) },
      to: { id: settlement.toUserId, name: nameOf(settlement.toUserId) },
    })),
    transfers: simplifyDebts(net),
    totalSpentCents: expenseList.reduce(
      (sum, expense) => sum + expense.amountCents,
      0,
    ),
  };
}

export function createGroupService(store: DataStore) {
  return {
    /** Create a group with its creator as the owner, atomically. */
    async create({
      ownerId,
      name,
      description,
      currency,
    }: {
      ownerId: string;
      name: string;
      description?: string;
      currency: string;
    }): Promise<{ id: string }> {
      const id = crypto.randomUUID();

      await store.transaction(async (tx) => {
        await tx.groups.create({
          id,
          name,
          description: description || null,
          currency,
          createdById: ownerId,
        });
        await tx.memberships.add({ groupId: id, userId: ownerId, role: "owner" });
      });

      return { id };
    },

    /** Owner only. */
    async update({
      groupId,
      actorId,
      changes,
    }: {
      groupId: string;
      actorId: string;
      changes: GroupChanges;
    }): Promise<void> {
      await requireOwner(store, groupId, actorId);
      await store.groups.update(groupId, {
        ...changes,
        ...(changes.description !== undefined
          ? { description: changes.description || null }
          : {}),
      });
    },

    /** Owner only. Takes every expense, payment and log entry with it. */
    async delete({
      groupId,
      actorId,
    }: {
      groupId: string;
      actorId: string;
    }): Promise<void> {
      await requireOwner(store, groupId, actorId);
      await store.groups.delete(groupId);
    },

    /** Members only; anyone else gets not-found. */
    async getOverview({
      groupId,
      viewerId,
    }: {
      groupId: string;
      viewerId: string;
    }): Promise<GroupOverview> {
      await requireMembership(store, groupId, viewerId);
      return buildOverview(store, await groupOrThrow(store, groupId));
    },

    /** The groups a user belongs to, with their balance in each. */
    async listForUser(userId: string): Promise<GroupListItem[]> {
      const memberships = await store.memberships.listForUser(userId);
      if (memberships.length === 0) return [];

      const groupIds = memberships.map((membership) => membership.groupId);
      const groupList = await store.groups.findManyByIds(groupIds);
      const allMembers = await store.memberships.listForGroups(groupIds);
      const expenseList = await store.expenses.listForGroups(groupIds);
      const settlementList = await store.settlements.listForGroups(groupIds);

      return groupList
        .map((group) => {
          const memberIds = allMembers
            .filter((member) => member.groupId === group.id)
            .map((member) => member.userId);

          const net = computeNetBalances({
            memberIds,
            expenses: expenseList.filter((expense) => expense.groupId === group.id),
            settlements: settlementList.filter(
              (settlement) => settlement.groupId === group.id,
            ),
          });

          return {
            id: group.id,
            name: group.name,
            description: group.description,
            currency: group.currency,
            memberCount: memberIds.length,
            netCents: net[userId] ?? 0,
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name));
    },

    /**
     * Leave a group, or as its owner remove someone else.
     *
     * The balance check and the removal run in one transaction, so an expense
     * added a moment earlier cannot slip between the check and the delete.
     */
    async removeMember({
      groupId,
      actorId,
      targetId,
    }: {
      groupId: string;
      actorId: string;
      targetId: string;
    }): Promise<{ groupDeleted: boolean; promotedOwnerId: string | null }> {
      return store.transaction(async (tx) => {
        const actor = await requireMembership(tx, groupId, actorId);
        const isSelf = targetId === actorId;

        if (!isSelf && actor.role !== "owner") {
          throw forbidden("Only the group owner can remove other people");
        }

        const target = await tx.memberships.find(groupId, targetId);
        if (!target) throw notFound("That person is not in this group");

        const group = await tx.groups.findById(groupId);
        if (!group) throw notFound(GROUP_NOT_FOUND);

        const overview = await buildOverview(tx, group);
        const balance =
          overview.members.find((member) => member.userId === targetId)?.netCents ?? 0;

        if (balance !== 0) {
          throw conflict(
            isSelf
              ? "Settle your balance before leaving this group"
              : "That person needs to settle up before they can be removed",
          );
        }

        const others = overview.members.filter((member) => member.userId !== targetId);

        // Never leave a group without an owner.
        const nextOwner =
          target.role === "owner" && !others.some((member) => member.role === "owner")
            ? [...others].sort(
                (a, b) => a.joinedAt.getTime() - b.joinedAt.getTime(),
              )[0]
            : undefined;

        await tx.memberships.remove(groupId, targetId);
        if (nextOwner) {
          await tx.memberships.setRole(groupId, nextOwner.userId, "owner");
        }

        // An empty group is of no use to anyone.
        if (others.length === 0) {
          await tx.groups.delete(groupId);
          return { groupDeleted: true, promotedOwnerId: null };
        }

        return { groupDeleted: false, promotedOwnerId: nextOwner?.userId ?? null };
      });
    },
  };
}
