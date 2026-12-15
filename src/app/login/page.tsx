import { LoginForm } from "@/components/login-form";
import { googleEnabled } from "@/lib/auth";
import { safeNext } from "@/lib/navigation";

const AUTH_ERRORS: Record<string, string> = {
  CredentialsSignin: "That email and password do not match an account",
  OAuthAccountNotLinked:
    "That email is already registered. Log in with your password instead.",
  AccessDenied: "You cancelled the sign-in, or access was denied",
  Configuration: "Sign-in is not configured correctly. Check the server logs.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const next = safeNext(params.next);
  const errorCode = typeof params.error === "string" ? params.error : undefined;

  return (
    <div className="mx-auto w-full max-w-sm px-4 py-12 sm:py-20">
      <h1 className="text-2xl font-bold tracking-tight">Welcome back</h1>
      <p className="mt-1.5 mb-7 text-sm text-muted">
        Log in to see your groups and balances.
      </p>

      <LoginForm
        googleEnabled={googleEnabled}
        next={next}
        initialError={
          errorCode
            ? (AUTH_ERRORS[errorCode] ?? "Could not sign you in")
            : undefined
        }
      />
    </div>
  );
}
