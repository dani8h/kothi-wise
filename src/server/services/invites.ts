import { randomBytes } from "node:crypto";
import { forbidden, gone, notFound } from "../domain/errors";
import type { Invite } from "../domain/types";
import type { DataStore } from "../repositories/types";
import { displayName, normaliseEmail, requireMembership } from "./shared";

const DAY_MS = 24 * 60 * 60 * 1000;

export function generateInviteToken(): string {
  return randomBytes(24).toString("base64url");
}

export type InviteState = "ok" | "revoked" | "expired" | "not-found";

export interface InvitePreview {
  state: InviteState;
  group?: { id: string; name: string; description: string | null };
  invitedBy?: string;
  email?: string | null;
  memberCount?: number;
}

export interface GroupInviteItem {
  id: string;
  token: string;
  email: string | null;
  expiresAt: Date;
  acceptedCount: number;
  invitedBy: string;
}

export interface PendingInviteItem {
  token: string;
  groupId: string;
  groupName: string;
  invitedBy: string;
  expiresAt: Date;
}

function stateOf(invite: Invite, now: Date): InviteState {
  if (invite.revokedAt) return "revoked";
  if (invite.expiresAt.getTime() < now.getTime()) return "expired";
  return "ok";
}

export function createInviteService(store: DataStore) {
  return {
    /** Any member may invite. With an email, only that address can accept. */
    async create({
      groupId,
      actorId,
      email,
      expiresInDays = 14,
    }: {
      groupId: string;
      actorId: string;
      email?: string;
      expiresInDays?: number;
    }): Promise<Invite> {
      await requireMembership(store, groupId, actorId);

      return store.invites.create({
        groupId,
        token: generateInviteToken(),
        email: email ? normaliseEmail(email) : null,
        invitedById: actorId,
        expiresAt: new Date(Date.now() + expiresInDays * DAY_MS),
      });
    },

    /** Invites that can still be used. Members only. */
    async listForGroup({
      groupId,
      viewerId,
    }: {
      groupId: string;
      viewerId: string;
    }): Promise<GroupInviteItem[]> {
      await requireMembership(store, groupId, viewerId);

      const invites = await store.invites.listActiveForGroup(groupId, new Date());
      const inviters = new Map(
        (await store.users.findManyByIds(invites.map((i) => i.invitedById))).map(
          (user) => [user.id, displayName(user)],
        ),
      );

      return invites.map((invite) => ({
        id: invite.id,
        token: invite.token,
        email: invite.email,
        expiresAt: invite.expiresAt,
        acceptedCount: invite.acceptedCount,
        invitedBy: inviters.get(invite.invitedById) ?? "a member",
      }));
    },

    /** What someone holding the link sees before joining. Public. */
    async preview(token: string): Promise<InvitePreview> {
      const invite = await store.invites.findByToken(token);
      if (!invite) return { state: "not-found" };

      const group = await store.groups.findById(invite.groupId);
      if (!group) return { state: "not-found" };

      const [members, [inviter]] = await Promise.all([
        store.memberships.listForGroup(group.id),
        store.users.findManyByIds([invite.invitedById]),
      ]);

      return {
        state: stateOf(invite, new Date()),
        group: { id: group.id, name: group.name, description: group.description },
        invitedBy: inviter ? displayName(inviter) : "a member",
        email: invite.email,
        memberCount: members.length,
      };
    },

    /** Join the group behind an invite. Safe to call twice. */
    async accept({
      token,
      userId,
      userEmail,
    }: {
      token: string;
      userId: string;
      userEmail: string;
    }): Promise<{ groupId: string; alreadyMember: boolean }> {
      return store.transaction(async (tx) => {
        const invite = await tx.invites.findByToken(token);
        if (!invite) throw notFound("That invite link is not valid");

        const state = stateOf(invite, new Date());
        if (state === "revoked") throw gone("That invite has been revoked");
        if (state === "expired") throw gone("That invite has expired");

        // An invite addressed to a specific person can only be used by them.
        if (
          invite.email &&
          normaliseEmail(invite.email) !== normaliseEmail(userEmail)
        ) {
          throw forbidden("That invite was sent to a different email address");
        }

        if (await tx.memberships.find(invite.groupId, userId)) {
          return { groupId: invite.groupId, alreadyMember: true };
        }

        await tx.memberships.add({ groupId: invite.groupId, userId, role: "member" });
        await tx.invites.incrementAcceptedCount(invite.id);

        return { groupId: invite.groupId, alreadyMember: false };
      });
    },

    /** Any member may revoke an invite to their group. */
    async revoke({
      groupId,
      inviteId,
      actorId,
    }: {
      groupId: string;
      inviteId: string;
      actorId: string;
    }): Promise<void> {
      await requireMembership(store, groupId, actorId);
      await store.invites.revoke(inviteId, groupId, new Date());
    },

    /** Invites addressed to this user that they have not accepted yet. */
    async listPendingForUser({
      userId,
      email,
    }: {
      userId: string;
      email: string;
    }): Promise<PendingInviteItem[]> {
      if (!email) return [];

      const invites = await store.invites.listActiveForEmail(
        normaliseEmail(email),
        new Date(),
      );
      if (invites.length === 0) return [];

      const joined = new Set(
        (await store.memberships.listForUser(userId)).map((m) => m.groupId),
      );
      const pending = invites.filter((invite) => !joined.has(invite.groupId));

      const groups = new Map(
        (await store.groups.findManyByIds(pending.map((i) => i.groupId))).map(
          (group) => [group.id, group],
        ),
      );
      const inviters = new Map(
        (await store.users.findManyByIds(pending.map((i) => i.invitedById))).map(
          (user) => [user.id, displayName(user)],
        ),
      );

      return pending.flatMap((invite) => {
        const group = groups.get(invite.groupId);
        if (!group) return [];
        return [
          {
            token: invite.token,
            groupId: invite.groupId,
            groupName: group.name,
            invitedBy: inviters.get(invite.invitedById) ?? "a member",
            expiresAt: invite.expiresAt,
          },
        ];
      });
    },
  };
}
