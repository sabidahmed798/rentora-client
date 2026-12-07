"use client";

import { useEffect, useState } from "react";
import { MoonIcon, SunIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { cn } from "cn";

import { authClient } from "@/lib/auth-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  getRentals,
  type PaymentStatus,
  type Rental,
  type RentalStatus,
} from "@/lib/api/rental";

function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  return (
    <Button
      variant="outline"
      size="icon"
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      onClick={() => setTheme(isDark ? "light" : "dark")}
    >
      <SunIcon className="hidden dark:block" />
      <MoonIcon className="block dark:hidden" />
    </Button>
  );
}

const columns = [
  "Customer",
  "Equipment",
  "Duration",
  "Qty",
  "Amount",
  "Payment",
  "Status",
] as const;

const paymentStyles: Record<PaymentStatus, string> = {
  paid: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400",
  unpaid: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400",
};

const statusStyles: Record<RentalStatus, string> = {
  pending: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400",
  confirmed:
    "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400",
  completed:
    "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400",
  cancelled: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-400",
};

const paymentLabels: Record<PaymentStatus, string> = {
  paid: "Paid",
  unpaid: "Pending",
};

const statusLabels: Record<RentalStatus, string> = {
  pending: "Pending",
  confirmed: "Confirmed",
  completed: "Completed",
  cancelled: "Cancelled",
};

function StatusPill({ label, className }: { label: string; className: string }) {
  return (
    <Badge className={cn("h-7 rounded-full px-3 font-medium", className)}>
      {label}
    </Badge>
  );
}

/** "12–15 Nov" when both ends share a month, otherwise "12 Nov – 15 Dec". */
function formatDuration(start: string, end: string): string {
  if (!start || !end) return "—";

  const from = new Date(`${start}T00:00:00`);
  const to = new Date(`${end}T00:00:00`);

  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return "—";

  const day = (date: Date) => date.getDate();
  const month = (date: Date) =>
    date.toLocaleDateString(undefined, { month: "short" });

  const sameMonth =
    from.getMonth() === to.getMonth() &&
    from.getFullYear() === to.getFullYear();

  return sameMonth
    ? `${day(from)}–${day(to)} ${month(to)}`
    : `${day(from)} ${month(from)} – ${day(to)} ${month(to)}`;
}

function formatAmount(total: number): string {
  return `$${total.toLocaleString(undefined, {
    maximumFractionDigits: 2,
  })}`;
}

function initialsOf(name?: string | null): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);

  if (parts.length === 0) return "";

  return parts
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

const EquipmentRentalPage = () => {
  const [rentals, setRentals] = useState<Rental[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // better-auth's client session type collapses to `never` in this repo, so
  // the shape is narrowed here (same workaround as DashboardSidber.tsx).
  const { data: sessionData } = authClient.useSession();
  const session = sessionData as { user?: { name?: string } } | null;

  useEffect(() => {
    let cancelled = false;

    const fetchRentals = async () => {
      try {
        const list = await getRentals();

        if (!cancelled) {
          setRentals(list);
          setError(null);
        }
      } catch {
        if (!cancelled) {
          setError("We couldn't load your rentals. Please try again.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchRentals();

    return () => {
      cancelled = true;
    };
  }, []);

  const avatarInitials = initialsOf(session?.user?.name) || "AB";

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl leading-tight font-bold tracking-tight text-foreground sm:text-3xl">
            My equipment rental
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">Owner dashboard</p>
        </div>
        {/* ml-auto keeps these right-aligned when the title forces a wrap. */}
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <ThemeToggle />
          <span
            aria-label="Account"
            className="flex size-9 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground"
          >
            {avatarInitials}
          </span>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-4 sm:p-6">
        {loading ? (
          <div
            role="status"
            className="rounded-xl border border-dashed border-border px-6 py-14 text-center"
          >
            <p className="font-medium text-foreground">
              Loading your rentals…
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Fetching the latest bookings.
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
            {/* Desktop / tablet — table. The shadcn Table scrolls its own
                container, so it degrades gracefully on narrow tablets. */}
            <div className="hidden md:block">
              <Table className="min-w-[720px]">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    {columns.map((column) => (
                      <TableHead
                        key={column}
                        className="h-11 px-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase"
                      >
                        {column}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rentals.length === 0 ? (
                    <TableRow className="hover:bg-transparent">
                      <TableCell
                        colSpan={columns.length}
                        className="px-3 py-14 text-center"
                      >
                        <p className="font-medium text-foreground">
                          No rentals yet
                        </p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          Bookings for your equipment will show up here.
                        </p>
                      </TableCell>
                    </TableRow>
                  ) : (
                    rentals.map((rental) => (
                      <TableRow key={rental._id ?? rental.id ?? rental.email}>
                        <TableCell className="px-3 py-4 whitespace-normal">
                          <p className="font-medium break-words text-foreground">
                            {rental.customerName}
                          </p>
                          <p className="mt-0.5 text-xs break-words text-muted-foreground">
                            {rental.email}
                          </p>
                        </TableCell>
                        <TableCell className="px-3 py-4 whitespace-normal">
                          <p className="font-medium break-words text-foreground">
                            {rental.productName}
                          </p>
                          <p className="mt-0.5 text-xs break-words text-muted-foreground">
                            {rental.productCategory || "Equipment"}
                          </p>
                        </TableCell>
                        <TableCell className="px-3 py-4 text-muted-foreground">
                          {formatDuration(rental.startDate, rental.endDate)}
                        </TableCell>
                        <TableCell className="px-3 py-4 text-foreground">
                          {rental.quantity}
                        </TableCell>
                        <TableCell className="px-3 py-4 font-medium text-foreground">
                          {formatAmount(rental.total)}
                        </TableCell>
                        <TableCell className="px-3 py-4">
                          <StatusPill
                            label={paymentLabels[rental.paymentStatus]}
                            className={paymentStyles[rental.paymentStatus]}
                          />
                        </TableCell>
                        <TableCell className="px-3 py-4">
                          <StatusPill
                            label={statusLabels[rental.status]}
                            className={statusStyles[rental.status]}
                          />
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Mobile — stacked cards */}
            <ul className="space-y-4 md:hidden">
              {rentals.length === 0 ? (
                <li className="rounded-xl border border-dashed border-border px-4 py-10 text-center">
                  <p className="font-medium text-foreground">
                    No rentals yet
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Bookings for your equipment will show up here.
                  </p>
                </li>
              ) : (
                rentals.map((rental) => (
                  <li
                    key={rental._id ?? rental.id ?? rental.email}
                    className="rounded-xl border border-border p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground">
                          {rental.productName}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {rental.customerName} ·{" "}
                          {formatDuration(rental.startDate, rental.endDate)}
                        </p>
                      </div>
                      <StatusPill
                        label={statusLabels[rental.status]}
                        className={statusStyles[rental.status]}
                      />
                    </div>

                    <dl className="mt-3 grid grid-cols-3 gap-x-2 gap-y-3 text-sm sm:gap-x-3">
                      <div>
                        <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                          Qty
                        </dt>
                        <dd className="mt-1 text-foreground">
                          {rental.quantity}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                          Amount
                        </dt>
                        <dd className="mt-1 text-foreground">
                          {formatAmount(rental.total)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                          Payment
                        </dt>
                        <dd className="mt-1">
                          <StatusPill
                            label={paymentLabels[rental.paymentStatus]}
                            className={paymentStyles[rental.paymentStatus]}
                          />
                        </dd>
                      </div>
                    </dl>
                  </li>
                ))
              )}
            </ul>
          </>
        )}
      </div>
    </div>
  );
};

export default EquipmentRentalPage;
