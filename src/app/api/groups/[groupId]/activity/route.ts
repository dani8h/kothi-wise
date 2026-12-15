import { NextResponse } from "next/server";
import { handler, requireUser } from "@/lib/api";
import { services } from "@/server";

type Context = { params: Promise<{ groupId: string }> };

export const GET = handler(async (request: Request, context: Context) => {
  const { groupId } = await context.params;
  const user = await requireUser();

  const limitParam = new URL(request.url).searchParams.get("limit");
  const limit = Math.min(Math.max(Number(limitParam) || 50, 1), 200);

  const activity = await services.activity.listForGroup({
    groupId,
    viewerId: user.id,
    limit,
  });
  return NextResponse.json({ activity });
});
