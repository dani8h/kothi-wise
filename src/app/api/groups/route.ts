import { NextResponse } from "next/server";
import { handler, readJson, requireUser } from "@/lib/api";
import { createGroupSchema } from "@/lib/validators";
import { services } from "@/server";

export const GET = handler(async () => {
  const user = await requireUser();
  return NextResponse.json({ groups: await services.groups.listForUser(user.id) });
});

export const POST = handler(async (request: Request) => {
  const user = await requireUser();
  const input = createGroupSchema.parse(await readJson(request));
  const { id } = await services.groups.create({ ownerId: user.id, ...input });
  return NextResponse.json({ id }, { status: 201 });
});
