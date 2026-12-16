# AGENTS.md — rentora-client

Single Next.js 16 (App Router) app, React 19, TypeScript, Tailwind v4. Not a monorepo; no workspace config. This repo is the **client only** — the backend is a separate service expected at `http://localhost:5000`.

## Commands

- `npm run dev` / `npm run build` / `npm run start` — standard Next.js.
- `npm run typecheck` — `tsc --noEmit`. The reliable verification step; it passes. Note `strict: false` in `tsconfig.json`, so a green typecheck is a weak guarantee — don't cite it as proof the code is type-safe.
- `npm run lint` — passes (exit 0): `eslint.config.mjs` wires `eslint-config-next` (core-web-vitals + typescript) for ESLint 9. Remaining output is warnings only (`@next/next/no-img-element` on the many raw `<img>` tags — converting to `next/image` would need remotePatterns config for backend-hosted/user URLs, so it hasn't been done). New errors are real; don't silence rules to dodge them (one justified inline disable exists in `components/ui/sidebar.tsx`).
- `npm run format` — `prettier --write "**/*.{ts,tsx}"`. No Prettier config, so `prettier-plugin-tailwindcss` isn't loaded (no class sorting), and the codebase isn't consistently Prettier-formatted (several files omit semicolons). A repo-wide run rewrites many untouched files — avoid it; match the style of the file you're editing instead.
- **No tests** — no test script, runner, or fixtures. Don't invent test commands.
- shadcn CLI works: `npx shadcn@latest add <component> --yes` (uses `components.json`, style `base-nova`). Prefer it over hand-writing primitives.
- `npm run build` rewrites the tracked `next-env.d.ts` (it flips between `.next/dev/types` and `.next/types` depending on whether dev or build ran last). Ignore that churn unless you mean to commit it.

## Architecture

- Paths: `app/` routes (route group `(auth)` for login/register), `components/` shared UI (primitives in `components/ui/`), `lib/` data + auth layer. `hooks/` contains only `.gitkeep` — don't import from it.
- Import alias `@/*` → repo root (`@/lib/auth`, `@/components/ui/button`). Two misspelled paths exist **as-is**: the sidebar file `app/components/DashboardSidber.tsx` and the rental page directory `app/dashboard/owner/rantal/` — don't "fix" either without updating every import.
- Root `app/layout.tsx` wraps **every** route in `Navbar` + `Footer` (dashboard pages included), mounts `ThemeProvider`, exports site-wide `metadata` (title template `%s | Rentora`), and mounts `Toaster` (Base UI toast from `@/components/ui/toast`, not sonner) — so `toast.add(...)` works on every route.
- Data access:
  - `lib/api/product.ts` — reads (`getproduct`, `getproductById`, `getfeaturedequipment`, plus `buildProductQuery` for server-side filter/sort params) against `NEXT_PUBLIC_API_BASE_URL`, falling back to `http://localhost:5000`. The backend must be running separately to see data.
  - `lib/api/rental.ts` — rental reads + payload normalizers (`getRentals`, `normalizeRentals`, `rentalDays`); `lib/actions/rental.ts` — `applyRental` (used by `components/equipment-detail.tsx`) and `getRentalById`.
  - `lib/actions/*.ts` — mutations, plain async functions (no `"use server"` directives anywhere).
  - Export names in the **product** modules are oddly lowercase (`getproduct`, `deleteproduct`, `getfeaturedequipment`) — imports depend on this casing; don't "fix" it. The rental modules use normal camelCase (`applyRental`, `getRentals`). Product ids go through the one helper `productId(product)` in `lib/api/product.ts` (`_id ?? id ?? ""`) — every link, React key and favorites join must use it, or saved favorites stop matching their listings.
- Stripe checkout is committed and wired: `lib/stripe.js` (plain JS, not TS, reads `STRIPE_SECRET_KEY`), `app/api/checkout_sessions/` (origin for success/cancel URLs comes from `BETTER_AUTH_URL`, never the request's `Origin` header), `app/success/` (requires a session, shows nothing unless the checkout session's customer email matches the viewer), and `app/api/mark-paid/` — the paid-booking PATCH fires from that POST (via `components/mark-booking-paid.tsx` after mount), never during the success page's render. There is no Stripe webhook; verification re-reads the session from Stripe on every call.
- Auth is **better-auth** with a MongoDB adapter:
  - Server: `lib/auth.ts` (`emailAndPassword`, Google `socialProviders`, `role` custom user field: `customer` | `owner` | `admin`).
  - Client: `lib/auth-client.ts` (`useSession`, `signIn`, `signUp`, `signOut`).
  - HTTP handler: `app/api/auth/[...all]/route.ts` — never duplicate this route.
  - **Route protection lives in `proxy.ts`** (repo root — Next 16 renamed `middleware.ts` to `proxy.ts`; the old convention is deprecated). It requires a session for all `/dashboard/:path*` and additionally requires `role === "admin"` for `/dashboard/admin/*`, redirecting to `/login` (with a `redirect` param) or `/dashboard` respectively. `app/dashboard/page.tsx` keeps its own session check as defense in depth. Note the proxy only authenticates — each page still scopes its own data. Role-based nav rendering is client-side in `app/components/DashboardSidber.tsx`.

## Environment gotchas (verify before changing)

`.env` (gitignored, no `.env.example` exists). Keys present:

- `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`
- `BETTETR_AUTH_DB_URL` — **typo is intentional/real**: both `.env` and `lib/auth.ts` use this misspelled name. "Fixing" the spelling in one place breaks DB connection.
- `NEXT_PUBLIC_API_BASE_URL` — backend API origin. **The backend must live in the same auth environment as this client**: the JWT issued by local better-auth is verified by the backend against `GET <CLIENT_URL>/api/auth/jwks`, so pointing this at a backend from another environment (e.g. a deployed copy) silently breaks every *authenticated* call while public reads keep working — bookings fail with `Booking failed (401)` and the customer dashboard shows an error. Keep it at `http://localhost:5000` for local dev (matches `rentora-server`'s `CLIENT_URL=http://localhost:3000`), and note the local backend must be running for writes too, not just reads.
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` — present, so Google sign-in is configured.
- `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` / `STRIPE_SECRET_KEY` — present; `lib/stripe.js` reads the secret key server-side.
- `lib/auth-client.ts` reads `NEXT_PUBLIC_BETTER_AUTH_URL`, which is **not** set in `.env` (only `BETTER_AUTH_URL` is), so the client falls back to same-origin. Keep this mismatch in mind if auth calls go to the wrong place.

## Conventions worth keeping

- Styling: Tailwind v4 configured purely via `@import "tailwindcss"` + `@theme` in `app/globals.css` (no `tailwind.config.js`). Dark mode via `next-themes` + the `.dark` class (`@custom-variant dark`).
- UI primitives come from shadcn (`components/ui/`) using Base UI (`@base-ui/react`); extend those rather than hand-rolling variants. Use `class-variance-authority` for variants.
- `cn` is imported from the **`cn` package directly** (`import { cn } from "cn"`) in nearly all files; `lib/utils.ts` only re-exports it. Either works — match whichever file you're editing.
- Homepage is `app/page.tsx` → renders `Banner`, `FeaturedEquipment`, `WhyChoose`, `RecentlyAdded`, `HowItWorks`, `Testimonials` inside the root layout's `Navbar`/`Footer`.
- Commits are short, informal, lowercase summaries (see `git log`); no CI workflows exist in this repo.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
