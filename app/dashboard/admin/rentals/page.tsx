"use client";

import { useEffect, useMemo, useState } from "react";
import { MoonIcon, SearchIcon, ShieldCheckIcon, SunIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { cn } from "cn";

import { authClient } from "@/lib/auth-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { updateRental } from "@/lib/actions/rental";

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
  "Customer Information",
  "Owner Information",
  "Equipment Name",
  "Rental Duration",
  "Booking Amount",
  "Payment Status",
  "Booking Status",
] as const;

// Same palette the customer/owner rental tables already use, so a status
// reads the same on every dashboard.
const paymentStyles: Record<PaymentStatus, string> = {
  paid: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400",
  unpaid: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400",
};

const statusStyles: Record<RentalStatus, string> = {
  pending: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400",
  confirmed:
    "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-400",
  completed:
    "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400",
  cancelled: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-400",
};

const paymentLabels: Record<PaymentStatus, string> = {
  paid: "Paid",
  unpaid: "Unpaid",
};

const statusLabels: Record<RentalStatus, string> = {
  pending: "Pending",
  confirmed: "Confirmed",
  completed: "Completed",
  cancelled: "Cancelled",
};

const ALL = "all" as const;

const statusFilterOptions = [
  { value: ALL, label: "All statuses" },
  ...(Object.keys(statusLabels) as RentalStatus[]).map((value) => ({
    value,
    label: statusLabels[value],
  })),
];

const paymentFilterOptions = [
  { value: ALL, label: "All payments" },
  ...(Object.keys(paymentLabels) as PaymentStatus[]).map((value) => ({
    value,
    label: paymentLabels[value],
  })),
];

function StatusPill({ label, className }: { label: string; className: string }) {
  return (
    <Badge className={cn("h-7 rounded-full px-3 font-medium", className)}>
      {label}
    </Badge>
  );
}

/**
 * `16 Dec 2026` — a bare `YYYY-MM-DD` is read as local time so a booking
 * never shifts a day, matching the rule the customer dashboard uses.
 */
function formatDate(value?: string): string {
  if (!value) return "—";

  const text = value.trim();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(text)
    ? new Date(`${text}T00:00:00`)
    : new Date(text);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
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

/** Mongo documents use `_id`, some payloads use `id` — either works. */
function rentalId(rental: Rental): string {
  return rental._id ?? rental.id ?? "";
}

/**
 * The two manage controls. The trigger itself is painted in the status
 * colours, so the row still reads as a pill while being directly editable.
 */
function StatusSelect({
  value,
  options,
  colorClass,
  disabled,
  ariaLabel,
  onChange,
}: {
  value: string;
  options: { value: string; label: string }[];
  colorClass: string;
  disabled: boolean;
  ariaLabel: string;
  onChange: (value: string) => void;
}) {
  return (
    <Select
      value={value}
      onValueChange={(next) => {
        if (next && next !== value) onChange(next);
      }}
    >
      <SelectTrigger
        size="sm"
        disabled={disabled}
        aria-label={ariaLabel}
        className={cn(
          "h-8 w-full rounded-full border-transparent font-medium sm:w-36",
          colorClass,
        )}
      >
        <SelectValue>
          {(current: string | null) =>
            options.find((option) => option.value === (current ?? value))
              ?.label ?? value
          }
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const paymentOptions = (Object.keys(paymentLabels) as PaymentStatus[]).map(
  (value) => ({ value, label: paymentLabels[value] }),
);

const statusOptions = (Object.keys(statusLabels) as RentalStatus[]).map(
  (value) => ({ value, label: statusLabels[value] }),
);

const ManageRentalsPage = () => {
  const [rentals, setRentals] = useState<Rental[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Toolbar state — the whole list is already in memory, so filtering happens
  // here instead of going back to the backend (which has no query routes).
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>(ALL);
  const [paymentFilter, setPaymentFilter] = useState<string>(ALL);

  // better-auth's client session type collapses to `never` in this repo, so
  // the shape is narrowed here (same workaround as DashboardSidber.tsx).
  const { data: sessionData, isPending } = authClient.useSession();
  const session = sessionData as
    | { user?: { id?: string; name?: string; email?: string; role?: string } }
    | null;
  const isAdmin = session?.user?.role === "admin";

  // Only fetched for an administrator — and the sidebar only shows this link
  // to one — so a customer who types the URL never pulls every booking.
  useEffect(() => {
    let cancelled = false;

    if (isPending || !isAdmin) return;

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
      }
    };

    fetchRentals();

    return () => {
      cancelled = true;
    };
  }, [isPending, isAdmin]);

  const loading = isPending || (isAdmin && rentals === null && error === null);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();

    return (rentals ?? []).filter((rental) => {
      if (statusFilter !== ALL && rental.status !== statusFilter) return false;
      if (paymentFilter !== ALL && rental.paymentStatus !== paymentFilter) {
        return false;
      }
      if (!needle) return true;

      return [
        rental.customerName,
        rental.email,
        rental.productName,
        rental.productCategory,
        rental.ownerName,
        rental.ownerEmail,
      ].some((field) => (field ?? "").toLowerCase().includes(needle));
    });
  }, [rentals, query, statusFilter, paymentFilter]);

  const filtersActive =
    Boolean(query.trim()) || statusFilter !== ALL || paymentFilter !== ALL;

  /**
   * One write path for both selects: optimistically flips the row, then
   * reconciles with the API — a failed write rolls just that booking back so
   * the table never claims a change that did not land.
   */
  async function updateBooking(
    rental: Rental,
    patch: { status?: RentalStatus; paymentStatus?: PaymentStatus },
    title: string,
  ) {
    const id = rentalId(rental);
    if (!id || busyId) return;

    const previous = {
      status: rental.status,
      paymentStatus: rental.paymentStatus,
    };

    setBusyId(id);
    setRentals(
      (current) =>
        current?.map((entry) =>
          rentalId(entry) === id ? { ...entry, ...patch } : entry,
        ) ?? current,
    );

    try {
      await updateRental(id, patch);
      setError(null);
      toast.add({
        type: "success",
        title,
        description: `${rental.productName} · ${rental.customerName}`,
      });
    } catch {
      setRentals(
        (current) =>
          current?.map((entry) =>
            rentalId(entry) === id ? { ...entry, ...previous } : entry,
          ) ?? current,
      );
      toast.add({
        type: "error",
        title: "Couldn't update booking",
        description: `${rental.productName} · ${rental.customerName} is unchanged. Please try again.`,
      });
    } finally {
      setBusyId(null);
    }
  }

  const avatarInitials =
    session?.user?.name
      ?.trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "AD";

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl leading-tight font-bold tracking-tight text-foreground sm:text-3xl">
            All Rentals
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">Admin dashboard</p>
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
            <p className="font-medium text-foreground">Loading rentals…</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Fetching every booking in the system.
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
        ) : !isAdmin ? (
          <div className="rounded-xl border border-dashed border-border px-6 py-14 text-center">
            <ShieldCheckIcon
              aria-hidden
              className="mx-auto size-6 text-muted-foreground/70"
            />
            <p className="mt-3 font-medium text-foreground">Admins only</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Sign in with an administrator account to manage rentals.
            </p>
          </div>
        ) : (rentals ?? []).length === 0 ? (
          <div className="rounded-xl border border-dashed border-border px-6 py-14 text-center">
            <p className="font-medium text-foreground">No bookings yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Rentals booked by customers will show up here.
            </p>
          </div>
        ) : (
          <>
            {/* Search + filters. Everything is client-side: the backend has no
                query routes, and one full list is already in memory. */}
            <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
              <div className="relative flex-1">
                <SearchIcon
                  aria-hidden
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  aria-label="Search bookings"
                  placeholder="Search customer, email, equipment, owner…"
                  className="pl-9"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger
                    size="sm"
                    aria-label="Filter by booking status"
                    className="h-9 w-40"
                  >
                    <SelectValue>
                      {(current: string | null) =>
                        statusFilterOptions.find(
                          (option) => option.value === (current ?? statusFilter),
                        )?.label ?? "All statuses"
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {statusFilterOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select value={paymentFilter} onValueChange={setPaymentFilter}>
                  <SelectTrigger
                    size="sm"
                    aria-label="Filter by payment status"
                    className="h-9 w-40"
                  >
                    <SelectValue>
                      {(current: string | null) =>
                        paymentFilterOptions.find(
                          (option) =>
                            option.value === (current ?? paymentFilter),
                        )?.label ?? "All payments"
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {paymentFilterOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {filtersActive ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setQuery("");
                      setStatusFilter(ALL);
                      setPaymentFilter(ALL);
                    }}
                  >
                    Clear
                  </Button>
                ) : null}
              </div>
            </div>

            <p
              aria-live="polite"
              className="mb-3 text-xs text-muted-foreground"
            >
              Showing {visible.length} of {(rentals ?? []).length} bookings
            </p>

            {visible.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border px-6 py-14 text-center">
                <p className="font-medium text-foreground">
                  No bookings match your filters
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Try a different search or clear the filters.
                </p>
                <Button
                  variant="outline"
                  className="mt-4"
                  onClick={() => {
                    setQuery("");
                    setStatusFilter(ALL);
                    setPaymentFilter(ALL);
                  }}
                >
                  Clear filters
                </Button>
              </div>
            ) : (
              <>
                {/* Desktop / tablet — table. The shadcn Table scrolls its own
                    container, so it degrades gracefully on narrow tablets. */}
                <div className="hidden md:block">
                  <Table className="min-w-[1180px]">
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
                      {visible.map((rental) => {
                        const id = rentalId(rental);
                        const busy = busyId === id;
                        const ownerKnown = Boolean(
                          rental.ownerName || rental.ownerEmail,
                        );

                        return (
                          <TableRow key={id || rental.createdAt}>
                            <TableCell className="px-3 py-4">
                              <div className="flex items-center gap-3">
                                <span
                                  aria-hidden
                                  className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground"
                                >
                                  {initialsOf(rental.customerName) || "?"}
                                </span>
                                <div className="min-w-0">
                                  <p className="font-medium break-words text-foreground">
                                    {rental.customerName}
                                  </p>
                                  <p className="mt-0.5 break-all text-xs text-muted-foreground">
                                    {rental.email || "—"}
                                  </p>
                                </div>
                              </div>
                            </TableCell>

                            <TableCell className="px-3 py-4">
                              {ownerKnown ? (
                                <div className="min-w-0">
                                  <p className="font-medium break-words text-foreground">
                                    {rental.ownerName || "—"}
                                  </p>
                                  <p className="mt-0.5 break-all text-xs text-muted-foreground">
                                    {rental.ownerEmail}
                                  </p>
                                </div>
                              ) : (
                                <span className="text-xs text-muted-foreground">
                                  Not recorded
                                </span>
                              )}
                            </TableCell>

                            <TableCell className="px-3 py-4">
                              <div className="flex items-center gap-3">
                                {rental.productImage ? (
                                  <img
                                    src={rental.productImage}
                                    alt=""
                                    className="size-10 shrink-0 rounded-md border border-border object-cover"
                                  />
                                ) : (
                                  <span
                                    aria-hidden
                                    className="flex size-10 shrink-0 items-center justify-center rounded-md border border-border bg-muted text-xs text-muted-foreground/60"
                                  >
                                    —
                                  </span>
                                )}
                                <div className="min-w-0">
                                  <p className="font-medium break-words text-foreground">
                                    {rental.productName}
                                  </p>
                                  {rental.productCategory ? (
                                    <p className="mt-0.5 text-xs text-muted-foreground">
                                      {rental.productCategory}
                                    </p>
                                  ) : null}
                                </div>
                              </div>
                            </TableCell>

                            <TableCell className="px-3 py-4 whitespace-nowrap">
                              <p className="text-foreground">
                                {formatDate(rental.startDate)} –{" "}
                                {formatDate(rental.endDate)}
                              </p>
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                {rental.durationDays} day
                                {rental.durationDays === 1 ? "" : "s"}
                              </p>
                            </TableCell>

                            <TableCell className="px-3 py-4 whitespace-nowrap">
                              <p className="font-medium text-foreground">
                                {formatAmount(rental.total)}
                              </p>
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                {rental.units} × {formatAmount(rental.unitPrice)}
                                {rental.quantity > 1
                                  ? ` × ${rental.quantity}`
                                  : ""}
                              </p>
                            </TableCell>

                            <TableCell className="px-3 py-4">
                              <StatusSelect
                                value={rental.paymentStatus}
                                options={paymentOptions}
                                colorClass={
                                  paymentStyles[rental.paymentStatus]
                                }
                                disabled={busy}
                                ariaLabel={`Payment status for ${rental.customerName}`}
                                onChange={(next) =>
                                  updateBooking(
                                    rental,
                                    { paymentStatus: next as PaymentStatus },
                                    `Marked as ${paymentLabels[next as PaymentStatus].toLowerCase()}`,
                                  )
                                }
                              />
                            </TableCell>

                            <TableCell className="px-3 py-4">
                              <StatusSelect
                                value={rental.status}
                                options={statusOptions}
                                colorClass={statusStyles[rental.status]}
                                disabled={busy}
                                ariaLabel={`Booking status for ${rental.customerName}`}
                                onChange={(next) =>
                                  updateBooking(
                                    rental,
                                    { status: next as RentalStatus },
                                    `Booking ${statusLabels[next as RentalStatus].toLowerCase()}`,
                                  )
                                }
                              />
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>

                {/* Mobile — stacked cards */}
                <ul className="space-y-4 md:hidden">
                  {visible.map((rental) => {
                    const id = rentalId(rental);
                    const busy = busyId === id;
                    const ownerKnown = Boolean(
                      rental.ownerName || rental.ownerEmail,
                    );

                    return (
                      <li
                        key={id || rental.createdAt}
                        className="rounded-xl border border-border p-4"
                      >
                        <div className="flex items-start justify-between gap-3">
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
                                className="flex size-10 shrink-0 items-center justify-center rounded-md border border-border bg-muted text-xs text-muted-foreground/60"
                              >
                                —
                              </span>
                            )}
                            <div className="min-w-0">
                              <p className="truncate font-medium text-foreground">
                                {rental.productName}
                              </p>
                              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                                {rental.customerName} · {rental.email || "—"}
                              </p>
                            </div>
                          </div>
                        </div>

                        <dl className="mt-3 grid grid-cols-2 gap-x-2 gap-y-3 text-sm">
                          <div>
                            <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                              Owner
                            </dt>
                            <dd className="mt-1 truncate text-foreground">
                              {ownerKnown
                                ? (rental.ownerName ?? rental.ownerEmail)
                                : "Not recorded"}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                              Duration
                            </dt>
                            <dd className="mt-1 text-foreground">
                              {formatDate(rental.startDate)} –{" "}
                              {formatDate(rental.endDate)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                              Amount
                            </dt>
                            <dd className="mt-1 font-medium text-foreground">
                              {formatAmount(rental.total)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                              Days
                            </dt>
                            <dd className="mt-1 text-foreground">
                              {rental.durationDays}
                            </dd>
                          </div>
                        </dl>

                        <div className="mt-4 space-y-3">
                          <div>
                            <p className="mb-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                              Payment Status
                            </p>
                            <StatusSelect
                              value={rental.paymentStatus}
                              options={paymentOptions}
                              colorClass={paymentStyles[rental.paymentStatus]}
                              disabled={busy}
                              ariaLabel={`Payment status for ${rental.customerName}`}
                              onChange={(next) =>
                                updateBooking(
                                  rental,
                                  { paymentStatus: next as PaymentStatus },
                                  `Marked as ${paymentLabels[next as PaymentStatus].toLowerCase()}`,
                                )
                              }
                            />
                          </div>
                          <div>
                            <p className="mb-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                              Booking Status
                            </p>
                            <StatusSelect
                              value={rental.status}
                              options={statusOptions}
                              colorClass={statusStyles[rental.status]}
                              disabled={busy}
                              ariaLabel={`Booking status for ${rental.customerName}`}
                              onChange={(next) =>
                                updateBooking(
                                  rental,
                                  { status: next as RentalStatus },
                                  `Booking ${statusLabels[next as RentalStatus].toLowerCase()}`,
                                )
                              }
                            />
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default ManageRentalsPage;
