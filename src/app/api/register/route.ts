import { NextResponse } from "next/server";
import { handler, readJson } from "@/lib/api";
import { registerSchema } from "@/lib/validators";
import { services } from "@/server";

export const POST = handler(async (request: Request) => {
  const input = registerSchema.parse(await readJson(request));
  const user = await services.users.register(input);
  return NextResponse.json(
    { user: { id: user.id, name: user.name, email: user.email } },
    { status: 201 },
  );
});
