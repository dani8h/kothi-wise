import type { DataStore } from "../repositories/types";
import { createActivityService } from "./activity";
import { createExpenseService } from "./expenses";
import { createGroupService } from "./groups";
import { createInviteService } from "./invites";
import { createSettlementService } from "./settlements";
import { createUserService } from "./users";

/**
 * Every use case the app offers, built on one data store.
 *
 * Services hold the business rules and the authorization checks, and decide
 * what must happen atomically. They know nothing about HTTP or about which
 * database is underneath.
 */
export function createServices(store: DataStore) {
  return {
    users: createUserService(store),
    groups: createGroupService(store),
    expenses: createExpenseService(store),
    settlements: createSettlementService(store),
    invites: createInviteService(store),
    activity: createActivityService(store),
  };
}

export type Services = ReturnType<typeof createServices>;

export type { ActivityItem } from "./activity";
export type {
  ExpenseSummary,
  GroupListItem,
  GroupOverview,
  MemberSummary,
  SettlementSummary,
} from "./groups";
export type {
  GroupInviteItem,
  InvitePreview,
  InviteState,
  PendingInviteItem,
} from "./invites";
