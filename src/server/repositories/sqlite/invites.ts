import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { invites } from "@/db/schema";
import type { Invite } from "../../domain/types";
import type { InviteRepository } from "../types";
import type { SqliteContext } from "./context";

type InviteRow = typeof invites.$inferSelect;

function toInvite(row: InviteRow): Invite {
  return {
    id: row.id,
    groupId: row.groupId,
    token: row.token,
    email: row.email,
    invitedById: row.invitedById,
    expiresAt: row.expiresAt,
    revokedAt: row.revokedAt,
    acceptedCount: row.acceptedCount,
    createdAt: row.createdAt,
  };
}

export function createInviteRepository({ db, run }: SqliteContext): InviteRepository {
  const active = (now: Date) =>
    and(isNull(invites.revokedAt), gt(invites.expiresAt, now));

  return {
    create: (input) =>
      run(() =>
        toInvite(
          db
            .insert(invites)
            .values({
              groupId: input.groupId,
              token: input.token,
              email: input.email,
              invitedById: input.invitedById,
              expiresAt: input.expiresAt,
            })
            .returning()
            .get(),
        ),
      ),

    findByToken: (token) =>
      run(() => {
        const row = db.select().from(invites).where(eq(invites.token, token)).get();
        return row ? toInvite(row) : null;
      }),

    listActiveForGroup: (groupId, now) =>
      run(() =>
        db
          .select()
          .from(invites)
          .where(and(eq(invites.groupId, groupId), active(now)))
          .orderBy(desc(invites.createdAt))
          .all()
          .map(toInvite),
      ),

    listActiveForEmail: (email, now) =>
      run(() =>
        db
          .select()
          .from(invites)
          .where(and(eq(invites.email, email), active(now)))
          .orderBy(desc(invites.createdAt))
          .all()
          .map(toInvite),
      ),

    incrementAcceptedCount: (id) =>
      run(() => {
        // Incremented in SQL, so two people accepting at once both count.
        db.update(invites)
          .set({ acceptedCount: sql`${invites.acceptedCount} + 1` })
          .where(eq(invites.id, id))
          .run();
      }),

    revoke: (id, groupId, at) =>
      run(() => {
        db.update(invites)
          .set({ revokedAt: at })
          .where(and(eq(invites.id, id), eq(invites.groupId, groupId)))
          .run();
      }),
  };
}
