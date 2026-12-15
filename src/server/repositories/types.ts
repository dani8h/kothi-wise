/**
 * Repository contracts.
 *
 * Services depend only on these interfaces. Each storage engine provides one
 * implementation (today: `./sqlite`), and the composition root in
 * `src/server/index.ts` picks which one the app runs on. Moving to Postgres
 * means writing `./postgres` against these same interfaces; no service, route
 * or page changes.
 *
 * Every method is async even though SQLite answers synchronously, because
 * every network database is async and the contract has to fit both.
 */

import type {
  ActivityEntry,
  Expense,
  ExpenseChanges,
  Group,
  GroupChanges,
  Invite,
  MemberWithUser,
  Membership,
  NewActivityEntry,
  NewExpense,
  NewGroup,
  NewInvite,
  NewMembership,
  NewSettlement,
  NewUser,
  PublicUser,
  Role,
  Settlement,
  User,
} from "../domain/types";

export interface UserRepository {
  findById(id: string): Promise<User | null>;
  findByEmail(email: string): Promise<User | null>;
  findManyByIds(ids: string[]): Promise<PublicUser[]>;
  create(input: NewUser): Promise<User>;
}

export interface GroupRepository {
  findById(id: string): Promise<Group | null>;
  findManyByIds(ids: string[]): Promise<Group[]>;
  create(input: NewGroup): Promise<Group>;
  update(id: string, changes: GroupChanges): Promise<void>;
  /** Removes the group and, by cascade, everything that belongs to it. */
  delete(id: string): Promise<void>;
}

export interface MembershipRepository {
  find(groupId: string, userId: string): Promise<Membership | null>;
  listForGroup(groupId: string): Promise<MemberWithUser[]>;
  listForGroups(groupIds: string[]): Promise<Membership[]>;
  listForUser(userId: string): Promise<Membership[]>;
  add(input: NewMembership): Promise<void>;
  remove(groupId: string, userId: string): Promise<void>;
  setRole(groupId: string, userId: string, role: Role): Promise<void>;
}

export interface InviteRepository {
  create(input: NewInvite): Promise<Invite>;
  findByToken(token: string): Promise<Invite | null>;
  /** Not revoked and not yet expired at `now`. */
  listActiveForGroup(groupId: string, now: Date): Promise<Invite[]>;
  /** Not revoked and not yet expired at `now`, addressed to `email`. */
  listActiveForEmail(email: string, now: Date): Promise<Invite[]>;
  incrementAcceptedCount(id: string): Promise<void>;
  /** Scoped to the group, so one group can never revoke another's invite. */
  revoke(id: string, groupId: string, at: Date): Promise<void>;
}

export interface ExpenseRepository {
  /** Scoped to the group, so an id from another group is never found. */
  findById(groupId: string, expenseId: string): Promise<Expense | null>;
  /** Newest first, each with its splits. */
  listForGroup(groupId: string): Promise<Expense[]>;
  listForGroups(groupIds: string[]): Promise<Expense[]>;
  /** Saves the expense and its splits as one unit. */
  create(input: NewExpense): Promise<void>;
  /** Replaces the expense's fields and all of its splits. */
  update(id: string, changes: ExpenseChanges): Promise<void>;
  /** Removes the expense together with its splits. */
  delete(id: string): Promise<void>;
}

export interface SettlementRepository {
  findById(groupId: string, settlementId: string): Promise<Settlement | null>;
  /** Most recent first. */
  listForGroup(groupId: string): Promise<Settlement[]>;
  listForGroups(groupIds: string[]): Promise<Settlement[]>;
  create(input: NewSettlement): Promise<void>;
  delete(id: string): Promise<void>;
}

export interface ActivityRepository {
  append(entry: NewActivityEntry): Promise<void>;
  /** Newest first. */
  listForGroup(groupId: string, limit: number): Promise<ActivityEntry[]>;
}

export interface Repositories {
  users: UserRepository;
  groups: GroupRepository;
  memberships: MembershipRepository;
  invites: InviteRepository;
  expenses: ExpenseRepository;
  settlements: SettlementRepository;
  activity: ActivityRepository;
}

/**
 * The repositories plus a unit of work.
 *
 * `transaction` runs `work` atomically: every write made through the `tx`
 * repositories it hands over is committed together, or not at all. Inside
 * `work`, use only `tx` — using the outer store there is a bug, and the
 * implementations reject it rather than letting it silently escape the
 * transaction.
 */
export interface DataStore extends Repositories {
  transaction<T>(work: (tx: Repositories) => Promise<T>): Promise<T>;
}
