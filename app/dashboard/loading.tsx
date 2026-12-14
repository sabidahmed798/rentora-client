import React from "react";

/**
 * Route-level loading boundary for everything under /dashboard — shown while
 * a dashboard page's payload streams in. The tables inside those pages keep
 * their own in-page spinners too, because their data is fetched on the client
 * (after this boundary has already resolved).
 */
const DashboardLoading = () => {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-5 py-12">
      {/* Loading Spinner */}
      <div className="flex flex-col items-center">
        <div className="h-12 w-12 animate-spin rounded-full border-[3px] border-primary/20 border-t-primary" />

        <p className="mt-4 animate-pulse text-xs font-medium text-muted-foreground">
          Loading dashboard...
        </p>
      </div>

      {/* Skeleton Rows — the shape of the tables these pages render */}
      <div className="mt-10 w-full max-w-3xl space-y-3">
        {Array.from({ length: 5 }).map((_, index) => (
          <div
            key={index}
            className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3"
          >
            <div className="h-9 w-9 shrink-0 animate-pulse rounded-full bg-muted" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="h-3 w-2/5 animate-pulse rounded-full bg-muted" />
              <div className="h-2.5 w-1/4 animate-pulse rounded-full bg-muted" />
            </div>
            <div className="h-6 w-20 shrink-0 animate-pulse rounded-full bg-muted" />
          </div>
        ))}
      </div>
    </div>
  );
};

export default DashboardLoading;
