import Link from "next/link";
import { redirect } from "next/navigation";
import { auth, signOut } from "@/lib/auth";
import { Avatar } from "./avatar";
import { MonkeyLogo } from "./monkey-logo";

export async function SiteHeader() {
  const session = await auth();
  const user = session?.user;

  return (
    <header className="border-b border-border bg-surface/80 backdrop-blur sticky top-0 z-20">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-4 px-4">
        <Link
          href={user ? "/dashboard" : "/"}
          className="flex items-center gap-2 font-semibold tracking-tight"
        >
          <MonkeyLogo size={30} />
          Kothi-Wise
        </Link>

        {user ? (
          <div className="flex items-center gap-3">
            <div className="hidden items-center gap-2 sm:flex">
              <Avatar
                name={user.name ?? user.email ?? "?"}
                image={user.image}
                size={28}
              />
              <span className="text-sm text-muted">
                {user.name ?? user.email}
              </span>
            </div>
            <form
              action={async () => {
                "use server";
                // Sign out, then redirect with a relative path so the user
                // stays on whatever host they came in on — localhost, or a
                // LAN address when testing from a phone.
                await signOut({ redirect: false });
                redirect("/");
              }}
            >
              <button type="submit" className="btn btn-ghost">
                Sign out
              </button>
            </form>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Link href="/login" className="btn btn-ghost">
              Log in
            </Link>
            <Link href="/register" className="btn btn-primary">
              Sign up
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}
