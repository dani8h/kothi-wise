"use client";

import { signIn } from "next-auth/react";
import { useState } from "react";

export function GoogleButton({ next }: { next: string }) {
  const [pending, setPending] = useState(false);

  return (
    <button
      type="button"
      className="btn btn-secondary w-full"
      disabled={pending}
      onClick={() => {
        setPending(true);
        void signIn("google", { redirectTo: next });
      }}
    >
      <svg aria-hidden viewBox="0 0 18 18" className="size-4">
        <path
          fill="#4285F4"
          d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92a8.78 8.78 0 0 0 2.68-6.62Z"
        />
        <path
          fill="#34A853"
          d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86a5.3 5.3 0 0 1-4.98-3.66H1v2.34A8.99 8.99 0 0 0 9 18Z"
        />
        <path
          fill="#FBBC05"
          d="M4.02 10.76a5.4 5.4 0 0 1 0-3.44V4.98H1a9 9 0 0 0 0 8.08l3.02-2.3Z"
        />
        <path
          fill="#EA4335"
          d="M9 3.58c1.32 0 2.5.46 3.44 1.35l2.58-2.59A8.98 8.98 0 0 0 1 4.98l3.02 2.34A5.3 5.3 0 0 1 9 3.58Z"
        />
      </svg>
      {pending ? "Redirecting…" : "Continue with Google"}
    </button>
  );
}
