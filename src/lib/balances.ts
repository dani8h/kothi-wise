export interface BalanceExpense {
  paidById: string;
  amountCents: number;
  splits: { userId: string; amountCents: number }[];
}

export interface BalanceSettlement {
  fromUserId: string;
  toUserId: string;
  amountCents: number;
}

export interface BalanceInput {
  memberIds: string[];
  expenses: BalanceExpense[];
  settlements: BalanceSettlement[];
}

export interface Transfer {
  fromUserId: string;
  toUserId: string;
  amountCents: number;
}

/**
 * Net position of every member, in cents.
 *   positive -> the group owes them money
 *   negative -> they owe the group money
 *
 * Paying for an expense credits you the full amount; your own share of that
 * expense debits you. Settling up moves the needle back the other way.
 */
export function computeNetBalances(input: BalanceInput): Record<string, number> {
  const net: Record<string, number> = {};
  for (const memberId of input.memberIds) net[memberId] = 0;

  const bump = (userId: string, delta: number) => {
    net[userId] = (net[userId] ?? 0) + delta;
  };

  for (const expense of input.expenses) {
    bump(expense.paidById, expense.amountCents);
    for (const split of expense.splits) {
      bump(split.userId, -split.amountCents);
    }
  }

  for (const settlement of input.settlements) {
    bump(settlement.fromUserId, settlement.amountCents);
    bump(settlement.toUserId, -settlement.amountCents);
  }

  return net;
}

/**
 * Who should pay whom to clear the group with the fewest transfers.
 *
 * Greedy largest-debtor/largest-creditor matching. It produces at most
 * n - 1 transfers, which is what Splitwise's "simplify debts" does.
 */
export function simplifyDebts(net: Record<string, number>): Transfer[] {
  const debtors = Object.entries(net)
    .filter(([, amount]) => amount < 0)
    .map(([userId, amount]) => ({ userId, amount: -amount }))
    .sort((a, b) => b.amount - a.amount || a.userId.localeCompare(b.userId));

  const creditors = Object.entries(net)
    .filter(([, amount]) => amount > 0)
    .map(([userId, amount]) => ({ userId, amount }))
    .sort((a, b) => b.amount - a.amount || a.userId.localeCompare(b.userId));

  const transfers: Transfer[] = [];
  let debtorIndex = 0;
  let creditorIndex = 0;

  while (debtorIndex < debtors.length && creditorIndex < creditors.length) {
    const debtor = debtors[debtorIndex];
    const creditor = creditors[creditorIndex];
    const amount = Math.min(debtor.amount, creditor.amount);

    if (amount > 0) {
      transfers.push({
        fromUserId: debtor.userId,
        toUserId: creditor.userId,
        amountCents: amount,
      });
    }

    debtor.amount -= amount;
    creditor.amount -= amount;
    if (debtor.amount === 0) debtorIndex += 1;
    if (creditor.amount === 0) creditorIndex += 1;
  }

  return transfers;
}

/**
 * Balance between one member and each other member, derived from the
 * simplified transfer list so the detail view agrees with the totals.
 */
export function balancesForUser(
  userId: string,
  net: Record<string, number>,
): { otherUserId: string; amountCents: number }[] {
  return simplifyDebts(net)
    .flatMap((transfer) => {
      if (transfer.fromUserId === userId) {
        return [
          { otherUserId: transfer.toUserId, amountCents: -transfer.amountCents },
        ];
      }
      if (transfer.toUserId === userId) {
        return [
          {
            otherUserId: transfer.fromUserId,
            amountCents: transfer.amountCents,
          },
        ];
      }
      return [];
    })
    .sort((a, b) => b.amountCents - a.amountCents);
}

/** Total a member is owed (positive) or owes (negative) across the group. */
export function netForUser(userId: string, net: Record<string, number>): number {
  return net[userId] ?? 0;
}
