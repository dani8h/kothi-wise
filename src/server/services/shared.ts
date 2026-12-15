import { forbidden, notFound } from "../domain/errors";
import type { Group, Membership, PublicUser } from "../domain/types";
import type { Repositories } from "../repositories/types";

export const GROUP_NOT_FOUND = "That group does not exist";

/**
 * Throws not-found unless the user belongs to the group. Not-found rather
 * than forbidden, so nobody can probe for the existence of other people's
 * groups.
 *
 * Takes plain repositories, so it works both on the store and on the `tx`
 * repositories inside a transaction.
 */
export async function requireMembership(
  repos: Pick<Repositories, "memberships">,
  groupId: string,
  userId: string,
): Promise<Membership> {
  const membership = await repos.memberships.find(groupId, userId);
  if (!membership) throw notFound(GROUP_NOT_FOUND);
  return membership;
}

export async function requireOwner(
  repos: Pick<Repositories, "memberships">,
  groupId: string,
  userId: string,
): Promise<Membership> {
  const membership = await requireMembership(repos, groupId, userId);
  if (membership.role !== "owner") {
    throw forbidden("Only the group owner can do that");
  }
  return membership;
}

export async function groupOrThrow(
  repos: Pick<Repositories, "groups">,
  groupId: string,
): Promise<Group> {
  const group = await repos.groups.findById(groupId);
  if (!group) throw notFound(GROUP_NOT_FOUND);
  return group;
}

export function displayName(user: Pick<PublicUser, "name" | "email">): string {
  return user.name?.trim() || user.email.split("@")[0];
}

export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}
