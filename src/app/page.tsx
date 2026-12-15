import Link from "next/link";
import { redirect } from "next/navigation";
import { MonkeyLogo } from "@/components/monkey-logo";
import { auth } from "@/lib/auth";

const FEATURES = [
  {
    title: "Groups for anything",
    body: "A flat, a holiday, a dinner club. Invite people with a link and start adding what you spend.",
  },
  {
    title: "Splits that add up",
    body: "Even, exact amounts, shares or percentages — the cents always reconcile to the total.",
  },
  {
    title: "Settle up in one step",
    body: "See the smallest set of payments that clears the group, then record them as they happen.",
  },
];

export default async function Home() {
  const session = await auth();
  if (session?.user) redirect("/dashboard");

  return (
    <div className="mx-auto w-full max-w-5xl px-4">
      <section className="py-16 sm:py-24">
        <MonkeyLogo size={76} className="mb-6" />
        <p className="chip mb-5">Shared expenses, settled</p>
        <h1 className="max-w-2xl text-4xl font-bold tracking-tight sm:text-5xl">
          Keep track of who paid for what — without the spreadsheet.
        </h1>
        <p className="mt-5 max-w-xl text-base text-muted sm:text-lg">
          Kothi-Wise records what your group spends, works out everyone&apos;s
          share down to the cent, and tells you exactly who should pay whom.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/register" className="btn btn-primary px-5 py-2.5">
            Get started
          </Link>
          <Link href="/login" className="btn btn-secondary px-5 py-2.5">
            I already have an account
          </Link>
        </div>
      </section>

      <section className="grid gap-4 pb-20 sm:grid-cols-3">
        {FEATURES.map((feature) => (
          <div key={feature.title} className="card p-5">
            <h2 className="font-semibold">{feature.title}</h2>
            <p className="mt-2 text-sm text-muted">{feature.body}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
