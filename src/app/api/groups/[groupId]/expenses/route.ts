import { NextResponse } from "next/server";
import { handler, readJson, requireUser } from "@/lib/api";
import { createExpenseSchema } from "@/lib/validators";
import { services } from "@/server";

type Context = { params: Promise<{ groupId: string }> };

export const GET = handler(async (_request: Request, context: Context) => {
  const { groupId } = await context.params;
  const user = await requireUser();
  const overview = await services.groups.getOverview({ groupId, viewerId: user.id });
  return NextResponse.json({ expenses: overview.expenses });
});

export const POST = handler(async (request: Request, context: Context) => {
  const { groupId } = await context.params;
  const user = await requireUser();
  const input = createExpenseSchema.parse(await readJson(request));
  const id = await services.expenses.create({ groupId, actorId: user.id, input });
  return NextResponse.json({ id }, { status: 201 });
});
