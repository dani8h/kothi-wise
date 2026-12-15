import { RegisterForm } from "@/components/register-form";
import { googleEnabled } from "@/lib/auth";
import { safeNext } from "@/lib/navigation";

export default async function RegisterPage({
  searchParams,
}: PageProps<"/register">) {
  const params = await searchParams;
  const next = safeNext(params.next);

  return (
    <div className="mx-auto w-full max-w-sm px-4 py-12 sm:py-20">
      <h1 className="text-2xl font-bold tracking-tight">Create your account</h1>
      <p className="mt-1.5 mb-7 text-sm text-muted">
        Start splitting expenses in under a minute.
      </p>

      <RegisterForm googleEnabled={googleEnabled} next={next} />
    </div>
  );
}
