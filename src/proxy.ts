import NextAuth from "next-auth";
import { authConfig } from "@/lib/auth.config";

// Edge-safe instance: the base config has no database adapter, so this never
// tries to load better-sqlite3 in the proxy (middleware) runtime.
const { auth } = NextAuth(authConfig);

const PUBLIC_PATHS = ["/", "/login", "/register"];
const PUBLIC_PREFIXES = ["/invite/"];

export default auth((request) => {
  const { nextUrl } = request;
  const signedIn = Boolean(request.auth?.user);
  const path = nextUrl.pathname;

  const isAuthPage = path === "/login" || path === "/register";
  const isPublic =
    PUBLIC_PATHS.includes(path) ||
    PUBLIC_PREFIXES.some((prefix) => path.startsWith(prefix));

  if (signedIn && isAuthPage) {
    return Response.redirect(new URL("/dashboard", nextUrl));
  }

  if (!signedIn && !isPublic) {
    const loginUrl = new URL("/login", nextUrl);
    loginUrl.searchParams.set("next", `${path}${nextUrl.search}`);
    return Response.redirect(loginUrl);
  }

  return undefined;
});

export const config = {
  // Everything except the API, Next's own assets and static files. Without
  // the file-extension escape hatch, requests for things like /icon.svg get
  // redirected to the login page and the tab icon disappears.
  matcher: [
    "/((?!api|_next/static|_next/image|.*\\.(?:png|jpe?g|gif|svg|webp|ico|txt|xml|webmanifest)$).*)",
  ],
};
