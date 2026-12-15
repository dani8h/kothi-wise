import { randomUUID } from "node:crypto";
import { relations } from "drizzle-orm";
import {
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  unique,
} from "drizzle-orm/sqlite-core";
import type { AdapterAccountType } from "next-auth/adapters";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => randomUUID());

const createdAt = () =>
  integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date());

/* -------------------------------------------------------------------------- */
/*  Auth tables (shape required by @auth/drizzle-adapter)                     */
/* -------------------------------------------------------------------------- */

export const users = sqliteTable("users", {
  id: id(),
  name: text("name"),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "timestamp_ms" }),
  image: text("image"),
  /** Null for accounts that only ever sign in with an OAuth provider. */
  passwordHash: text("password_hash"),
  createdAt: createdAt(),
});

export const accounts = sqliteTable(
  "accounts",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").$type<AdapterAccountType>().notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("provider_account_id").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (t) => [primaryKey({ columns: [t.provider, t.providerAccountId] })],
);

export const sessions = sqliteTable("sessions", {
  sessionToken: text("session_token").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expires: integer("expires", { mode: "timestamp_ms" }).notNull(),
});

export const verificationTokens = sqliteTable(
  "verification_tokens",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: integer("expires", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.identifier, t.token] })],
);

/* -------------------------------------------------------------------------- */
/*  Domain tables                                                             */
/* -------------------------------------------------------------------------- */

export const groups = sqliteTable("groups", {
  id: id(),
  name: text("name").notNull(),
  description: text("description"),
  /** ISO 4217 code. All amounts in the group are in this currency. */
  currency: text("currency").notNull().default("USD"),
  createdById: text("created_by_id")
    .notNull()
    .references(() => users.id),
  createdAt: createdAt(),
});

export const groupMembers = sqliteTable(
  "group_members",
  {
    groupId: text("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["owner", "member"] })
      .notNull()
      .default("member"),
    joinedAt: integer("joined_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [
    primaryKey({ columns: [t.groupId, t.userId] }),
    index("group_members_user_idx").on(t.userId),
  ],
);

export const invites = sqliteTable(
  "invites",
  {
    id: id(),
    groupId: text("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    /** Random URL-safe token used in the share link. */
    token: text("token").notNull().unique(),
    /** Optional. When set, the invite also appears in that user's inbox. */
    email: text("email"),
    invitedById: text("invited_by_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    revokedAt: integer("revoked_at", { mode: "timestamp_ms" }),
    acceptedCount: integer("accepted_count").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index("invites_email_idx").on(t.email)],
);

export const expenses = sqliteTable(
  "expenses",
  {
    id: id(),
    groupId: text("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    description: text("description").notNull(),
    /** Total amount in minor units (cents). Always greater than zero. */
    amountCents: integer("amount_cents").notNull(),
    paidById: text("paid_by_id")
      .notNull()
      .references(() => users.id),
    splitMode: text("split_mode", {
      enum: ["equal", "exact", "shares", "percent"],
    })
      .notNull()
      .default("equal"),
    notes: text("notes"),
    spentAt: integer("spent_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    createdById: text("created_by_id")
      .notNull()
      .references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [index("expenses_group_idx").on(t.groupId, t.spentAt)],
);

export const expenseSplits = sqliteTable(
  "expense_splits",
  {
    id: id(),
    expenseId: text("expense_id")
      .notNull()
      .references(() => expenses.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** This member's share of the expense, in minor units. */
    amountCents: integer("amount_cents").notNull(),
    /**
     * Raw input that produced the amount (share count or percent). Real
     * rather than integer so a 33.33% split round-trips when edited.
     */
    weight: real("weight"),
  },
  (t) => [
    unique("expense_splits_expense_user_unq").on(t.expenseId, t.userId),
    index("expense_splits_user_idx").on(t.userId),
  ],
);

export const settlements = sqliteTable(
  "settlements",
  {
    id: id(),
    groupId: text("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    /** Payer: the member who owed money and is paying it back. */
    fromUserId: text("from_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Payee: the member who was owed. */
    toUserId: text("to_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    amountCents: integer("amount_cents").notNull(),
    note: text("note"),
    settledAt: integer("settled_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    createdById: text("created_by_id")
      .notNull()
      .references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [index("settlements_group_idx").on(t.groupId)],
);

/**
 * Append-only audit trail. Every expense and settlement write records a row
 * here, so a group can always answer "who changed what, and when".
 *
 * `entityId` is deliberately not a foreign key: the log has to outlive the
 * expense or settlement it describes.
 */
export const activityLog = sqliteTable(
  "activity_log",
  {
    id: id(),
    groupId: text("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    /** Null once the acting user deletes their account. */
    actorId: text("actor_id").references(() => users.id, {
      onDelete: "set null",
    }),
    action: text("action", {
      enum: [
        "expense.created",
        "expense.updated",
        "expense.deleted",
        "settlement.created",
        "settlement.deleted",
      ],
    }).notNull(),
    entityType: text("entity_type", {
      enum: ["expense", "settlement"],
    }).notNull(),
    entityId: text("entity_id").notNull(),
    /** Short human-readable description of what happened. */
    summary: text("summary").notNull(),
    amountCents: integer("amount_cents"),
    /** Snapshot of the row as it was when the action happened. */
    metadata: text("metadata", { mode: "json" }),
    createdAt: createdAt(),
  },
  (t) => [
    index("activity_log_group_idx").on(t.groupId, t.createdAt),
    index("activity_log_entity_idx").on(t.entityType, t.entityId),
  ],
);

/* -------------------------------------------------------------------------- */
/*  Relations (for the drizzle query API)                                     */
/* -------------------------------------------------------------------------- */

export const usersRelations = relations(users, ({ many }) => ({
  memberships: many(groupMembers),
  accounts: many(accounts),
}));

export const groupsRelations = relations(groups, ({ many, one }) => ({
  members: many(groupMembers),
  expenses: many(expenses),
  settlements: many(settlements),
  invites: many(invites),
  activity: many(activityLog),
  createdBy: one(users, {
    fields: [groups.createdById],
    references: [users.id],
  }),
}));

export const groupMembersRelations = relations(groupMembers, ({ one }) => ({
  group: one(groups, {
    fields: [groupMembers.groupId],
    references: [groups.id],
  }),
  user: one(users, {
    fields: [groupMembers.userId],
    references: [users.id],
  }),
}));

export const invitesRelations = relations(invites, ({ one }) => ({
  group: one(groups, { fields: [invites.groupId], references: [groups.id] }),
  invitedBy: one(users, {
    fields: [invites.invitedById],
    references: [users.id],
  }),
}));

export const expensesRelations = relations(expenses, ({ one, many }) => ({
  group: one(groups, { fields: [expenses.groupId], references: [groups.id] }),
  paidBy: one(users, { fields: [expenses.paidById], references: [users.id] }),
  splits: many(expenseSplits),
}));

export const expenseSplitsRelations = relations(expenseSplits, ({ one }) => ({
  expense: one(expenses, {
    fields: [expenseSplits.expenseId],
    references: [expenses.id],
  }),
  user: one(users, {
    fields: [expenseSplits.userId],
    references: [users.id],
  }),
}));

export const settlementsRelations = relations(settlements, ({ one }) => ({
  group: one(groups, {
    fields: [settlements.groupId],
    references: [groups.id],
  }),
  fromUser: one(users, {
    fields: [settlements.fromUserId],
    references: [users.id],
  }),
  toUser: one(users, {
    fields: [settlements.toUserId],
    references: [users.id],
  }),
}));

export const accountsRelations = relations(accounts, ({ one }) => ({
  user: one(users, { fields: [accounts.userId], references: [users.id] }),
}));

export const activityLogRelations = relations(activityLog, ({ one }) => ({
  group: one(groups, {
    fields: [activityLog.groupId],
    references: [groups.id],
  }),
  actor: one(users, {
    fields: [activityLog.actorId],
    references: [users.id],
  }),
}));

export type User = typeof users.$inferSelect;
export type Group = typeof groups.$inferSelect;
export type GroupMember = typeof groupMembers.$inferSelect;
export type Invite = typeof invites.$inferSelect;
export type Expense = typeof expenses.$inferSelect;
export type ExpenseSplit = typeof expenseSplits.$inferSelect;
export type Settlement = typeof settlements.$inferSelect;
export type ActivityLogEntry = typeof activityLog.$inferSelect;
export type ActivityAction = ActivityLogEntry["action"];
