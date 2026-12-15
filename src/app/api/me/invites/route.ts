import { NextResponse } from "next/server";
import { handler, requireUser } from "@/lib/api";
import { services } from "@/server";

export const GET = handler(async () => {
  const user = await requireUser();
  const invites = await services.invites.listPendingForUser({
    userId: user.id,
    email: user.email,
  });
  return NextResponse.json({ invites });
});
