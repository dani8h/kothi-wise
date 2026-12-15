import { NextResponse } from "next/server";
import { handler, readJson, requireUser } from "@/lib/api";
import { updateGroupSchema } from "@/lib/validators";
import { services } from "@/server";

type Context = { params: Promise<{ groupId: string }> };

export const GET = handler(async (_request: Request, context: Context) => {
  const { groupId } = await context.params;
  const user = await requireUser();
  const group = await services.groups.getOverview({ groupId, viewerId: user.id });
  return NextResponse.json({ group });
});

export const PATCH = handler(async (request: Request, context: Context) => {
  const { groupId } = await context.params;
  const user = await requireUser();
  const changes = updateGroupSchema.parse(await readJson(request));
  await services.groups.update({ groupId, actorId: user.id, changes });
  return NextResponse.json({ ok: true });
});

export const DELETE = handler(async (_request: Request, context: Context) => {
  const { groupId } = await context.params;
  const user = await requireUser();
  await services.groups.delete({ groupId, actorId: user.id });
  return NextResponse.json({ ok: true });
});
