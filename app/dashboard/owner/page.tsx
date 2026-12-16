"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangleIcon,
  CalendarDaysIcon,
  CheckCircle2Icon,
  CircleCheckIcon,
  ClockIcon,
  DollarSignIcon,
  PackageIcon,
  TrendingUpIcon,
  XCircleIcon,
  type LucideIcon,
} from "lucide-react";
import { cn } from "cn";

import { useSession } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { productId, type Product } from "@/lib/api/product";
import type { Rental } from "@/lib/api/rental";
import {
  loadDashboardData,
  peekDashboardData,
  type DashboardData,
} from "@/lib/dashboard-data";
import { ownedProducts, ownedRentals, toText } from "@/lib/owner-scope";

// better-auth's client session type collapses to `never` in this repo, so the
// shape is narrowed here (same workaround as DashboardSidber.tsx).
type SessionUser = {
  id?: string;
  email?: string;
  role?: string;
};

type Metric = "revenue" | "bookings";

type MonthPoint = {
  key: string;
  label: string;
  revenue: number;
  bookings: number;
};

type Overview = {
  listed: number;
  completedRentals: number;
  earnings: number;
  bookings: number;
  pendingBookings: number;
  approved: number;
  pendingListings: number;
  rejected: number;
  inStock: number;
  months: MonthPoint[];
  recentRentals: Rental[];
  recentProducts: Product[];
};

/** How many months of history the chart shows. */
const MONTH_WINDOW = 6;

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}`;
}

/** `YYYY-MM-DD` is read as local time so bookings don't shift a month. */
function parseDate(value?: string): Date | null {
  const text = toText(value);
  if (!text) return null;

  const date = /^\d{4}-\d{2}-\d{2}$/.test(text)
    ? new Date(`${text}T00:00:00`)
    : new Date(text);

  return Number.isNaN(date.getTime()) ? null : date;
}

function timeOf(value?: string): number {
  return parseDate(value)?.getTime() ?? 0;
}

function lastMonthKeys(): { key: string; label: string }[] {
  const now = new Date();

  return Array.from({ length: MONTH_WINDOW }, (_, index) => {
    const date = new Date(
      now.getFullYear(),
      now.getMonth() - (MONTH_WINDOW - 1 - index),
      1,
    );

    return {
      key: monthKey(date),
      label: date.toLocaleString(undefined, { month: "short" }),
    };
  });
}

/**
 * Rounds the axis top up to a value divisible into four steps, so a $2,840
 * peak lands on 3000 (750 per gridline) like the reference design.
 */
const NICE_STEPS = [1, 2, 2.5, 5, 7.5, 10];

function niceMax(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 4;

  const raw = value / 4;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step =
    NICE_STEPS.find((candidate) => candidate >= raw / magnitude) ?? 10;

  return step * magnitude * 4;
}

function buildOverview(
  products: Product[],
  rentals: Rental[],
  user: SessionUser,
): Overview {
  const owned = ownedProducts(products, user);
  const mine = ownedRentals(rentals, user, owned);

  const statusOf = (product: Product) => toText(product.status).toLowerCase();
  const approved = owned.filter((p) => statusOf(p) === "approved").length;
  const rejected = owned.filter((p) => statusOf(p) === "rejected").length;

  const buckets = new Map<string, MonthPoint>(
    lastMonthKeys().map((month) => [
      month.key,
      { ...month, revenue: 0, bookings: 0 },
    ]),
  );

  for (const rental of mine) {
    const date = parseDate(rental.startDate) ?? parseDate(rental.createdAt);
    const bucket = date ? buckets.get(monthKey(date)) : undefined;
    if (!bucket) continue;

    bucket.bookings += 1;
    if (rental.paymentStatus === "paid") bucket.revenue += rental.total;
  }

  return {
    listed: owned.length,
    completedRentals: mine.filter((r) => r.status === "completed").length,
    earnings: mine
      .filter((r) => r.paymentStatus === "paid")
      .reduce((sum, r) => sum + r.total, 0),
    bookings: mine.length,
    pendingBookings: mine.filter((r) => r.status === "pending").length,

    approved,
    rejected,
    // Unknown/missing statuses count as pending, same as the My Equipment table.
    pendingListings: Math.max(0, owned.length - approved - rejected),
    inStock: owned.filter((p) => Number(p.quantity) > 0).length,

    months: [...buckets.values()],
    recentRentals: [...mine]
      .sort((a, b) => timeOf(b.createdAt) - timeOf(a.createdAt))
      .slice(0, 5),
    recentProducts: [...owned]
      .sort((a, b) => timeOf(b.createdAt) - timeOf(a.createdAt))
      .slice(0, 5),
  };
}

function StatTile({
  icon: Icon,
  iconClass,
  label,
  value,
  hint,
  hintClass,
  hintIcon: HintIcon,
}: {
  icon: LucideIcon;
  iconClass: string;
  label: string;
  value: string;
  hint: string;
  hintClass: string;
  hintIcon?: LucideIcon;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center gap-2">
        <Icon className={cn("size-4 shrink-0", iconClass)} />
        <span className="truncate text-xs font-medium text-muted-foreground">
          {label}
        </span>
      </div>
      <div className="mt-3 flex items-end justify-between gap-2">
        <span className="text-3xl leading-none font-bold text-foreground">
          {value}
        </span>
        <span
          className={cn(
            "flex shrink-0 items-center gap-1 text-xs font-medium",
            hintClass,
          )}
        >
          {HintIcon ? <HintIcon className="size-3.5" /> : null}
          {hint}
        </span>
      </div>
    </div>
  );
}

const chipTones = {
  green:
    "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-400",
  amber:
    "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-400",
  red: "border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400",
  blue: "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-400",
} as const;

type ChipTone = keyof typeof chipTones;

function StatusChip({
  icon: Icon,
  label,
  count,
  tone,
}: {
  icon: LucideIcon;
  label: string;
  count: string;
  tone: ChipTone;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5",
        chipTones[tone],
      )}
    >
      <span className="flex min-w-0 items-center gap-2 text-xs font-medium">
        <Icon className="size-4 shrink-0" />
        <span className="truncate">{label}</span>
      </span>
      <span className="text-sm font-bold">{count}</span>
    </div>
  );
}

function RevenueChart({
  points,
  metric,
}: {
  points: MonthPoint[];
  metric: Metric;
}) {
  if (points.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border px-6 py-14 text-center">
        <p className="font-medium text-foreground">Nothing to chart yet</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {metric === "revenue"
            ? "Paid bookings will show up here as monthly revenue."
            : "Bookings will show up here month by month."}
        </p>
      </div>
    );
  }

  const peak = Math.max(...points.map((point) => point[metric]));
  const max = niceMax(peak);
  const ticks = [max, max * 0.75, max * 0.5, max * 0.25, 0];

  return (
    <div className="flex gap-3">
      {/* Y axis — labels sit on their gridlines. */}
      <div className="relative h-[200px] w-9 shrink-0">
        {ticks.map((tick, index) => (
          <span
            key={tick}
            className="absolute right-0 -translate-y-1/2 text-[10px] text-muted-foreground"
            style={{ top: `${(index / (ticks.length - 1)) * 100}%` }}
          >
            {tick.toLocaleString()}
          </span>
        ))}
      </div>

      <div className="min-w-0 flex-1">
        <div className="relative h-[200px]">
          <div className="absolute inset-0 flex flex-col justify-between">
            {ticks.map((tick) => (
              <div key={tick} className="border-t border-border/70" />
            ))}
          </div>

          <div className="absolute inset-0 flex items-end gap-4 px-1">
            {points.map((point) => {
              const value = point[metric];
              const height = max > 0 ? (value / max) * 100 : 0;

              return (
                <div
                  key={point.key}
                  className="flex h-full min-w-0 flex-1 items-end"
                >
                  <div
                    className="w-full rounded-t-md bg-[#1a5c24]"
                    style={{
                      height: `${value > 0 ? Math.max(height, 3) : 0}%`,
                    }}
                    title={`${point.label}: ${
                      metric === "revenue"
                        ? `$${value.toLocaleString()}`
                        : value.toLocaleString()
                    }`}
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* Same flex sizing as the bars, so labels line up with them. */}
        <div className="mt-2 flex gap-4 px-1">
          {points.map((point) => (
            <span
              key={point.key}
              className="flex-1 text-center text-[10px] text-muted-foreground"
            >
              {point.label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

const listingStatusStyles: Record<string, string> = {
  approved:
    "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400",
  pending:
    "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400",
  rejected: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-400",
};

const rentalStatusStyles: Record<string, string> = {
  pending:
    "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400",
  confirmed: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-400",
  completed:
    "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400",
  cancelled: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-400",
};

function StatusBadge({
  status,
  styles,
}: {
  status: string;
  styles: Record<string, string>;
}) {
  const key = status.toLowerCase();

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-[11px] font-medium",
        styles[key] ?? "bg-muted text-muted-foreground",
      )}
    >
      {status}
    </span>
  );
}

function EmptyRow({ message }: { message: string }) {
  return (
    <li className="py-8 text-center text-sm text-muted-foreground">
      {message}
    </li>
  );
}

/** A grey block that mirrors the shape of the real content behind it. */
function Pulse({ className }: { className: string }) {
  return <div className={cn("animate-pulse rounded bg-muted", className)} />;
}

/**
 * Layout-shaped placeholder for the first load. The hero above it is static,
 * so the page reads as "here is your dashboard, numbers incoming" instead of
 * stalling on a single centred spinner.
 */
function DashboardSkeleton() {
  return (
    <div role="status" aria-busy="true" className="space-y-4">
      <span className="sr-only">Loading your dashboard…</span>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((tile) => (
          <div
            key={tile}
            className="rounded-xl border border-border bg-card p-4"
          >
            <div className="flex items-center gap-2">
              <Pulse className="size-4" />
              <Pulse className="h-3 w-24" />
            </div>
            <Pulse className="mt-3 h-7 w-20" />
          </div>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((chip) => (
          <div
            key={chip}
            className="rounded-lg border border-border px-3 py-2.5"
          >
            <Pulse className="h-4 w-28" />
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-border bg-card p-5">
        <Pulse className="h-4 w-48" />
        <Pulse className="mt-4 h-[200px] w-full rounded-md" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {[0, 1].map((card) => (
          <div
            key={card}
            className="rounded-xl border border-border bg-card p-5"
          >
            <Pulse className="h-4 w-32" />
            <div className="mt-4 space-y-3">
              {[0, 1, 2, 3].map((row) => (
                <div key={row} className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <Pulse className="h-3.5 w-32" />
                    <Pulse className="mt-1.5 h-3 w-24" />
                  </div>
                  <Pulse className="h-5 w-14 shrink-0" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const OwnerOverviewPage = () => {
  const { data: sessionData, isPending } = useSession();
  const session = sessionData as { user?: SessionUser } | null;
  const user = session?.user;
  const userId = user?.id;
  const userEmail = user?.email;

  // Start from the last bundle we fetched, so a revisit paints instantly
  // while the effect below revalidates it in the background.
  const [data, setData] = useState<DashboardData | null>(() =>
    peekDashboardData(),
  );
  const [error, setError] = useState<string | null>(null);
  const [metric, setMetric] = useState<Metric>("revenue");

  // Fetch on mount rather than after the session resolves: the network and
  // auth round-trips then overlap instead of running one after the other.
  useEffect(() => {
    let cancelled = false;

    const fetchData = async () => {
      try {
        const bundle = await loadDashboardData();

        if (!cancelled) {
          setData(bundle);
          setError(null);
        }
      } catch {
        if (!cancelled) {
          setError("We couldn't load your dashboard. Please try again.");
        }
      }
    };

    fetchData();

    return () => {
      cancelled = true;
    };
  }, []);

  // Scoping happens here instead of inside the fetch, so the numbers appear
  // as soon as the session lands — even if the data arrived first.
  const overview = useMemo(() => {
    if (!data || (!userId && !userEmail)) return null;

    return buildOverview(data.products, data.rentals, {
      id: userId,
      email: userEmail,
    });
  }, [data, userId, userEmail]);

  const signedOut = !isPending && !userId && !userEmail;
  const loading = !signedOut && !error && overview === null;

  const chartPoints = useMemo(
    () => (overview?.months ?? []).filter((point) => point[metric] > 0),
    [overview, metric],
  );

  // Content only renders once there is an overview, so these never fall back
  // to "—" on a warm cache.
  const display = (value: number) => (overview ? value.toLocaleString() : "…");

  const money = (value: number) =>
    overview ? `$${value.toLocaleString()}` : "…";

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-800 sm:text-sm dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
        <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
        <p>
          <span className="font-semibold">Demo Owner Account:</span> You are
          exploring the owner panel in Read-Only mode. All equipment statistics
          and rental records are visible. Data modifications are disabled.
        </p>
      </div>

      <section className="rounded-2xl bg-[#4f46e5] px-6 py-7 sm:px-8">
        <p className="text-[11px] font-semibold tracking-[0.15em] text-[#21e53b] uppercase">
          Owner Dashboard
        </p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Manage Your Equipment &amp; Rentals
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-white/70">
          Monitor listings, review rental bookings, and track your monthly
          earnings.
        </p>
      </section>

      {loading ? (
        <DashboardSkeleton />
      ) : signedOut ? (
        <div className="rounded-xl border border-dashed border-border px-6 py-14 text-center">
          <p className="font-medium text-foreground">
            Sign in to see your owner dashboard
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            Your listings, bookings, and earnings appear here once you&apos;re
            logged in.
          </p>
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-xl border border-dashed border-border px-6 py-14 text-center"
        >
          <p className="font-medium text-foreground">Something went wrong</p>
          <p className="mt-1 text-sm text-muted-foreground">{error}</p>
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile
              icon={PackageIcon}
              iconClass="text-orange-500"
              label="Listed Equipment"
              value={display(overview?.listed ?? 0)}
              hint="Active"
              hintClass="text-emerald-600 dark:text-emerald-400"
              hintIcon={TrendingUpIcon}
            />
            <StatTile
              icon={CheckCircle2Icon}
              iconClass="text-emerald-500"
              label="Completed Rentals"
              value={display(overview?.completedRentals ?? 0)}
              hint="Fulfilled"
              hintClass="text-emerald-600 dark:text-emerald-400"
            />
            <StatTile
              icon={DollarSignIcon}
              iconClass="text-emerald-500"
              label="Total Earnings"
              value={money(overview?.earnings ?? 0)}
              hint="Paid out"
              hintClass="text-emerald-600 dark:text-emerald-400"
            />
            <StatTile
              icon={CalendarDaysIcon}
              iconClass="text-amber-600"
              label="Total Bookings"
              value={display(overview?.bookings ?? 0)}
              hint={overview ? `${overview.pendingBookings} Pending` : "…"}
              hintClass="text-amber-600 dark:text-amber-400"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatusChip
              icon={CircleCheckIcon}
              label="Approved Listings"
              count={display(overview?.approved ?? 0)}
              tone="green"
            />
            <StatusChip
              icon={ClockIcon}
              label="Pending Approvals"
              count={display(overview?.pendingListings ?? 0)}
              tone="amber"
            />
            <StatusChip
              icon={XCircleIcon}
              label="Rejected Listings"
              count={display(overview?.rejected ?? 0)}
              tone="red"
            />
            <StatusChip
              icon={PackageIcon}
              label="In-Stock / Available"
              count={display(overview?.inStock ?? 0)}
              tone="blue"
            />
          </div>

          <Card className="[--card-spacing:--spacing(5)]">
            <CardHeader>
              <CardTitle className="text-sm font-semibold">
                {metric === "revenue"
                  ? "Monthly Revenue Performance"
                  : "Monthly Booking Performance"}
              </CardTitle>
              <CardAction>
                <Select
                  value={metric}
                  onValueChange={(value) => setMetric(value ?? "revenue")}
                >
                  <SelectTrigger size="sm">
                    <SelectValue>
                      {(value: Metric | null) =>
                        value === "bookings" ? "Bookings" : "Owner Earnings"
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="revenue">Owner Earnings</SelectItem>
                    <SelectItem value="bookings">Bookings</SelectItem>
                  </SelectContent>
                </Select>
              </CardAction>
            </CardHeader>
            <CardContent>
              <RevenueChart points={chartPoints} metric={metric} />
            </CardContent>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="[--card-spacing:--spacing(5)]">
              <CardHeader>
                <CardTitle className="text-sm font-semibold">
                  Recent bookings
                </CardTitle>
                <CardAction>
                  <Button
                    variant="outline"
                    size="sm"
                    render={<Link href="/dashboard/owner/rantal" />}
                  >
                    View all
                  </Button>
                </CardAction>
              </CardHeader>
              <CardContent>
                <ul className="divide-y divide-border">
                  {(overview?.recentRentals ?? []).length === 0 ? (
                    <EmptyRow message="No bookings yet." />
                  ) : (
                    (overview?.recentRentals ?? []).map((rental, index) => (
                      <li
                        key={rental._id ?? rental.id ?? `rental-${index}`}
                        className="flex items-center justify-between gap-3 py-3"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">
                            {rental.customerName}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {rental.productName}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-3">
                          <span className="text-sm font-medium text-foreground">
                            ${rental.total.toLocaleString()}
                          </span>
                          <StatusBadge
                            status={rental.status}
                            styles={rentalStatusStyles}
                          />
                        </div>
                      </li>
                    ))
                  )}
                </ul>
              </CardContent>
            </Card>

            <Card className="[--card-spacing:--spacing(5)]">
              <CardHeader>
                <CardTitle className="text-sm font-semibold">
                  Recent listings
                </CardTitle>
                <CardAction>
                  <Button
                    variant="outline"
                    size="sm"
                    render={<Link href="/dashboard/owner/my-equipment" />}
                  >
                    View all
                  </Button>
                </CardAction>
              </CardHeader>
              <CardContent>
                <ul className="divide-y divide-border">
                  {(overview?.recentProducts ?? []).length === 0 ? (
                    <EmptyRow message="No listings yet." />
                  ) : (
                    (overview?.recentProducts ?? []).map((product, index) => (
                      <li
                        key={productId(product) || `product-${index}`}
                        className="flex items-center justify-between gap-3 py-3"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">
                            {product.name}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {product.category}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-3">
                          <span className="text-sm font-medium text-foreground">
                            ${Number(product.price ?? 0).toLocaleString()}
                          </span>
                          <StatusBadge
                            status={toText(product.status) || "Pending"}
                            styles={listingStatusStyles}
                          />
                        </div>
                      </li>
                    ))
                  )}
                </ul>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
};

export default OwnerOverviewPage;
