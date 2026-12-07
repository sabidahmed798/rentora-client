# AGENTS.md — rentora-client

Single Next.js 16 (App Router) app, React 19, TypeScript, Tailwind v4. Not a monorepo; no workspace config. This repo is the **client only** — the backend is a separate service expected at `http://localhost:5000`.

## Commands

- `npm run dev` / `npm run build` / `npm run start` — standard Next.js.
- `npm run typecheck` — `tsc --noEmit`. The reliable verification step; it passes. Note `strict: false` in `tsconfig.json`, so a green typecheck is a weak guarantee — don't cite it as proof the code is type-safe.
- `npm run lint` — **fails**: no `eslint.config.*` exists anywhere and ESLint 9 requires one (`eslint-config-next` is installed but unwired). Don't claim lint passes unless you added a config.
- `npm run format` — `prettier --write "**/*.{ts,tsx}"`. No Prettier config, so `prettier-plugin-tailwindcss` isn't loaded (no class sorting), and the codebase isn't consistently Prettier-formatted (several files omit semicolons). A repo-wide run rewrites many untouched files — avoid it; match the style of the file you're editing instead.
- **No tests** — no test script, runner, or fixtures. Don't invent test commands.
- shadcn CLI works: `npx shadcn@latest add <component> --yes` (uses `components.json`, style `base-nova`). Prefer it over hand-writing primitives.
- `npm run build` rewrites the tracked `next-env.d.ts` (it flips between `.next/dev/types` and `.next/types` depending on whether dev or build ran last). Ignore that churn unless you mean to commit it.

## Architecture

- Paths: `app/` routes (route group `(auth)` for login/register), `components/` shared UI (primitives in `components/ui/`), `lib/` data + auth layer. `hooks/` contains only `.gitkeep` — don't import from it.
- Import alias `@/*` → repo root (`@/lib/auth`, `@/components/ui/button`). The sidebar file is `app/components/DashboardSidber.tsx` — **misspelled as it currently stands**; don't "fix" the name without updating every import.
- Root `app/layout.tsx` wraps **every** route in `Navbar` + `Footer` (dashboard pages included) and mounts `ThemeProvider`. `Toaster` is only mounted in `app/dashboard/layout.tsx`, so `toast.add(...)` renders nothing outside `/dashboard`.
- Data access:
  - `lib/api/product.ts` — reads (`getproduct`, `getproductById`, plus `buildProductQuery` for server-side filter/sort params) against `NEXT_PUBLIC_API_BASE_URL`, falling back to `http://localhost:5000`. The backend must be running separately to see data.
  - `lib/actions/*.ts` — mutations, plain async functions (no `"use server"` directives anywhere). `createproduct` exists but is currently unused.
  - Export names are oddly lowercase (`getproduct`, `createproduct`, `deleteproduct`) — imports depend on this casing; don't "fix" it.
  - **Exception:** `components/add-equipment-form.tsx` hardcodes `http://localhost:5000` instead of using the env var.
- Auth is **better-auth** with a MongoDB adapter:
  - Server: `lib/auth.ts` (`emailAndPassword`, Google `socialProviders`, `role` custom user field: `customer` | `owner` | `admin`).
  - Client: `lib/auth-client.ts` (`useSession`, `signIn`, `signUp`, `signOut`).
  - HTTP handler: `app/api/auth/[...all]/route.ts` — never duplicate this route.
  - Only `app/dashboard/page.tsx` checks a session and redirects to `/login`. **No other dashboard route checks auth** — `dashboard/owner/*`, `dashboard/admin/*`, `dashboard/customer/*` render for anyone. Role-based nav rendering is client-side in `app/components/DashboardSidber.tsx`. There is **no `middleware.ts`**.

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
- Homepage is `app/page.tsx` → renders `Banner`, `WhyChoose`, `RecentlyAdded`, `HowItWorks`, `Testimonials` inside the root layout's `Navbar`/`Footer`.
- Commits are short, informal, lowercase summaries (see `git log`); no CI workflows exist in this repo.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
