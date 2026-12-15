import { NextResponse } from "next/server";
import { handler, readJson, requireUser } from "@/lib/api";
import { createInviteSchema } from "@/lib/validators";
import { services } from "@/server";

type Context = { params: Promise<{ groupId: string }> };

export const GET = handler(async (_request: Request, context: Context) => {
  const { groupId } = await context.params;
  const user = await requireUser();
  const invites = await services.invites.listForGroup({ groupId, viewerId: user.id });
  return NextResponse.json({ invites });
});

export const POST = handler(async (request: Request, context: Context) => {
  const { groupId } = await context.params;
  const user = await requireUser();
  const input = createInviteSchema.parse(await readJson(request));

  const invite = await services.invites.create({
    groupId,
    actorId: user.id,
    email: input.email,
    expiresInDays: input.expiresInDays,
  });

  const url = new URL(`/invite/${invite.token}`, request.url).toString();

  return NextResponse.json(
    {
      invite: {
        id: invite.id,
        token: invite.token,
        email: invite.email,
        expiresAt: invite.expiresAt,
        url,
      },
    },
    { status: 201 },
  );
});
