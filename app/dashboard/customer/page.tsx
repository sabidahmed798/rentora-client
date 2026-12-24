"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRightIcon,
  CalendarDaysIcon,
  CheckCircle2Icon,
  ClockIcon,
  CreditCardIcon,
  HeartIcon,
  MessageSquareIcon,
  SearchIcon,
  TrendingUpIcon,
  UserIcon,
  XCircleIcon,
  type LucideIcon,
} from "lucide-react";
import { cn } from "cn";

import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EquipmentIllustration } from "@/components/equipment-illustration";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getRentals, type Rental, type RentalStatus } from "@/lib/api/rental";
import { useFavorites } from "@/lib/favorites";

// better-auth's client session type collapses to `never` in this repo, so the
// shape is narrowed here (same workaround as DashboardSidber.tsx).
type SessionUser = {
  id?: string;
  email?: string;
  name?: string;
  role?: string;
};

type MonthPoint = {
  key: string;
  label: string;
  count: number;
};

type Overview = {
  bookings: number;
  pending: number;
  confirmed: number;
  completed: number;
  cancelled: number;
  /** Sum of the bookings the customer has already paid for. */
  spend: number;
  months: MonthPoint[];
  recent: Rental[];
};

/** Chart window offered by the "Last N months" select. */
const RANGE_OPTIONS = [3, 6, 12] as const;

const rangeLabel = (months: number) => `Last ${months} months`;

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}`;
}

/** `YYYY-MM-DD` is read as local time so bookings don't shift a month. */
function parseDate(value?: string): Date | null {
  const text = (value ?? "").trim();
  if (!text) return null;

  const date = /^\d{4}-\d{2}-\d{2}$/.test(text)
    ? new Date(`${text}T00:00:00`)
    : new Date(text);

  return Number.isNaN(date.getTime()) ? null : date;
}

/** The last `count` months, oldest first, including the current one. */
function monthWindow(count: number): { key: string; label: string }[] {
  const now = new Date();

  return Array.from({ length: count }, (_, index) => {
    const date = new Date(
      now.getFullYear(),
      now.getMonth() - (count - 1 - index),
      1,
    );

    return {
      key: monthKey(date),
      label: date.toLocaleString(undefined, { month: "short" }),
    };
  });
}

/**
 * Rounds the axis top up to a value divisible into four steps, so a peak of 3
 * lands on 4 (one booking per gridline) instead of on 3.75.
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

/** `Dec 31, 2026` from a stored ISO string; `—` when missing or unparseable. */
function formatDate(value?: string): string {
  const date = parseDate(value);
  if (!date) return "—";

  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function buildOverview(rentals: Rental[], range: number): Overview {
  const buckets = monthWindow(range).map((month) => ({
    ...month,
    count: 0,
  }));
  const byKey = new Map(buckets.map((bucket) => [bucket.key, bucket]));

  for (const rental of rentals) {
    const date = parseDate(rental.startDate) ?? parseDate(rental.createdAt);
    const bucket = date ? byKey.get(monthKey(date)) : undefined;
    if (bucket) bucket.count += 1;
  }

  return {
    bookings: rentals.length,
    pending: rentals.filter((rental) => rental.status === "pending").length,
    confirmed: rentals.filter((rental) => rental.status === "confirmed").length,
    cancelled: rentals.filter((rental) => rental.status === "cancelled").length,
    completed: rentals.filter((rental) => rental.status === "completed").length,
    spend: rentals
      .filter((rental) => rental.paymentStatus === "paid")
      .reduce((sum, rental) => sum + rental.total, 0),
    months: buckets,
    recent: rentals.slice(0, 4),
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

/**
 * Bookings per month as an SVG line, stretched to the card width with a
 * `0 0 100 100` viewBox so it needs no measuring — `non-scaling-stroke` keeps
 * the line itself a constant 2px, and the dots are HTML so they stay round.
 */
function BookingTrendChart({ points }: { points: MonthPoint[] }) {
  const peak = points.reduce((max, point) => Math.max(max, point.count), 0);

  if (peak === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border px-6 py-14 text-center">
        <p className="font-medium text-foreground">Nothing to chart yet</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Bookings you make in this period will show up here month by month.
        </p>
      </div>
    );
  }

  const max = niceMax(peak);
  const ticks = [max, max * 0.75, max * 0.5, max * 0.25, 0];

  // Inset from both edges so the first and last dots are not clipped.
  const xOf = (index: number) =>
    points.length > 1 ? 4 + (index / (points.length - 1)) * 92 : 50;
  const yOf = (value: number) => (max > 0 ? 100 - (value / max) * 100 : 100);

  const line = points
    .map((point, index) => `${xOf(index)},${yOf(point.count)}`)
    .join(" ");

  const area =
    `M ${xOf(0)} ${yOf(points[0].count)} ` +
    points
      .slice(1)
      .map((point, index) => `L ${xOf(index + 1)} ${yOf(point.count)}`)
      .join(" ") +
    ` L ${xOf(points.length - 1)} 100 L ${xOf(0)} 100 Z`;

  return (
    <div className="flex gap-3">
      {/* Y axis — labels sit on their gridlines. */}
      <div className="relative h-[200px] w-8 shrink-0">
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

          <svg
            aria-hidden
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full"
          >
            <path d={area} fill="#f4590c" opacity="0.12" />
            <polyline
              points={line}
              fill="none"
              stroke="#f4590c"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>

          {points.map((point, index) => (
            <span
              key={point.key}
              title={`${point.label}: ${point.count} booking${
                point.count === 1 ? "" : "s"
              }`}
              className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#f45] ring-2 ring-background"
              style={{ left: `${xOf(index)}%`, top: `${yOf(point.count)}%` }}
            />
          ))}
        </div>

        {/* Same coordinates as the dots, so labels line up with them. */}
        <div className="relative mt-2 h-4">
          {points.map((point, index) => (
            <span
              key={point.key}
              className="absolute -translate-x-1/2 text-[10px] text-muted-foreground"
              style={{ left: `${xOf(index)}%` }}
            >
              {point.label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

const statusMeta = [
  { status: "confirmed", label: "Confirmed", color: "#0ea5e9" },
  { status: "pending", label: "Pending", color: "#f59e0b" },
  { status: "completed", label: "Completed", color: "#10b981" },
  { status: "cancelled", label: "Cancelled", color: "#ef4444" },
] as const;

/**
 * Booking-status donut: four segments on a 100-unit circle (`pathLength`
 * removes the need to pre-compute the circumference), with the dominant
 * status's share in the middle.
 */
function StatusDonut({ overview }: { overview: Overview }) {
  const segments = statusMeta.map((segment) => ({
    ...segment,
    value: overview[segment.status as keyof Overview] as number,
  }));

  const total = segments.reduce((sum, segment) => sum + segment.value, 0);

  if (total === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border px-6 py-14 text-center">
        <p className="font-medium text-foreground">No bookings yet</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Your booking status breakdown shows up here.
        </p>
      </div>
    );
  }

  const top = segments.reduce((best, segment) =>
    segment.value > best.value ? segment : best,
  );

  // Cumulative dash offset per segment, precomputed so the render pass only
  // reads (a segment's offset is the sum of every share before it).
  const offsets = new Map<string, number>();
  {
    let accumulated = 0;
    for (const segment of segments) {
      offsets.set(segment.status, accumulated);
      accumulated += (segment.value / total) * 100;
    }
  }

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row">
      <div className="relative size-40 shrink-0">
        <svg viewBox="0 0 42 42" aria-hidden className="size-40 -rotate-90">
          <circle
            cx="21"
            cy="21"
            r="15.9155"
            fill="none"
            stroke="currentColor"
            strokeWidth="5"
            className="text-muted"
          />
          {segments.map((segment) => {
            const share = (segment.value / total) * 100;

            if (share <= 0) return null;

            // A positive offset shifts the dash backwards along the path, so
            // the cumulative start has to be negated to chain segments
            // clockwise from the top.
            const dashOffset = -(offsets.get(segment.status) ?? 0);

            return (
              <circle
                key={segment.status}
                cx="21"
                cy="21"
                r="15.9155"
                fill="none"
                stroke={segment.color}
                strokeWidth="5"
                pathLength={100}
                strokeDasharray={`${share} ${100 - share}`}
                strokeDashoffset={dashOffset}
              />
            );
          })}
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl leading-none font-bold text-foreground">
            {Math.round((top.value / total) * 100)}%
          </span>
          <span className="mt-1 text-xs text-muted-foreground">
            {top.label}
          </span>
        </div>
      </div>

      <ul className="w-full space-y-2.5">
        {segments.map((segment) => (
          <li
            key={segment.status}
            className="flex items-center justify-between gap-3 text-sm"
          >
            <span className="flex min-w-0 items-center gap-2 text-muted-foreground">
              <span
                aria-hidden
                className="size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: segment.color }}
              />
              <span className="truncate">{segment.label}</span>
            </span>
            <span className="font-medium text-foreground">{segment.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const rentalStatusStyles: Record<string, string> = {
  pending:
    "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400",
  confirmed: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-400",
  completed:
    "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400",
  cancelled: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-400",
};

function StatusBadge({ status }: { status: RentalStatus }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-[11px] font-medium",
        rentalStatusStyles[status] ?? "bg-muted text-muted-foreground",
      )}
    >
      {status}
    </span>
  );
}

function QuickAction({
  href,
  icon: Icon,
  label,
}: {
  href: string;
  icon: LucideIcon;
  label: string;
}) {
  return (
    <Link
      href={href}
      className="flex flex-col items-center gap-2 rounded-xl border border-border bg-card px-3 py-4 text-center transition-colors hover:bg-muted"
    >
      <Icon className="size-5 text-primary" aria-hidden />
      <span className="text-xs font-medium text-foreground">{label}</span>
    </Link>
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

      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((chip) => (
          <div
            key={chip}
            className="rounded-lg border border-border px-3 py-2.5"
          >
            <Pulse className="h-4 w-28" />
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-5 lg:col-span-2">
          <Pulse className="h-4 w-40" />
          <Pulse className="mt-4 h-[200px] w-full rounded-md" />
        </div>
        <div className="rounded-xl border border-border bg-card p-5">
          <Pulse className="h-4 w-32" />
          <Pulse className="mt-6 size-32 rounded-full" />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {[0, 1].map((card) => (
          <div
            key={card}
            className="rounded-xl border border-border bg-card p-5"
          >
            <Pulse className="h-4 w-36" />
            <div className="mt-4 space-y-3">
              {[0, 1, 2].map((row) => (
                <div key={row} className="flex items-center gap-3">
                  <Pulse className="size-10 shrink-0 rounded-md" />
                  <div className="min-w-0 flex-1">
                    <Pulse className="h-3.5 w-32" />
                    <Pulse className="mt-1.5 h-3 w-24" />
                  </div>
                  <Pulse className="h-5 w-16 shrink-0" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const CustomerOverviewPage = () => {
  const { data: sessionData, isPending } = authClient.useSession();
  const session = sessionData as { user?: SessionUser } | null;
  const user = session?.user;
  const userId = user?.id;
  const userEmail = user?.email?.toLowerCase();
  const owner = userId ?? userEmail ?? null;

  // The bookings answer is tagged with the identity it was fetched for, so
  // signing out (or switching accounts) reads as "nothing loaded" without an
  // effect having to wipe state.
  const [loaded, setLoaded] = useState<{
    owner: string;
    rentals: Rental[] | null;
    error: string | null;
  } | null>(null);
  const [range, setRange] = useState<number>(6);

  // Live from the same bucket the favorites page and the hearts write to.
  const { entries: favorites } = useFavorites(owner);

  // Favorites need the session; bookings need it too, so nothing is fetched
  // until the identity is known (signed out: no request at all).
  useEffect(() => {
    let cancelled = false;

    if (isPending || !owner) return;

    const fetchRentals = async () => {
      try {
        const list = await getRentals();

        if (cancelled) return;

        // The backend has no "mine" filter yet, so the list comes back with
        // every booking and is narrowed here against the session identity
        // (same rule as the My Rentals table).
        const mine = list.filter((rental) => {
          if (userId && rental.userId) return rental.userId === userId;
          if (userEmail && rental.email) {
            return rental.email.toLowerCase() === userEmail;
          }
          return false;
        });

        mine.sort((a, b) =>
          (b.createdAt ?? "").localeCompare(a.createdAt ?? ""),
        );

        setLoaded({ owner, rentals: mine, error: null });
      } catch {
        if (!cancelled) {
          setLoaded({
            owner,
            rentals: null,
            error: "We couldn't load your dashboard. Please try again.",
          });
        }
      }
    };

    fetchRentals();

    return () => {
      cancelled = true;
    };
  }, [isPending, owner, userId, userEmail]);

  const rentals = loaded?.owner === owner ? loaded.rentals : null;
  const error = loaded?.owner === owner ? loaded.error : null;

  const overview = useMemo(
    () => (rentals ? buildOverview(rentals, range) : null),
    [rentals, range],
  );

  const signedOut = !isPending && !owner;
  const loading = !signedOut && !error && overview === null;

  const displayName = user?.name?.trim() || "";

  const display = (value: number) => (overview ? value.toLocaleString() : "…");

  const money = (value: number) =>
    overview ? `$${value.toLocaleString()}` : "…";

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-4 py-6 sm:px-6 sm:py-8">
      <section className="flex items-center justify-between gap-6 rounded-2xl bg-[#116ad6] px-6 py-7 sm:px-8">
        <div className="min-w-0">
          <h1 className="text-2xl leading-tight font-bold tracking-tight text-white sm:text-3xl">
            {displayName ? (
              <>
                Welcome back,{" "}
                <span className="text-[#33dd27]">{displayName}!</span>
              </>
            ) : (
              <>
                Welcome to <span className="text-[#f97316]">Rentora!</span>
              </>
            )}
          </h1>
          <p className="mt-2 max-w-xl text-sm text-white/70">
            Rent the best equipment for your projects with ease and confidence.
          </p>
          <Button
            render={<Link href="/all-equipment" />}
            className="mt-4 bg-[#000000] text-white hover:bg-[#33dd27]/90"
          >
            Explore Equipment
            <ArrowRightIcon aria-hidden className="size-4" />
          </Button>
        </div>

        <div className="relative hidden h-28 w-44 shrink-0 overflow-hidden rounded-xl ring-1 ring-white/10 sm:block">
          <EquipmentIllustration />
        </div>
      </section>

      {loading ? (
        <DashboardSkeleton />
      ) : signedOut ? (
        <div className="rounded-xl border border-dashed border-border px-6 py-14 text-center">
          <p className="font-medium text-foreground">
            Sign in to see your dashboard
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            Your bookings, favorites and spend appear here once you&apos;re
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
              icon={CalendarDaysIcon}
              iconClass="text-orange-500"
              label="Total Bookings"
              value={display(overview?.bookings ?? 0)}
              hint="Real-time"
              hintClass="text-emerald-600 dark:text-emerald-400"
              hintIcon={TrendingUpIcon}
            />
            <StatTile
              icon={HeartIcon}
              iconClass="text-red-500"
              label="Favorite Items"
              value={overview ? favorites.length.toLocaleString() : "…"}
              hint="Saved"
              hintClass="text-orange-600 dark:text-orange-400"
            />
            <StatTile
              icon={CreditCardIcon}
              iconClass="text-emerald-500"
              label="Total Spend"
              value={money(overview?.spend ?? 0)}
              hint="Paid"
              hintClass="text-emerald-600 dark:text-emerald-400"
            />
            {/* No reviews feature exists yet — kept for the layout and wired
                up when customers can actually publish a review. */}
            <StatTile
              icon={MessageSquareIcon}
              iconClass="text-sky-500"
              label="Your Reviews"
              value="0"
              hint="Published"
              hintClass="text-sky-600 dark:text-sky-400"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <StatusChip
              icon={ClockIcon}
              label="Pending Bookings"
              count={display(overview?.pending ?? 0)}
              tone="amber"
            />
            <StatusChip
              icon={CheckCircle2Icon}
              label="Confirmed"
              count={display(overview?.confirmed ?? 0)}
              tone="blue"
            />
            <StatusChip
              icon={XCircleIcon}
              label="Cancelled"
              count={display(overview?.cancelled ?? 0)}
              tone="red"
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="[--card-spacing:--spacing(5)] lg:col-span-2">
              <CardHeader>
                <CardTitle className="text-sm font-semibold">
                  Your Booking Overview
                </CardTitle>
                <CardAction>
                  <Select
                    value={String(range)}
                    onValueChange={(value) => setRange(Number(value ?? 6))}
                  >
                    <SelectTrigger size="sm">
                      <SelectValue>
                        {(value: string | null) =>
                          rangeLabel(Number(value ?? 6))
                        }
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {RANGE_OPTIONS.map((months) => (
                        <SelectItem key={months} value={String(months)}>
                          {rangeLabel(months)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </CardAction>
              </CardHeader>
              <CardContent>
                {overview ? (
                  <BookingTrendChart points={overview.months} />
                ) : null}
              </CardContent>
            </Card>

            <Card className="[--card-spacing:--spacing(5)]">
              <CardHeader>
                <CardTitle className="text-sm font-semibold">
                  Booking Status
                </CardTitle>
              </CardHeader>
              <CardContent>
                {overview ? <StatusDonut overview={overview} /> : null}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="[--card-spacing:--spacing(5)] lg:col-span-2">
              <CardHeader>
                <CardTitle className="text-sm font-semibold">
                  Your Recent Bookings
                </CardTitle>
                <CardAction>
                  <Button
                    variant="outline"
                    size="sm"
                    render={<Link href="/dashboard/customer/rentals" />}
                  >
                    View All
                  </Button>
                </CardAction>
              </CardHeader>
              <CardContent>
                <ul className="divide-y divide-border">
                  {(overview?.recent ?? []).length === 0 ? (
                    <li className="py-8 text-center text-sm text-muted-foreground">
                      No bookings yet — the equipment you book shows up here.
                    </li>
                  ) : (
                    (overview?.recent ?? []).map((rental) => (
                      <li
                        key={rental._id ?? rental.id}
                        className="flex items-center justify-between gap-3 py-3"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          {rental.productImage ? (
                            <img
                              src={rental.productImage}
                              alt=""
                              className="size-10 shrink-0 rounded-md border border-border object-cover"
                            />
                          ) : (
                            <span
                              aria-hidden
                              className="flex size-10 shrink-0 items-center justify-center rounded-md border border-border bg-muted"
                            >
                              <CalendarDaysIcon className="size-4 text-muted-foreground/60" />
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-foreground">
                              {rental.productName}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              {formatDate(rental.startDate)} –{" "}
                              {formatDate(rental.endDate)}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <StatusBadge status={rental.status} />
                          {rental.productId ? (
                            <Button
                              variant="outline"
                              size="sm"
                              render={
                                <Link
                                  href={`/all-equipment/${rental.productId}`}
                                />
                              }
                            >
                              View Item
                            </Button>
                          ) : null}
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
                  Quick Actions
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-3 gap-3">
                  <QuickAction
                    href="/all-equipment"
                    icon={SearchIcon}
                    label="Browse Equipment"
                  />
                  <QuickAction
                    href="/dashboard/customer/favorites"
                    icon={HeartIcon}
                    label="My Favorites"
                  />
                  <QuickAction
                    href="/dashboard/customer/rentals"
                    icon={CalendarDaysIcon}
                    label="My Bookings"
                  />
                </div>

                <Button
                  variant="outline"
                  className="h-10 w-full gap-2"
                  render={<Link href="/dashboard/profile" />}
                >
                  <UserIcon aria-hidden className="size-4" />
                  Update Profile
                </Button>
              </CardContent>
            </Card>
          </div>

          <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-[##33dd27] to-[#33dd27] px-6 py-5 sm:px-8">
            <div className="min-w-0">
              <p className="text-base font-bold text-white sm:text-lg">
                Make Your Work Easier with Rentora
              </p>
              <p className="mt-1 text-xs text-white/80 sm:text-sm">
                Affordable • Flexible • Trusted
              </p>
            </div>
            <Button
              render={<Link href="/all-equipment" />}
              className="bg-[#2f42b9] text-white hover:bg-[#33dd27]/90"
            >
              Rent Now
              <ArrowRightIcon aria-hidden className="size-4" />
            </Button>
          </section>
        </>
      )}
    </div>
  );
};

export default CustomerOverviewPage;
