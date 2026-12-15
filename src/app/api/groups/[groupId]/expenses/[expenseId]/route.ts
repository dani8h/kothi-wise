import { NextResponse } from "next/server";
import { handler, readJson, requireUser } from "@/lib/api";
import { updateExpenseSchema } from "@/lib/validators";
import { services } from "@/server";

type Context = { params: Promise<{ groupId: string; expenseId: string }> };

export const PATCH = handler(async (request: Request, context: Context) => {
  const { groupId, expenseId } = await context.params;
  const user = await requireUser();
  const input = updateExpenseSchema.parse(await readJson(request));
  await services.expenses.update({ groupId, expenseId, actorId: user.id, input });
  return NextResponse.json({ ok: true });
});

export const DELETE = handler(async (_request: Request, context: Context) => {
  const { groupId, expenseId } = await context.params;
  const user = await requireUser();
  await services.expenses.delete({ groupId, expenseId, actorId: user.id });
  return NextResponse.json({ ok: true });
});
