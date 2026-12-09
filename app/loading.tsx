import React from "react";

const Loading = () => {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#f8fafc] px-5 py-12">
      {/* Loading Spinner */}
      <div className="mb-9 flex flex-col items-center">
        <div className="h-12 w-12 animate-spin rounded-full border-[3px] border-indigo-100 border-t-indigo-700" />

        <p className="mt-4 animate-pulse text-xs font-medium text-slate-500">
          Loading equipment...
        </p>
      </div>

      {/* Skeleton Cards */}
      <div className="grid w-full max-w-[820px] grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <div
            key={index}
            className="rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm transition-shadow"
          >
            {/* Image Skeleton */}
            <div className="relative h-32 w-full overflow-hidden rounded-xl bg-slate-200">
              <div className="absolute inset-0 animate-pulse bg-gradient-to-r from-slate-200 via-slate-100 to-slate-200" />
            </div>

            {/* Title Skeleton */}
            <div className="mt-3 h-3 w-3/5 animate-pulse rounded-full bg-slate-200" />

            {/* Description Skeleton */}
            <div className="mt-2 h-2.5 w-2/5 animate-pulse rounded-full bg-slate-100" />
          </div>
        ))}
      </div>
    </main>
  );
};

export default Loading;
