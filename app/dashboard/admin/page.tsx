"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarDaysIcon,
  CheckCircle2Icon,
  ClockIcon,
  DollarSignIcon,
  PackageIcon,
  ShieldCheckIcon,
  TrendingUpIcon,
  UserIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react";
import { cn } from "cn";

import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { getUsers, type AppUser } from "@/lib/api/user";
import type { Product } from "@/lib/api/product";
import type { Rental } from "@/lib/api/rental";
import {
  loadDashboardData,
  peekDashboardData,
  type DashboardData,
} from "@/lib/dashboard-data";

/** The chart shows this many trailing months — the design shows the current quarter. */
const MONTH_WINDOW = 4;

type SessionUser = {
  id?: string;
  email?: string;
  role?: string;
};

type MonthPoint = {
  key: string;
  label: string;
  bookings: number;
  revenue: number;
};

type AdminOverview = {
  totalUsers: number;
  owners: number;
  renters: number;

  totalEquipment: number;
  approvedEquipment: number;
  pendingEquipment: number;

  totalBookings: number;
  confirmedBookings: number;
  pendingBookings: number;

  revenue: number;
  months: MonthPoint[];
};

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}`;
}

/** `YYYY-MM-DD` is read as local time so bookings don't shift a month. */
function parseDate(value?: string): Date | null {
  const text = String(value ?? "").trim();
  if (!text) return null;

  const date = /^\d{4}-\d{2}-\d{2}$/.test(text)
    ? new Date(`${text}T00:00:00`)
    : new Date(text);

  return Number.isNaN(date.getTime()) ? null : date;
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
 * Rounds the axis top up so a 25-booking peak lands on 28 (7 per gridline),
 * the same rounding the owner overview's chart uses.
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

/** Unknown/missing listing statuses read as pending, same as the admin table. */
function statusOf(product: Product): string {
  return String(product.status ?? "")
    .trim()
    .toLowerCase();
}

function buildOverview(
  users: AppUser[],
  products: Product[],
  rentals: Rental[],
): AdminOverview {
  const approved = products.filter(
    (product) => statusOf(product) === "approved",
  ).length;
  const rejected = products.filter(
    (product) => statusOf(product) === "rejected",
  ).length;

  const buckets = new Map<string, MonthPoint>(
    lastMonthKeys().map((month) => [
      month.key,
      { ...month, bookings: 0, revenue: 0 },
    ]),
  );

  for (const rental of rentals) {
    const date = parseDate(rental.startDate) ?? parseDate(rental.createdAt);
    const bucket = date ? buckets.get(monthKey(date)) : undefined;
    if (!bucket) continue;

    bucket.bookings += 1;
    if (rental.paymentStatus === "paid") bucket.revenue += rental.total;
  }

  return {
    totalUsers: users.length,
    owners: users.filter((user) => user.role === "owner").length,
    renters: users.filter((user) => user.role === "customer").length,

    totalEquipment: products.length,
    approvedEquipment: approved,
    // Anything neither approved nor rejected is still waiting on a moderator.
    pendingEquipment: Math.max(0, products.length - approved - rejected),

    totalBookings: rentals.length,
    confirmedBookings: rentals.filter((rental) => rental.status === "confirmed")
      .length,
    pendingBookings: rentals.filter((rental) => rental.status === "pending")
      .length,

    revenue: rentals
      .filter((rental) => rental.paymentStatus === "paid")
      .reduce((sum, rental) => sum + rental.total, 0),

    months: [...buckets.values()],
  };
}

function StatCard({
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
    <div className="rounded-xl border border-border bg-card p-4 sm:p-5">
      <div className="flex items-center gap-2">
        <Icon className={cn("size-4 shrink-0", iconClass)} />
        <span className="truncate text-sm font-medium text-muted-foreground">
          {label}
        </span>
      </div>
      <div className="mt-4 flex items-end justify-between gap-2">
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
  blue: "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-400",
  purple:
    "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-400",
  amber:
    "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-400",
  orange:
    "border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-500/30 dark:bg-orange-500/10 dark:text-orange-400",
} as const;

type ChipTone = keyof typeof chipTones;

function CountChip({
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

function BookingsChart({ points }: { points: MonthPoint[] }) {
  const peak = Math.max(0, ...points.map((point) => point.bookings));

  if (points.length === 0 || peak === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border px-6 py-14 text-center">
        <p className="font-medium text-foreground">Nothing to chart yet</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Platform bookings will show up here month by month.
        </p>
      </div>
    );
  }

  const max = niceMax(peak);
  const ticks = [max, max * 0.75, max * 0.5, max * 0.25, 0];

  return (
    <div className="flex gap-3">
      {/* Y axis — labels sit on their gridlines. */}
      <div className="relative h-[220px] w-9 shrink-0">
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
        <div className="relative h-[220px]">
          <div className="absolute inset-0 flex flex-col justify-between">
            {ticks.map((tick) => (
              <div key={tick} className="border-t border-border/70" />
            ))}
          </div>

          <div className="absolute inset-0 flex items-end gap-4 px-1">
            {points.map((point) => {
              const value = point.bookings;
              const height = max > 0 ? (value / max) * 100 : 0;

              return (
                <div
                  key={point.key}
                  className="flex h-full min-w-0 flex-1 items-end"
                >
                  <div
                    className="w-full rounded-t-md bg-[#1aba25]"
                    style={{
                      height: `${value > 0 ? Math.max(height, 3) : 0}%`,
                    }}
                    title={`${point.label}: ${value.toLocaleString()} bookings · $${point.revenue.toLocaleString()} paid`}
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

/** One of the three shortcut cards under the chart. */
function QuickAction({
  title,
  note,
  noteIcon: NoteIcon,
  noteClass,
  action,
  href,
  style,
}: {
  title: string;
  note: string;
  noteIcon?: LucideIcon;
  noteClass?: string;
  action: string;
  href: string;
  style: "solid" | "outline" | "link";
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-border bg-card p-5">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-foreground">{title}</p>
        <p
          className={cn(
            "mt-1 flex items-center gap-1.5 text-xs text-muted-foreground",
            noteClass,
          )}
        >
          {NoteIcon ? <NoteIcon className="size-3.5 shrink-0" /> : null}
          {note}
        </p>
      </div>

      <Button
        variant={style === "solid" ? "default" : "outline"}
        size="sm"
        render={<Link href={href} />}
        className={cn(
          "shrink-0 gap-1",
          style === "solid" &&
            "bg-[#2c1a10] text-white hover:bg-[#3d2417] dark:bg-[#2c1a10]",
          style === "link" &&
            "border-transparent bg-transparent text-foreground hover:bg-muted hover:text-foreground",
        )}
      >
        {action} →
      </Button>
    </div>
  );
}

/** A grey block that mirrors the shape of the real content behind it. */
function Pulse({ className }: { className: string }) {
  return <div className={cn("animate-pulse rounded bg-muted", className)} />;
}

/** Layout-shaped placeholder for the first load, under the static hero. */
function OverviewSkeleton() {
  return (
    <div role="status" aria-busy="true" className="space-y-4">
      <span className="sr-only">Loading platform analytics…</span>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((tile) => (
          <div
            key={tile}
            className="rounded-xl border border-border bg-card p-4 sm:p-5"
          >
            <div className="flex items-center gap-2">
              <Pulse className="size-4" />
              <Pulse className="h-4 w-24" />
            </div>
            <div className="mt-4 flex items-end justify-between gap-2">
              <Pulse className="h-8 w-16" />
              <Pulse className="h-3 w-20" />
            </div>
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
        <div className="flex items-center justify-between gap-3">
          <Pulse className="h-4 w-56" />
          <Pulse className="h-5 w-24" />
        </div>
        <Pulse className="mt-4 h-[220px] w-full rounded-md" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {[0, 1, 2].map((card) => (
          <div
            key={card}
            className="rounded-xl border border-border bg-card p-5"
          >
            <Pulse className="h-4 w-36" />
            <Pulse className="mt-2 h-3 w-44" />
          </div>
        ))}
      </div>
    </div>
  );
}

const AdminOverviewPage = () => {
  // better-auth's client session type collapses to `never` in this repo, so
  // the shape is narrowed here (same workaround as DashboardSidber.tsx).
  const { data: sessionData, isPending } = authClient.useSession();
  const session = sessionData as { user?: SessionUser } | null;
  const isAdmin = session?.user?.role === "admin";

  // Start from the last bundle we fetched, so a revisit paints instantly
  // while the effect below revalidates it in the background.
  const [dashboard, setDashboard] = useState<DashboardData | null>(() =>
    peekDashboardData(),
  );
  const [users, setUsers] = useState<AppUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Only fetched for an administrator — and the sidebar only shows this link
  // to one — so a customer who types the URL never pulls the whole platform.
  useEffect(() => {
    let cancelled = false;

    if (isPending || !isAdmin) return;

    const fetchOverview = async () => {
      try {
        const [bundle, accountList] = await Promise.all([
          loadDashboardData(),
          getUsers(),
        ]);

        if (!cancelled) {
          setDashboard(bundle);
          setUsers(accountList);
          setError(null);
        }
      } catch {
        if (!cancelled) {
          setError(
            "We couldn't load the platform analytics. Please try again.",
          );
        }
      }
    };

    fetchOverview();

    return () => {
      cancelled = true;
    };
  }, [isPending, isAdmin]);

  const overview = useMemo(
    () =>
      dashboard && users
        ? buildOverview(users, dashboard.products, dashboard.rentals)
        : null,
    [dashboard, users],
  );

  const loading = isPending || (isAdmin && overview === null && error === null);
  const signedOut = !isPending && !isAdmin;

  // Content only renders once there is an overview, so these never fall back
  // to "—" on a warm cache.
  const display = (value: number) => (overview ? value.toLocaleString() : "…");
  const money = (value: number) =>
    overview ? `$${value.toLocaleString()}` : "…";

  const year = new Date().getFullYear();
  const pending = overview?.pendingEquipment ?? 0;

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-4 py-6 sm:px-6 sm:py-8">
      <section className="flex flex-col gap-5 rounded-2xl bg-[rgb(41,23,206)] px-6 py-7 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.15em] text-[#0ad350] uppercase">
            <ShieldCheckIcon aria-hidden className="size-3.5 shrink-0" />
            Platform Control Center
          </p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            RentalHub Global System Analytics
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-white/70">
            Full administrative oversight over users, equipment approval queue,
            bookings, and revenue.
          </p>
        </div>

        <Button
          render={<Link href="/dashboard/admin/equipment" />}
          className="h-9 shrink-0 gap-2 rounded-full bg-[#17b324] px-4 text-white hover:bg-[#2d179c] dark:text-white"
        >
          <ClockIcon aria-hidden />
          Review Pending Approvals ({pending})
        </Button>
      </section>

      {loading ? (
        <OverviewSkeleton />
      ) : signedOut ? (
        <div className="rounded-xl border border-dashed border-border px-6 py-14 text-center">
          <ShieldCheckIcon
            aria-hidden
            className="mx-auto size-6 text-muted-foreground/70"
          />
          <p className="mt-3 font-medium text-foreground">Admins only</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Sign in with an administrator account to see platform analytics.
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
      ) : overview ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              icon={UsersIcon}
              iconClass="text-orange-500"
              label="Total Users"
              value={display(overview.totalUsers)}
              hint="Registered"
              hintClass="text-emerald-600 dark:text-emerald-400"
              hintIcon={TrendingUpIcon}
            />
            <StatCard
              icon={PackageIcon}
              iconClass="text-orange-500"
              label="Total Equipment"
              value={display(overview.totalEquipment)}
              hint={`${display(overview.approvedEquipment)} Approved`}
              hintClass="text-emerald-600 dark:text-emerald-400"
            />
            <StatCard
              icon={CalendarDaysIcon}
              iconClass="text-emerald-500"
              label="Total Bookings"
              value={display(overview.totalBookings)}
              hint={`${display(overview.confirmedBookings)} Confirmed`}
              hintClass="text-sky-600 dark:text-sky-400"
            />
            <StatCard
              icon={DollarSignIcon}
              iconClass="text-emerald-500"
              label="Total Platform Revenue"
              value={money(overview.revenue)}
              hint="All-time"
              hintClass="text-emerald-600 dark:text-emerald-400"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <CountChip
              icon={UserIcon}
              label="Total Owners"
              count={display(overview.owners)}
              tone="blue"
            />
            <CountChip
              icon={UsersIcon}
              label="Total Renters"
              count={display(overview.renters)}
              tone="purple"
            />
            <CountChip
              icon={PackageIcon}
              label="Pending Equipment"
              count={display(overview.pendingEquipment)}
              tone="amber"
            />
            <CountChip
              icon={ClockIcon}
              label="Pending Bookings"
              count={display(overview.pendingBookings)}
              tone="orange"
            />
          </div>

          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-foreground">
                Monthly Platform Bookings &amp; Velocity
              </h2>
              <span className="rounded-md border border-border bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
                {year} Overview
              </span>
            </div>
            <div className="mt-5">
              <BookingsChart points={overview.months} />
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <QuickAction
              title="Pending Equipment Queue"
              note={`${display(overview.pendingEquipment)} items waiting review`}
              action="Review"
              href="/dashboard/admin/equipment"
              style="solid"
            />
            <QuickAction
              title="Manage User Roles"
              note={`${display(overview.totalUsers)} registered accounts`}
              action="Users"
              href="/dashboard/admin/users"
              style="outline"
            />
            <QuickAction
              title="All Platform Bookings"
              note={`${display(overview.totalBookings)} bookings tracked`}
              noteIcon={CheckCircle2Icon}
              noteClass="text-emerald-600 dark:text-emerald-400"
              action="Rentals"
              href="/dashboard/admin/rentals"
              style="link"
            />
          </div>
        </>
      ) : null}
    </div>
  );
};

export default AdminOverviewPage;
