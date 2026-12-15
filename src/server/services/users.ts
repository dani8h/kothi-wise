import { compare, hash } from "bcryptjs";
import { conflict } from "../domain/errors";
import type { PublicUser } from "../domain/types";
import type { DataStore } from "../repositories/types";
import { normaliseEmail } from "./shared";

const BCRYPT_ROUNDS = 12;

export function createUserService(store: DataStore) {
  return {
    /** Create an email-and-password account. */
    async register({
      name,
      email,
      password,
    }: {
      name: string;
      email: string;
      password: string;
    }): Promise<PublicUser> {
      const address = normaliseEmail(email);

      if (await store.users.findByEmail(address)) {
        throw conflict("An account with that email already exists");
      }

      // Hashed before touching the store: bcrypt is slow on purpose, and
      // nothing should hold the database while it runs.
      const passwordHash = await hash(password, BCRYPT_ROUNDS);
      const user = await store.users.create({
        name,
        email: address,
        passwordHash,
      });

      return { id: user.id, name: user.name, email: user.email, image: user.image };
    },

    /**
     * The user, if the email and password match an account; otherwise null.
     * Deliberately does not say which part was wrong.
     */
    async verifyCredentials(
      email: string,
      password: string,
    ): Promise<PublicUser | null> {
      const user = await store.users.findByEmail(normaliseEmail(email));

      // No account, or one that only signs in through Google.
      if (!user?.passwordHash) return null;
      if (!(await compare(password, user.passwordHash))) return null;

      return { id: user.id, name: user.name, email: user.email, image: user.image };
    },
  };
}
