import { NextResponse } from "next/server";
import { handler, requireUser } from "@/lib/api";
import { services } from "@/server";

type Context = { params: Promise<{ groupId: string; settlementId: string }> };

export const DELETE = handler(async (_request: Request, context: Context) => {
  const { groupId, settlementId } = await context.params;
  const user = await requireUser();
  await services.settlements.delete({ groupId, settlementId, actorId: user.id });
  return NextResponse.json({ ok: true });
});
