import { NextResponse } from "next/server";
import { handler, readJson, requireUser } from "@/lib/api";
import { createSettlementSchema } from "@/lib/validators";
import { services } from "@/server";

type Context = { params: Promise<{ groupId: string }> };

export const GET = handler(async (_request: Request, context: Context) => {
  const { groupId } = await context.params;
  const user = await requireUser();
  const overview = await services.groups.getOverview({ groupId, viewerId: user.id });
  return NextResponse.json({ settlements: overview.settlements });
});

export const POST = handler(async (request: Request, context: Context) => {
  const { groupId } = await context.params;
  const user = await requireUser();
  const input = createSettlementSchema.parse(await readJson(request));
  const id = await services.settlements.create({ groupId, actorId: user.id, input });
  return NextResponse.json({ id }, { status: 201 });
});
