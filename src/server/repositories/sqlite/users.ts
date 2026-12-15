import { eq, inArray } from "drizzle-orm";
import { users } from "@/db/schema";
import type { User } from "../../domain/types";
import type { UserRepository } from "../types";
import { type SqliteContext, unique } from "./context";

type UserRow = typeof users.$inferSelect;

function toUser(row: UserRow): User {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    image: row.image,
    passwordHash: row.passwordHash,
    createdAt: row.createdAt,
  };
}

export function createUserRepository({ db, run }: SqliteContext): UserRepository {
  return {
    findById: (id) =>
      run(() => {
        const row = db.select().from(users).where(eq(users.id, id)).get();
        return row ? toUser(row) : null;
      }),

    findByEmail: (email) =>
      run(() => {
        const row = db.select().from(users).where(eq(users.email, email)).get();
        return row ? toUser(row) : null;
      }),

    findManyByIds: (ids) =>
      run(() => {
        if (ids.length === 0) return [];
        return db
          .select({
            id: users.id,
            name: users.name,
            email: users.email,
            image: users.image,
          })
          .from(users)
          .where(inArray(users.id, unique(ids)))
          .all();
      }),

    create: (input) =>
      run(() =>
        toUser(
          db
            .insert(users)
            .values({
              name: input.name,
              email: input.email,
              passwordHash: input.passwordHash,
            })
            .returning()
            .get(),
        ),
      ),
  };
}
