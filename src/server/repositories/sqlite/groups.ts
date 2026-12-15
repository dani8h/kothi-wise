import { and, eq, inArray } from "drizzle-orm";
import { groupMembers, groups, users } from "@/db/schema";
import type { Group, Membership } from "../../domain/types";
import type { GroupRepository, MembershipRepository } from "../types";
import { type SqliteContext, unique } from "./context";

type GroupRow = typeof groups.$inferSelect;
type MembershipRow = typeof groupMembers.$inferSelect;

function toGroup(row: GroupRow): Group {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    currency: row.currency,
    createdById: row.createdById,
    createdAt: row.createdAt,
  };
}

function toMembership(row: MembershipRow): Membership {
  return {
    groupId: row.groupId,
    userId: row.userId,
    role: row.role,
    joinedAt: row.joinedAt,
  };
}

export function createGroupRepository({ db, run }: SqliteContext): GroupRepository {
  return {
    findById: (id) =>
      run(() => {
        const row = db.select().from(groups).where(eq(groups.id, id)).get();
        return row ? toGroup(row) : null;
      }),

    findManyByIds: (ids) =>
      run(() => {
        if (ids.length === 0) return [];
        return db
          .select()
          .from(groups)
          .where(inArray(groups.id, unique(ids)))
          .all()
          .map(toGroup);
      }),

    create: (input) =>
      run(() =>
        toGroup(
          db
            .insert(groups)
            .values({
              id: input.id,
              name: input.name,
              description: input.description,
              currency: input.currency,
              createdById: input.createdById,
            })
            .returning()
            .get(),
        ),
      ),

    update: (id, changes) =>
      run(() => {
        const values: Partial<typeof groups.$inferInsert> = {};
        if (changes.name !== undefined) values.name = changes.name;
        if (changes.description !== undefined) {
          values.description = changes.description;
        }
        if (changes.currency !== undefined) values.currency = changes.currency;
        if (Object.keys(values).length === 0) return;

        db.update(groups).set(values).where(eq(groups.id, id)).run();
      }),

    delete: (id) =>
      run(() => {
        // Members, expenses, splits, settlements, invites and the activity
        // log all cascade from the group row (the store turns foreign keys on).
        db.delete(groups).where(eq(groups.id, id)).run();
      }),
  };
}

export function createMembershipRepository({
  db,
  run,
}: SqliteContext): MembershipRepository {
  const one = (groupId: string, userId: string) =>
    and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, userId));

  return {
    find: (groupId, userId) =>
      run(() => {
        const row = db.select().from(groupMembers).where(one(groupId, userId)).get();
        return row ? toMembership(row) : null;
      }),

    listForGroup: (groupId) =>
      run(() =>
        db
          .select({
            membership: groupMembers,
            user: {
              id: users.id,
              name: users.name,
              email: users.email,
              image: users.image,
            },
          })
          .from(groupMembers)
          .innerJoin(users, eq(users.id, groupMembers.userId))
          .where(eq(groupMembers.groupId, groupId))
          .all()
          .map(({ membership, user }) => ({ ...toMembership(membership), user })),
      ),

    listForGroups: (groupIds) =>
      run(() => {
        if (groupIds.length === 0) return [];
        return db
          .select()
          .from(groupMembers)
          .where(inArray(groupMembers.groupId, unique(groupIds)))
          .all()
          .map(toMembership);
      }),

    listForUser: (userId) =>
      run(() =>
        db
          .select()
          .from(groupMembers)
          .where(eq(groupMembers.userId, userId))
          .all()
          .map(toMembership),
      ),

    add: (input) =>
      run(() => {
        db.insert(groupMembers)
          .values({ groupId: input.groupId, userId: input.userId, role: input.role })
          .run();
      }),

    remove: (groupId, userId) =>
      run(() => {
        db.delete(groupMembers).where(one(groupId, userId)).run();
      }),

    setRole: (groupId, userId, role) =>
      run(() => {
        db.update(groupMembers).set({ role }).where(one(groupId, userId)).run();
      }),
  };
}
