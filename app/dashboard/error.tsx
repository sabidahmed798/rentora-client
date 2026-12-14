"use client";

import Link from "next/link";
import { AlertTriangleIcon, RotateCcwIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

/**
 * Error boundary for everything under /dashboard. Rendered inside the
 * dashboard layout (sidebar intact) whenever a route segment throws.
 *
 * `error.message` is only surfaced in development — in production it can leak
 * internals, so the built page shows a generic line plus the digest.
 */
export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const isDev = process.env.NODE_ENV !== "production";
  const detail = isDev ? error.message : "An unexpected error occurred.";

  return (
    <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
      <div
        role="alert"
        className="rounded-2xl border border-dashed border-border px-6 py-16 text-center"
      >
        <AlertTriangleIcon
          aria-hidden
          className="mx-auto size-7 text-destructive/80"
        />

        <h1 className="mt-4 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
          Something went wrong
        </h1>

        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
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
          <Button variant="outline" render={<Link href="/dashboard" />}>
            Back to dashboard
          </Button>
        </div>
      </div>
    </div>
  );
}
