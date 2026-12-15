import { NextResponse } from "next/server";
import { handler, requireUser } from "@/lib/api";
import { services } from "@/server";

type Context = { params: Promise<{ groupId: string; inviteId: string }> };

export const DELETE = handler(async (_request: Request, context: Context) => {
  const { groupId, inviteId } = await context.params;
  const user = await requireUser();
  await services.invites.revoke({ groupId, inviteId, actorId: user.id });
  return NextResponse.json({ ok: true });
});
