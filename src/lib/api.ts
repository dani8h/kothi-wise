import { NextResponse } from "next/server";
import { z, ZodError } from "zod";
import { DomainError, type DomainErrorKind } from "@/server/domain/errors";
import { auth } from "./auth";
import { AmountError } from "./money";
import { SplitError } from "./splits";

/**
 * HTTP glue for route handlers: who is signing in, how to read a body, and how
 * errors become responses. Business rules and data access live in
 * `src/server`; nothing here touches the database.
 */

/** For failures that only exist at the HTTP layer (no session, bad JSON). */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

const STATUS_FOR: Record<DomainErrorKind, number> = {
  not_found: 404,
  forbidden: 403,
  conflict: 409,
  invalid: 422,
  gone: 410,
};

export interface SessionUser {
  id: string;
  email: string;
  name: string | null;
  image: string | null;
}

/** Throws 401 unless there is a signed-in user. */
export async function requireUser(): Promise<SessionUser> {
  const session = await auth();
  const user = session?.user;
  if (!user?.id) {
    throw new HttpError(401, "You need to sign in to do that");
  }
  return {
    id: user.id,
    email: user.email ?? "",
    name: user.name ?? null,
    image: user.image ?? null,
  };
}

function errorResponse(error: unknown): NextResponse {
  if (error instanceof HttpError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  if (error instanceof DomainError) {
    return NextResponse.json(
      { error: error.message },
      { status: STATUS_FOR[error.kind] },
    );
  }

  if (error instanceof ZodError) {
    const flattened = z.flattenError(error);
    return NextResponse.json(
      {
        error: flattened.formErrors[0] ?? "Please check the values you sent",
        fieldErrors: flattened.fieldErrors,
      },
      { status: 422 },
    );
  }

  if (error instanceof AmountError || error instanceof SplitError) {
    return NextResponse.json({ error: error.message }, { status: 422 });
  }

  console.error("[api] unhandled error", error);
  return NextResponse.json(
    { error: "Something went wrong on our end" },
    { status: 500 },
  );
}

/** Wraps a route handler so thrown errors become tidy JSON responses. */
export function handler<Args extends unknown[]>(
  fn: (...args: Args) => Promise<NextResponse>,
) {
  return async (...args: Args): Promise<NextResponse> => {
    try {
      return await fn(...args);
    } catch (error) {
      return errorResponse(error);
    }
  };
}

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new HttpError(400, "Expected a JSON request body");
  }
}
