import { NextResponse } from "next/server";
import { handler, requireUser } from "@/lib/api";
import { services } from "@/server";

type Context = { params: Promise<{ token: string }> };

export const GET = handler(async (_request: Request, context: Context) => {
  const { token } = await context.params;
  const preview = await services.invites.preview(token);
  return NextResponse.json(preview, {
    status: preview.state === "not-found" ? 404 : 200,
  });
});

export const POST = handler(async (_request: Request, context: Context) => {
  const { token } = await context.params;
  const user = await requireUser();
  const result = await services.invites.accept({
    token,
    userId: user.id,
    userEmail: user.email,
  });
  return NextResponse.json(result);
});
