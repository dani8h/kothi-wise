import { NextResponse } from "next/server";
import { handler, requireUser } from "@/lib/api";
import { services } from "@/server";

type Context = { params: Promise<{ groupId: string; userId: string }> };

/** Leave a group, or (as owner) remove someone else from it. */
export const DELETE = handler(async (_request: Request, context: Context) => {
  const { groupId, userId: targetId } = await context.params;
  const user = await requireUser();
  const result = await services.groups.removeMember({
    groupId,
    actorId: user.id,
    targetId,
  });
  return NextResponse.json({ ok: true, ...result });
});
