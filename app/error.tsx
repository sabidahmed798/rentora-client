"use client";

import Link from "next/link";
import { AlertTriangleIcon, RotateCcwIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

/**
 * Root error boundary — catches anything thrown by a route outside
 * /dashboard (the dashboard has its own, which keeps the sidebar rendered).
 * Rendered inside the root layout, so Navbar and Footer stay in place.
 *
 * `error.message` is only surfaced in development — in production it can leak
 * internals, so the built page shows a generic line plus the digest.
 */
export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const isDev = process.env.NODE_ENV !== "production";
  const detail = isDev ? error.message : "An unexpected error occurred.";

  return (
    <section className="bg-background">
      <div className="mx-auto max-w-3xl px-4 py-20 text-center sm:px-6">
        <div
          role="alert"
          className="rounded-2xl border border-dashed border-border px-6 py-16"
        >
          <AlertTriangleIcon
            aria-hidden
            className="mx-auto size-7 text-destructive/80"
          />

          <h1 className="mt-4 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Something went wrong
          </h1>

          <p className="mx-auto mt-3 max-w-md text-sm text-muted-foreground">
            {detail}
          </p>

          {isDev && error.digest ? (
            <p className="mt-2 font-mono text-xs text-muted-foreground/70">
              digest: {error.digest}
            </p>
          ) : null}

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Button onClick={reset}>
              <RotateCcwIcon aria-hidden className="size-4" />
              Try again
            </Button>
            <Button variant="outline" render={<Link href="/" />}>
              Back to home
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
