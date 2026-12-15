/**
 * Domain model.
 *
 * Plain TypeScript, with no knowledge of Drizzle, SQLite or Postgres.
 * Repositories translate between these types and whatever the storage engine
 * uses, so services and the UI never see a database row.
 */

import type { SplitMode } from "@/lib/splits";

export type { SplitMode };

export type Role = "owner" | "member";

export type ActivityAction =
  | "expense.created"
  | "expense.updated"
  | "expense.deleted"
  | "settlement.created"
  | "settlement.deleted";

export type ActivityEntityType = "expense" | "settlement";

export interface User {
  id: string;
  name: string | null;
  email: string;
  image: string | null;
  /** Null for accounts that only sign in through an OAuth provider. */
  passwordHash: string | null;
  createdAt: Date;
}

/** The parts of a user that are safe to show other people. */
export type PublicUser = Pick<User, "id" | "name" | "email" | "image">;

export interface Group {
  id: string;
  name: string;
  description: string | null;
  /** ISO 4217 code. Every amount in the group is in this currency. */
  currency: string;
  createdById: string;
  createdAt: Date;
}

export interface Membership {
  groupId: string;
  userId: string;
  role: Role;
  joinedAt: Date;
}

export interface MemberWithUser extends Membership {
  user: PublicUser;
}

export interface Invite {
  id: string;
  groupId: string;
  token: string;
  /** When set, only this address may accept the invite. */
  email: string | null;
  invitedById: string;
  expiresAt: Date;
  revokedAt: Date | null;
  acceptedCount: number;
  createdAt: Date;
}

export interface ExpenseSplit {
  userId: string;
  /** This member's share, in minor units. */
  amountCents: number;
  /** The share count or percentage that produced the amount, if any. */
  weight: number | null;
}

/** An expense and its splits form one aggregate: they are saved together. */
export interface Expense {
  id: string;
  groupId: string;
  description: string;
  /** Total in minor units. Always greater than zero. */
  amountCents: number;
  paidById: string;
  splitMode: SplitMode;
  notes: string | null;
  spentAt: Date;
  createdById: string;
  createdAt: Date;
  splits: ExpenseSplit[];
}

export interface Settlement {
  id: string;
  groupId: string;
  /** The member paying back what they owed. */
  fromUserId: string;
  /** The member who was owed. */
  toUserId: string;
  amountCents: number;
  note: string | null;
  settledAt: Date;
  createdById: string;
  createdAt: Date;
}

export interface ActivityEntry {
  id: string;
  groupId: string;
  /** Null once the acting user has deleted their account. */
  actorId: string | null;
  action: ActivityAction;
  entityType: ActivityEntityType;
  entityId: string;
  summary: string;
  amountCents: number | null;
  /** Snapshot of the entity at the time of the action. */
  metadata: unknown;
  createdAt: Date;
}

/* -------------------------------------------------------------------------- */
/*  Inputs for creating things                                                */
/* -------------------------------------------------------------------------- */

export interface NewUser {
  name: string;
  email: string;
  passwordHash: string;
}

export interface NewGroup {
  id: string;
  name: string;
  description: string | null;
  currency: string;
  createdById: string;
}

export type GroupChanges = Partial<
  Pick<Group, "name" | "description" | "currency">
>;

export interface NewMembership {
  groupId: string;
  userId: string;
  role: Role;
}

export interface NewInvite {
  groupId: string;
  token: string;
  email: string | null;
  invitedById: string;
  expiresAt: Date;
}

export type NewExpense = Omit<Expense, "createdAt">;

export type ExpenseChanges = Pick<
  Expense,
  | "description"
  | "amountCents"
  | "paidById"
  | "splitMode"
  | "notes"
  | "spentAt"
  | "splits"
>;

export interface NewSettlement {
  id: string;
  groupId: string;
  fromUserId: string;
  toUserId: string;
  amountCents: number;
  note: string | null;
  createdById: string;
  /** When the money changed hands. Defaults to now. */
  settledAt?: Date;
}

export interface NewActivityEntry {
  groupId: string;
  actorId: string;
  action: ActivityAction;
  entityId: string;
  summary: string;
  amountCents: number | null;
  metadata: unknown;
  /** Only for importing history. Defaults to now. */
  createdAt?: Date;
}
