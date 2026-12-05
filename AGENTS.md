# AGENTS.md — rentora-client

Single Next.js 16 (App Router) app, React 19, TypeScript, Tailwind v4. Not a monorepo; no workspace config. This repo is the **client only** — the actual backend is a separate service.

## Commands

- `npm run dev` / `npm run build` / `npm run start` — standard Next.js.
- `npm run typecheck` — `tsc --noEmit`. This is the reliable verification step; it currently passes.
- `npm run lint` — **currently fails**: there is no `eslint.config.*` file anywhere, and ESLint 9 requires one. Do not assume lint passes, and do not claim you fixed lint unless you added a config.
- `npm run format` — `prettier --write "**/*.{ts,tsx}"`. There is no Prettier config, so `prettier-plugin-tailwindcss` (installed) is **not** loaded — class sorting does not happen. Add a config (`.prettierrc` with `plugins: ["prettier-plugin-tailwindcss"]`) if you want it.
- **There are no tests** — no test script, runner, or fixtures. Don't invent test commands.
- shadcn CLI works: `npx shadcn@latest add <component> --yes` (uses `components.json`, style `base-nova`). Prefer this over hand-writing primitives.

## Architecture

- Paths: `app/` routes (route group `(auth)` for login/register), `components/` shared UI (shadcn-style primitives in `components/ui/`), `lib/` data + auth layer. `hooks/` exists but is **empty** (only `.gitkeep`) — don't import from it.
- Import alias `@/*` → repo root (`@/lib/auth`, `@/components/ui/button`, `@/app/components/DashboardSidber` — note the sidebar file's **misspelled** name; don't "fix" it without updating every import).
- Data access lives in two places:
  - `lib/api/*.ts` — plain `fetch` reads against `NEXT_PUBLIC_API_BASE_URL` (falls back to `http://localhost:5000`; the backend must be running separately to see data).
  - `lib/actions/*.ts` — mutation helpers, plain async functions (no `"use server"` directives anywhere in the repo).
  - **Exception:** `components/add-equipment-form.tsx` hardcodes `http://localhost:5000` instead of using the env var.
- Auth is **better-auth** with a MongoDB adapter:
  - Server: `lib/auth.ts` (config, `emailAndPassword` + Google social login, `role` custom user field: `customer` | `owner` | `admin`).
  - Client: `lib/auth-client.ts` (`useSession`, `signIn`, `signUp`, `signOut`).
  - HTTP handler: `app/api/auth/[...all]/route.ts` — never duplicate this route.
  - Dashboard: only `app/dashboard/page.tsx` does a session check and redirects to `/login`. **No other dashboard route checks auth** — `dashboard/owner/*`, `dashboard/admin/*`, `dashboard/customer/*` render for anyone. Role-based nav rendering is client-side in `app/components/DashboardSidber.tsx`. There is **no `middleware.ts`**.

## Environment gotchas (verify before changing)

`.env` (gitignored, no `.env.example` exists). Keys present:

- `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`
- `BETTETR_AUTH_DB_URL` — **typo is intentional/real**: both `.env` and `lib/auth.ts` use this misspelled name. "Fixing" the spelling in one place breaks DB connection.
- `NEXT_PUBLIC_API_BASE_URL` — backend API origin.
- `lib/auth-client.ts` reads `NEXT_PUBLIC_BETTER_AUTH_URL`, which is **not** set in `.env` (only `BETTER_AUTH_URL` is), so the client falls back to same-origin. Keep this mismatch in mind if auth calls go to the wrong place.
- `lib/auth.ts` also reads `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`, which are **not** in `.env` — Google social login will fail until they're added.

## Conventions worth keeping

- Styling: Tailwind v4 configured purely via `@import "tailwindcss"` + `@theme` in `app/globals.css` (no `tailwind.config.js`). Dark mode via `next-themes` + the `.dark` class (`@custom-variant dark`).
- UI primitives come from shadcn (`components/ui/`) using Base UI (`@base-ui/react`); extend those rather than hand-rolling variants. Use `class-variance-authority` for variants.
- `cn` is imported from the **`cn` package directly** (`import { cn } from "cn"`) in nearly all files; `lib/utils.ts` only re-exports it. Either works — match whichever file you're editing.
- Homepage is `app/page.tsx` → renders `components/banner.tsx` + `components/why-choose.tsx` inside the root layout's `Navbar`/`Footer`.
- Commits are short, informal, lowercase summaries (see `git log`); no CI workflows exist in this repo.
