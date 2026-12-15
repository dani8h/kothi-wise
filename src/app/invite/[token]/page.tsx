import Link from "next/link";
import { AcceptInviteButton } from "@/components/accept-invite-button";
import { auth } from "@/lib/auth";
import { services } from "@/server";

const PROBLEMS: Record<string, string> = {
  "not-found": "This invite link is not valid.",
  revoked: "This invite has been revoked.",
  expired: "This invite link has expired.",
};

export default async function InvitePage({
  params,
}: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const [preview, session] = await Promise.all([
    services.invites.preview(token),
    auth(),
  ]);

  if (preview.state !== "ok") {
    return (
      <Shell title="Invite unavailable">
        <p className="text-sm text-muted">{PROBLEMS[preview.state]}</p>
        <p className="mt-5 text-sm text-muted">
          Ask whoever invited you to send a fresh link.
        </p>
      </Shell>
    );
  }

  const signedIn = Boolean(session?.user?.id);
  const addressedTo = preview.email;
  const signedInEmail = session?.user?.email?.toLowerCase();
  const wrongAccount =
    signedIn &&
    addressedTo &&
    addressedTo.toLowerCase() !== (signedInEmail ?? "");

  return (
    <Shell title={`Join ${preview.group?.name}`}>
      <p className="text-sm text-muted">
        {preview.invitedBy} invited you to share expenses in{" "}
        <span className="font-medium text-foreground">
          {preview.group?.name}
        </span>
        {preview.memberCount
          ? ` — ${preview.memberCount} member${preview.memberCount === 1 ? "" : "s"} so far.`
          : "."}
      </p>

      {preview.group?.description ? (
        <p className="mt-3 text-sm text-muted">{preview.group.description}</p>
      ) : null}

      <div className="mt-6">
        {!signedIn ? (
          <div className="space-y-3">
            <p className="text-sm text-muted">
              Log in or create an account to join.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href={`/login?next=/invite/${encodeURIComponent(token)}`}
                className="btn btn-primary"
              >
                Log in
              </Link>
              <Link
                href={`/register?next=/invite/${encodeURIComponent(token)}`}
                className="btn btn-secondary"
              >
                Create an account
              </Link>
            </div>
          </div>
        ) : wrongAccount ? (
          <p className="alert-error">
            This invite was sent to {addressedTo}, but you are signed in as{" "}
            {signedInEmail}. Sign out and log in with the invited address.
          </p>
        ) : (
          <AcceptInviteButton token={token} />
        )}
      </div>
    </Shell>
  );
}

function Shell({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-md px-4 py-16">
      <div className="card p-6">
        <h1 className="text-xl font-bold tracking-tight">{title}</h1>
        <div className="mt-3">{children}</div>
      </div>
    </div>
  );
}
