# Kothi-Wise

A Splitwise-style shared expense tracker. Frontend and backend are one Next.js
app: pages are React Server Components, the backend is Next route handlers
under `/api`, and everything persists to a local SQLite file.

## What it does

- **Accounts** — sign up with email and password, or continue with Google.
- **Groups** — create a group, invite people with a link or by email address.
  The owner can rename it, change its currency, or delete it.
- **Expenses** — record what was paid and split it equally, by exact amounts,
  by shares, or by percentage. Splits always reconcile to the total, cent for
  cent. Expenses can be edited or deleted afterwards, and the balances follow.
- **Balances** — each member's net position, plus the smallest set of payments
  that would clear the group.
- **Settling up** — record repayments between members.
- **Activity log** — an append-only audit trail of every expense and settlement
  added, edited or deleted.

## Stack

| Concern    | Choice                                              |
| ---------- | --------------------------------------------------- |
| Framework  | Next.js 16 (App Router), React 19                    |
| Database   | SQLite via `better-sqlite3`                          |
| ORM        | Drizzle ORM + drizzle-kit migrations                 |
| Auth       | Auth.js (NextAuth v5) — credentials + Google OAuth   |
| Validation | Zod                                                  |
| Styling    | Tailwind CSS v4                                      |
| Tests      | Vitest (unit), Playwright (end-to-end)               |

## Quick start

```bash
npm install
npm run db:migrate   # create data/kothi-wise.db from the migrations
npm run db:seed      # optional: demo group with four expenses
npm run dev
```

The app runs at http://localhost:3000. `npm run dev` applies any pending
migrations first.

The seed creates three accounts — `ada@example.com`, `grace@example.com` and
`linus@example.com` — all with the password `password123`.

### Environment

`.env.local` is created with a generated `AUTH_SECRET` on first setup. See
`.env.example` for the full list.

| Variable             | Purpose                                        |
| -------------------- | ---------------------------------------------- |
| `DATABASE_URL`       | Path to the SQLite file (`./data/kothi-wise.db`) |
| `AUTH_SECRET`        | Signs session cookies. Required.                |
| `AUTH_GOOGLE_ID`     | Google OAuth client ID. Optional.               |
| `AUTH_GOOGLE_SECRET` | Google OAuth client secret. Optional.           |

### Testing on a phone

`next dev` listens on every interface, so a phone on the same network can open
the **Network** address it prints at startup:

```
- Local:         http://localhost:3000
- Network:       http://172.20.10.2:3000   <- open this on the phone
```

That address changes whenever you switch networks or your router hands out a
new lease, so read it from the server output rather than memorising it. Nothing
else needs configuring:

- **`allowedDevOrigins`** is set in `next.config.ts` from this machine's own
  private IPv4 addresses. Without it, Next blocks the `/_next/*` client bundle
  for any non-localhost origin: pages still render, but they never hydrate, so
  forms silently do nothing. Add extra hosts with `ALLOWED_DEV_ORIGINS` (a
  comma-separated list) if you need them.
- **Redirects are relative**, so signing in and out keeps you on whichever host
  you opened. Do not set `AUTH_URL` to a LAN address — it goes stale the moment
  your IP changes, and then redirects point at a host the phone cannot reach.

Two things behave differently over plain HTTP on a private IP, because the
browser does not treat it as a secure context: **Continue with Google** needs
the redirect URI registered for that exact address, and the invite **Copy**
button falls back to asking you to copy the link by hand.

This serves plain HTTP on your local network. It is fine for testing on your
own network and not something to expose to the internet as-is.

### Enabling Google login

The "Continue with Google" button only renders when both Google variables are
set. To switch it on:

1. In the [Google Cloud console](https://console.cloud.google.com/apis/credentials),
   create an **OAuth client ID** of type *Web application*.
2. Add `http://localhost:3000/api/auth/callback/google` as an authorised
   redirect URI (and your production URL alongside it when you deploy).
3. Put the client ID and secret into `.env.local` and restart the dev server.

Because Google verifies email ownership, a Google login is linked to an
existing account with the same address rather than creating a duplicate.

## Scripts

| Script                | What it does                                  |
| --------------------- | --------------------------------------------- |
| `npm run dev`         | Migrate, then start the dev server            |
| `npm run build`       | Migrate, then build for production            |
| `npm start`           | Serve the production build                    |
| `npm test`            | Vitest unit tests                             |
| `npm run test:watch`  | Vitest in watch mode                          |
| `npm run test:e2e`    | Playwright end-to-end tests                   |
| `npm run typecheck`   | `tsc --noEmit`                                |
| `npm run lint`        | ESLint                                        |
| `npm run db:generate` | Generate a migration from schema changes      |
| `npm run db:migrate`  | Apply pending migrations                      |
| `npm run db:seed`     | Insert demo data                              |
| `npm run db:studio`   | Browse the database in Drizzle Studio         |
| `npm run db:reset`    | Delete the database file                      |

## Testing

`npm test` runs three layers of tests, all in under a few seconds:

- **Pure logic** (`src/lib/*.test.ts`) — parsing money, splitting totals
  without losing cents, computing balances, reducing them to transfers.
- **The store** (`src/server/repositories/sqlite/store.test.ts`) — commit and
  rollback, aggregate atomicity, cascades, and the concurrency guarantees: an
  outside read waits for an open transaction and never sees rolled-back rows.
- **The services** (`src/server/services/services.test.ts`) — the business
  rules: who may do what, what gets logged, invite and membership edge cases.

Store and service tests each get a fresh, fully migrated **in-memory** SQLite
database built from the real migrations and repositories (see
`src/server/testing.ts`), so they exercise the same SQL the app runs and never
touch `data/`.

```bash
npm test
```

The end-to-end test drives two browser contexts through the full flow: one user
signs up and creates a group, generates an invite link; a second user signs up
through that link and joins; an expense is split between them; the second user
settles up; and the activity log is checked.

```bash
npx playwright install chromium   # once
npm run test:e2e
```

Every spec runs twice: once as desktop Chrome and once with phone viewport and
touch emulation. `tests/e2e/mobile-layout.spec.ts` runs only on the phone
project and walks every page — signed out and signed in, including the expense
form and group settings — asserting that nothing makes the page scroll
sideways, and naming the offending element when something does.

Playwright starts its own dev server on port 3100 against `data/e2e.db`, so it
never touches your development data.

## Data model

```
users ──┬── accounts            OAuth links (Auth.js)
        ├── sessions            unused: sessions are JWTs, kept for the adapter
        └── group_members ───── groups ──┬── invites
                                         ├── expenses ── expense_splits
                                         ├── settlements
                                         └── activity_log
```

Notes:

- **Money is integers.** Every amount is stored in minor units (cents). Nothing
  in the app does floating-point arithmetic on money.
- **Splits are materialised.** `expense_splits` holds each person's resolved
  share, so a balance is a sum, not a recomputation.
- **`activity_log` is append-only.** Rows are written in the same transaction as
  the change they describe, and `entity_id` is deliberately not a foreign key so
  the trail outlives the row it refers to.

## How balances work

A member's net position is:

```
net = (what they paid for)
    − (their share of every expense)
    + (settlements they paid out)
    − (settlements they received)
```

Positive means the group owes them; negative means they owe the group. Nets
always sum to zero across a group.

`simplifyDebts` then matches the largest debtor to the largest creditor
repeatedly, which clears the group in at most *n − 1* payments — the same idea
as Splitwise's "simplify debts".

## API

All routes require a signed-in session. Routes that take a `groupId` return
`404` when you are not a member, so the API never reveals that a group exists.

| Method   | Route                                            | Purpose                           |
| -------- | ------------------------------------------------ | --------------------------------- |
| `POST`   | `/api/register`                                  | Create an account                 |
| `*`      | `/api/auth/[...nextauth]`                        | Auth.js (login, callbacks, logout)|
| `GET`    | `/api/groups`                                    | Groups you belong to, with balance|
| `POST`   | `/api/groups`                                    | Create a group                    |
| `GET`    | `/api/groups/{groupId}`                          | Full group overview               |
| `PATCH`  | `/api/groups/{groupId}`                          | Rename / edit (owner)             |
| `DELETE` | `/api/groups/{groupId}`                          | Delete the group (owner)          |
| `GET`    | `/api/groups/{groupId}/expenses`                 | List expenses                     |
| `POST`   | `/api/groups/{groupId}/expenses`                 | Add an expense                    |
| `PATCH`  | `/api/groups/{groupId}/expenses/{expenseId}`     | Edit an expense                   |
| `DELETE` | `/api/groups/{groupId}/expenses/{expenseId}`     | Delete an expense                 |
| `GET`    | `/api/groups/{groupId}/settlements`              | List repayments                   |
| `POST`   | `/api/groups/{groupId}/settlements`              | Record a repayment                |
| `DELETE` | `/api/groups/{groupId}/settlements/{id}`         | Delete a repayment                |
| `GET`    | `/api/groups/{groupId}/activity`                 | Audit log (`?limit=`)             |
| `GET`    | `/api/groups/{groupId}/invites`                  | Active invites                    |
| `POST`   | `/api/groups/{groupId}/invites`                  | Create an invite link             |
| `DELETE` | `/api/groups/{groupId}/invites/{inviteId}`       | Revoke an invite                  |
| `DELETE` | `/api/groups/{groupId}/members/{userId}`         | Leave, or remove someone (owner)  |
| `GET`    | `/api/invites/{token}`                           | Preview an invite (public)        |
| `POST`   | `/api/invites/{token}`                           | Accept an invite                  |
| `GET`    | `/api/me/invites`                                | Invites addressed to your email   |

### Adding an expense

```http
POST /api/groups/{groupId}/expenses
Content-Type: application/json

{
  "description": "Dinner",
  "amount": "48.00",
  "paidById": "<user id>",
  "splitMode": "equal",
  "participants": [{ "userId": "..." }, { "userId": "..." }]
}
```

`splitMode` is one of `equal`, `exact`, `shares` or `percent`. For anything
other than `equal`, each participant carries a `value`: an amount for `exact`,
a share count for `shares`, a percentage for `percent`.

## Architecture

Requests flow through four layers, and each one only talks to the layer below:

```
routes & pages         src/app            HTTP: auth, parse input, call a service, respond
      │
services               src/server/services   business rules, authorization, what is atomic
      │  (depends only on the DataStore interface)
repositories           src/server/repositories/types.ts      the contracts
      │
SQLite implementation  src/server/repositories/sqlite        Drizzle + better-sqlite3
```

- **Routes and pages never touch the database.** They call `services`, which
  is built in one place: the composition root, `src/server/index.ts`.
- **Services depend on interfaces, not on SQLite.** They receive a `DataStore`
  and never import Drizzle. Errors are domain errors (`not_found`, `forbidden`,
  `conflict`, `invalid`, `gone`) that the API maps to status codes and pages
  map to their own behaviour — a non-member opening a group gets a 404.
- **Repositories return domain types** (`src/server/domain/types.ts`), never
  database rows, and save each aggregate atomically — an expense and its
  splits are written together or not at all.
- **`store.transaction()` is the unit of work.** Writes that must land
  together — an expense plus its activity-log entry, a member's removal plus
  the balance check that allowed it — run inside one transaction.

**Moving to Postgres** (or Supabase) means writing
`src/server/repositories/postgres/` against the same interfaces and changing
the two lines in `src/server/index.ts` that build the store. Services, routes,
pages and the service tests stay as they are.

**The one deliberate exception** is Auth.js's own adapter in `src/lib/auth.ts`,
which talks to Drizzle directly: it is a repository that Auth.js defines for
its own tables. Our code — including the password check at sign-in — goes
through `services`.

### Why the SQLite store has a lock

better-sqlite3 is synchronous and refuses async transaction callbacks, but the
repository contract is async so that a network database can satisfy it. The
SQLite store therefore opens transactions itself with `BEGIN`/`COMMIT` and
awaits the work in between — and since one connection serves every request,
another request's query could otherwise run mid-transaction and read rows that
are later rolled back. A lock per connection makes everything take its turn.
Using the outer store inside a transaction (which would deadlock on that lock)
is rejected with an explanation instead. The store tests prove both: with the
lock removed, they fail with a dirty read.

## Project layout

```
src/
  app/
    api/              route handlers (the backend)
    dashboard/        your groups and balances
    groups/[groupId]/ group detail
    invite/[token]/   invite landing page
    login/, register/
    icon.svg          the monkey, as the browser tab icon
  components/
    expense-form.tsx  one form, used for both adding and editing
    expense-list.tsx  expense rows, split detail, edit and delete
    monkey-logo.tsx   the mascot
    ...               other forms and lists
  server/
    index.ts          composition root: picks the store, builds `services`
    domain/
      types.ts        entities and inputs — plain TypeScript, no Drizzle
      errors.ts       DomainError and its kinds
    repositories/
      types.ts        repository interfaces and the DataStore unit of work
      sqlite/         the SQLite implementation, one file per repository,
                      plus store.ts (transactions, lock, misuse guards)
    services/         users, groups, expenses, settlements, invites, activity
    testing.ts        in-memory test store built from the real migrations
  db/
    schema.ts         Drizzle schema — the single source of truth
    index.ts          database connection (used only by the composition root
                      and the Auth.js adapter)
  lib/
    api.ts            HTTP glue: session, JSON body, domain error → status
    auth.ts           Auth.js setup (adapter + providers)
    auth.config.ts    edge-safe base config used by the proxy
    money.ts          cent arithmetic and splitting
    splits.ts         turning a split mode into per-person amounts
    balances.ts       net balances and debt simplification
    validators.ts     zod schemas for request bodies
    format.ts         fixed-locale dates (avoids hydration mismatches)
  proxy.ts            route protection (Next 16 proxy convention)
drizzle/              generated SQL migrations
scripts/              migrate, seed, reset
tests/e2e/            Playwright specs
```

## Things worth knowing

- **One currency per group.** A group's amounts are all in its own currency;
  the dashboard keeps different currencies in separate totals rather than
  adding them together. The owner can switch a group's currency under **Group
  settings** — amounts are relabelled, not converted, and the form says so
  before you save. Only two-decimal currencies are offered: a zero-decimal one
  such as JPY would display rounded shares that no longer add up.
- **Deleting a group is irreversible and affects everyone in it.** The control
  lives under **Group settings → Danger zone**, is owner-only, says how many
  members and expenses will go, and stays disabled until you type the group's
  name exactly. Deleting cascades to expenses, splits, payments, invites and
  the activity log.
- **You cannot leave a group while your balance is not zero.** Settle up first.
  If the last owner leaves, the longest-standing member is promoted so a group
  is never left without one.
- **Invites expire** (14 days by default) and can be revoked. An invite with an
  email address can only be accepted by that address; one without is usable by
  anyone holding the link.
- **`better-sqlite3` is a native module.** It is marked as a server external
  package so Next does not try to bundle it.
