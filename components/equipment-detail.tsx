"use client";

import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowLeftIcon,
  CheckIcon,
  HeartIcon,
  MapPinIcon,
  TagIcon,
  WrenchIcon,
} from "lucide-react";
import { cn } from "cn";

import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { getproduct, getproductById, type Product } from "@/lib/api/product";
import { rentalDays } from "@/lib/api/rental";
import { createCheckoutSession } from "@/lib/api/checkout";
import { applyRental } from "@/lib/actions/rental";
import { useFavorites } from "@/lib/favorites";
import { CheckoutButton } from "@/components/checkout-button";

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; product: Product };

const cardClasses = "rounded-2xl border border-border bg-card p-5";

const fieldLabel = "mb-1.5 block text-xs font-medium text-muted-foreground";

const metaClasses = "text-sm text-muted-foreground";

async function loadProduct(id: string): Promise<Product> {
  try {
    return await getproductById(id);
  } catch {
    // Safety net: if the single-product route is unreachable (backend down
    // mid-request, stale link), find the listing in the full catalog instead.
    const list = await getproduct();
    const match = list.find((item) => (item._id ?? item.id) === id);

    if (!match) throw new Error("This listing is no longer available.");
    return match;
  }
}

/** Billing unit noun for a rent type: Daily → "day", Weekly → "week". */
function unitLabel(rentType: string): string {
  const type = rentType.toLowerCase();

  if (type === "weekly") return "week";
  if (type === "monthly") return "month";

  return "day";
}

/** Converts a day count into billing units for the listing's rent type. */
function rentalUnits(rentType: string, days: number): number {
  const type = rentType.toLowerCase();

  if (type === "weekly") return Math.max(1, Math.ceil(days / 7));
  if (type === "monthly") return Math.max(1, Math.ceil(days / 30));

  return Math.max(1, days);
}

function formatDate(value: string): string {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

type Booking = {
  startDate: string;
  endDate: string;
  quantity: number;
  contact: string;
  address: string;
  notes: string;
  units: number;
  total: number;
  /** Booking id from the backend, needed to reconcile payment on /success. */
  rentalId?: string;
};

/**
 * Pulls the new booking id out of the backend's insert response. The route
 * answers with `{ _id, ...doc }`, but older builds replied with `insertedId`
 * or plain text, so every shape is tolerated — a missing id only means /success
 * cannot mark the booking paid, it must not break the payment itself.
 */
function extractRentalId(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object") return undefined;

  const record = payload as Record<string, unknown>;

  for (const key of ["_id", "id", "insertedId"] as const) {
    const value = record[key];
    if (typeof value === "string" && value) return value;
  }

  return undefined;
}

export function EquipmentDetail({ id }: { id: string }) {
  const router = useRouter();

  // Check logged-in user. better-auth's client session type collapses to
  // `never` in this repo, so the shape is narrowed here (same workaround as
  // app/components/DashboardSidber.tsx).
  const { data: sessionData, isPending } = authClient.useSession();
  const session = sessionData as {
    user?: { id?: string; name?: string; email?: string };
  } | null;

  const [state, setState] = useState<State>({ status: "loading" });

  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [quantityInput, setQuantityInput] = useState("1");
  const [contact, setContact] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");

  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  // Favorites are stored per customer, so the heart needs the session
  // identity before it can write anything. (`owner` below is the listing's
  // owner — a different thing entirely.)
  const favoriteOwner = session?.user?.id ?? session?.user?.email ?? null;
  const { has, toggle } = useFavorites(favoriteOwner);

  useEffect(() => {
    let cancelled = false;

    loadProduct(id)
      .then((product) => {
        if (!cancelled) setState({ status: "ready", product });
      })
      .catch((err) => {
        if (cancelled) return;

        console.error("Equipment detail error:", err);
        setState({
          status: "error",
          message:
            err instanceof Error
              ? err.message
              : "Something went wrong. Please try again.",
        });
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  const backLink = (
    <Link
      href="/all-equipment"
      className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
    >
      <ArrowLeftIcon aria-hidden className="size-4" />
      Back to all equipment
    </Link>
  );

  const product = state.status === "ready" ? state.product : null;

  const wished = has(product?._id ?? product?.id ?? "");

  /** Saves or unsaves this listing, routing signed-out visitors to login. */
  function onToggleFavorite() {
    // Session still resolving — don't guess at an identity.
    if (isPending) return;

    if (!favoriteOwner) {
      router.push(
        `/login?redirect=${encodeURIComponent(`/all-equipment/${id}`)}`,
      );
      return;
    }

    const productId = product?._id ?? product?.id;
    if (productId) toggle(productId);
  }

  const quantity = product ? Number(product.quantity) : 0;
  const available = Number.isFinite(quantity) && quantity > 0;
  const maxQuantity = Number.isFinite(quantity) && quantity > 0 ? quantity : 1;

  const price = product ? Number(product.price) || 0 : 0;
  const rentType = product?.rentType ?? "Daily";

  const days = rentalDays(startDate, endDate);
  const units = rentalUnits(rentType, days ?? 1);
  const quantityValue = Math.max(1, Number(quantityInput) || 1);
  const total = price * units * quantityValue;

  const imageUrl = useMemo(() => {
    if (!product) return null;

    if (typeof product.image === "string" && product.image) {
      return product.image;
    }
    if (typeof product.imageUrl === "string" && product.imageUrl) {
      return product.imageUrl;
    }

    return product.images?.find((entry) => typeof entry === "string") ?? null;
  }, [product]);

  const owner = product?.owner;
  const hasOwner = Boolean(owner?.name || owner?.email);

  /** Returns to the booking form, keeping what the user already filled in. */
  function editBooking() {
    setBooking(null);
    setFormError(null);
    setPaymentError(null);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isPending || submitting) return;

    setFormError(null);

    if (!product || !available) return;

    if (!startDate || !endDate) {
      setFormError("Please select rental start and end dates.");
      return;
    }

    if (days === null) {
      setFormError("End date must be on or after the start date.");
      return;
    }

    const trimmedContact = contact.trim();

    if (trimmedContact.length < 6) {
      setFormError("Enter a valid contact number.");
      return;
    }

    if (!address.trim()) {
      setFormError("Enter a delivery address.");
      return;
    }

    const parsed = Number(quantityInput);

    if (!Number.isFinite(parsed) || parsed < 1) {
      setFormError("Quantity must be at least 1.");
      return;
    }

    if (parsed > maxQuantity) {
      setFormError(`Only ${maxQuantity} units available.`);
      return;
    }

    if (!session) {
      router.push(
        `/login?redirect=/all-equipment/${product._id ?? product.id}`,
      );
      return;
    }

    if (product.owner?.email && product.owner.email === session.user?.email) {
      setFormError("You can't book your own listing.");
      return;
    }

    setSubmitting(true);

    // Set once the browser is on its way to Stripe, so the submit button does
    // not come back to life while the redirect is in flight.
    let handedOff = false;

    try {
      const saved = await applyRental({
        // Renter — from the logged-in session.
        userId: session.user?.id ?? "",
        email: session.user?.email ?? "",
        customerName: session.user?.name ?? "",

        // Listing snapshot, copied so the dashboard needs no joins.
        productId: product._id ?? product.id ?? "",
        productName: product.name,
        productImage: imageUrl,
        productCategory: product.category,

        // Owner — only present when the listing records one.
        ownerEmail: product.owner?.email,
        ownerName: product.owner?.name,

        startDate,
        endDate,
        durationDays: days,
        quantity: parsed,
        units,
        unitPrice: price,
        total,

        contact: trimmedContact,
        address: address.trim(),
        notes: notes.trim(),

        status: "pending",
        paymentStatus: "unpaid",
      });

      const savedBooking: Booking = {
        startDate,
        endDate,
        quantity: parsed,
        contact: trimmedContact,
        address: address.trim(),
        notes: notes.trim(),
        units,
        total,
        rentalId: extractRentalId(saved),
      };

      // Hand the browser over to Stripe for the amount just booked.
      try {
        const url = await createCheckoutSession({
          productName: product.name,
          amountCents: Math.round(total * 100),
          rentalId: savedBooking.rentalId,
          startDate,
          endDate,
          quantity: parsed,
        });

        handedOff = true;
        window.location.assign(url);
      } catch (error) {
        // The booking already exists, so offer a retry instead of the form —
        // resubmitting would store a second booking for the same rental.
        setPaymentError(
          error instanceof Error
            ? error.message
            : "We couldn't start the payment.",
        );
        setBooking(savedBooking);
      }
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : "Couldn't save your booking. Please try again.",
      );
    } finally {
      // Keep the button disabled while the Stripe redirect is in flight.
      if (!handedOff) setSubmitting(false);
    }
  }

  if (state.status === "loading") {
    return (
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
        <div className="h-4 w-48 animate-pulse rounded bg-muted" />
        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="aspect-[4/3] w-full animate-pulse rounded-2xl bg-muted" />
          <div className="h-96 animate-pulse rounded-2xl bg-muted" />
        </div>
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
        {backLink}

        <div className="mt-8 rounded-2xl border border-dashed border-border px-6 py-14 text-center">
          <p className="font-medium text-foreground">
            Couldn&apos;t load this listing
          </p>
          <p className="mt-1 text-sm text-muted-foreground">{state.message}</p>

          <Link
            href="/all-equipment"
            className={cn(
              buttonVariants({ variant: "outline" }),
              "mt-5 inline-flex",
            )}
          >
            Browse all equipment
          </Link>
        </div>
      </div>
    );
  }

  if (!product) return null;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:py-14">
      {backLink}

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        {/* Left: gallery + listing info */}

        <div className="min-w-0 space-y-6">
          <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-2xl border border-border bg-primary/5">
            {imageUrl ? (
              <img
                src={imageUrl}
                alt={product.name}
                className="size-full object-cover"
              />
            ) : (
              <WrenchIcon aria-hidden className="size-16 text-primary/40" />
            )}

            <span
              className={cn(
                "absolute top-4 right-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium shadow-md",
                available
                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400"
                  : "bg-muted text-muted-foreground",
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "size-1.5 rounded-full",
                  available ? "bg-emerald-500" : "bg-muted-foreground/60",
                )}
              />
              {available ? "Available" : "Out of stock"}
            </span>
          </div>

          <section className={cardClasses}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
                {product.category}
              </span>

              <span
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-medium",
                  available
                    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400"
                    : "bg-muted text-muted-foreground",
                )}
              >
                {available ? "Available" : "Out of stock"}
              </span>
            </div>

            <h1 className="mt-3 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {product.name}
            </h1>

            <p className={cn(metaClasses, "mt-2.5")}>
              {[product.location, product.brand, product.model]
                .filter(Boolean)
                .join("  ·  ")}
              {product.condition ? `  ·  Condition: ${product.condition}` : ""}
            </p>

            {product.description && (
              <p className="mt-4 text-sm leading-relaxed text-muted-foreground whitespace-pre-line">
                {product.description}
              </p>
            )}
          </section>

          {product.terms && (
            <section className={cardClasses}>
              <h2 className="text-sm font-semibold text-foreground">
                Rental terms and conditions
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground whitespace-pre-line">
                {product.terms}
              </p>
            </section>
          )}
        </div>

        {/* Right: booking panel */}

        <aside className="space-y-6 lg:sticky lg:top-6 lg:self-start">
          <section className={cardClasses}>
            {booking ? (
              <div>
                <span className="inline-flex size-10 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
                  <CheckIcon aria-hidden className="size-5" />
                </span>

                <h2 className="mt-3 text-lg font-semibold text-foreground">
                  Booking saved
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Your booking is stored and sent to the owner. Complete the
                  payment to confirm it.
                </p>

                <dl className="mt-4 space-y-2.5 border-t border-border pt-4 text-sm">
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">Listing</dt>
                    <dd className="truncate font-medium text-foreground">
                      {product.name}
                    </dd>
                  </div>

                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">Dates</dt>
                    <dd className="text-right font-medium text-foreground">
                      {booking.startDate && booking.endDate
                        ? `${formatDate(booking.startDate)} – ${formatDate(booking.endDate)}`
                        : "Flexible"}
                    </dd>
                  </div>

                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">Quantity</dt>
                    <dd className="font-medium text-foreground">
                      {booking.quantity}
                    </dd>
                  </div>

                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">Contact</dt>
                    <dd className="font-medium text-foreground">
                      {booking.contact}
                    </dd>
                  </div>

                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">Delivery</dt>
                    <dd className="text-right font-medium text-foreground">
                      {booking.address}
                    </dd>
                  </div>

                  <div className="flex items-baseline justify-between gap-3 border-t border-border pt-3">
                    <dt className="font-semibold text-foreground">Total</dt>
                    <dd className="text-xl font-bold text-foreground">
                      ${booking.total}
                    </dd>
                  </div>

                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">Payment</dt>
                    <dd className="font-medium text-amber-600 dark:text-amber-400">
                      Pending
                    </dd>
                  </div>
                </dl>

                {paymentError && (
                  <p
                    role="alert"
                    className="mt-3 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
                  >
                    {paymentError}
                  </p>
                )}

                <CheckoutButton
                  productName={product.name}
                  amountCents={Math.round(booking.total * 100)}
                  rentalId={booking.rentalId}
                  startDate={booking.startDate}
                  endDate={booking.endDate}
                  quantity={booking.quantity}
                  className="mt-4"
                />

                <button
                  type="button"
                  onClick={editBooking}
                  className={cn(
                    buttonVariants({ variant: "outline" }),
                    "mt-2.5 h-11 w-full",
                  )}
                >
                  Edit details
                </button>

                <Link
                  href="/all-equipment"
                  className={cn(
                    buttonVariants(),
                    "mt-2 h-11 w-full bg-primary text-primary-foreground hover:bg-primary/90",
                  )}
                >
                  Browse more equipment
                </Link>
              </div>
            ) : (
              <form onSubmit={onSubmit} noValidate>
                <p className="text-3xl font-bold text-foreground">
                  ${price}
                  <span className="text-sm font-normal text-muted-foreground">
                    {" "}
                    / {unitLabel(rentType)}
                  </span>
                </p>

                <p className="mt-1 text-xs text-muted-foreground">
                  {available
                    ? `Available quantity: ${quantity}`
                    : "Currently unavailable"}
                </p>

                <div className="mt-5 grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="start-date" className={fieldLabel}>
                      Start date
                    </label>
                    <Input
                      id="start-date"
                      type="date"
                      value={startDate}
                      onChange={(event) => {
                        setStartDate(event.target.value);
                        setFormError(null);
                      }}
                      max={endDate || undefined}
                    />
                  </div>

                  <div>
                    <label htmlFor="end-date" className={fieldLabel}>
                      End date
                    </label>
                    <Input
                      id="end-date"
                      type="date"
                      value={endDate}
                      onChange={(event) => {
                        setEndDate(event.target.value);
                        setFormError(null);
                      }}
                      min={startDate || undefined}
                    />
                  </div>

                  <div>
                    <label htmlFor="booking-quantity" className={fieldLabel}>
                      Quantity
                    </label>
                    <Input
                      id="booking-quantity"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={maxQuantity}
                      value={quantityInput}
                      onChange={(event) => {
                        setQuantityInput(event.target.value);
                        setFormError(null);
                      }}
                      disabled={!available}
                    />
                  </div>

                  <div>
                    <label htmlFor="contact-number" className={fieldLabel}>
                      Contact number
                    </label>
                    <Input
                      id="contact-number"
                      type="tel"
                      inputMode="tel"
                      value={contact}
                      onChange={(event) => {
                        setContact(event.target.value);
                        setFormError(null);
                      }}
                      placeholder="01XXXXXXXXX"
                      disabled={!available}
                    />
                  </div>
                </div>

                <div className="mt-3">
                  <label htmlFor="delivery-address" className={fieldLabel}>
                    Delivery address
                  </label>
                  <Input
                    id="delivery-address"
                    value={address}
                    onChange={(event) => {
                      setAddress(event.target.value);
                      setFormError(null);
                    }}
                    placeholder="Full address"
                    disabled={!available}
                  />
                </div>

                <div className="mt-3">
                  <label htmlFor="booking-notes" className={fieldLabel}>
                    Additional notes
                  </label>
                  <Textarea
                    id="booking-notes"
                    rows={3}
                    value={notes}
                    onChange={(event) => {
                      setNotes(event.target.value);
                      setFormError(null);
                    }}
                    placeholder="Optional"
                    disabled={!available}
                  />
                </div>

                <div className="mt-5 flex items-baseline justify-between gap-3 border-t border-border pt-4">
                  <span className="text-sm font-semibold text-foreground">
                    Total
                  </span>
                  <span className="text-xl font-bold text-foreground">
                    ${total}
                  </span>
                </div>

                <p className="mt-1 text-right text-xs text-muted-foreground">
                  {units} {unitLabel(rentType)}
                  {units === 1 ? "" : "s"} × ${price} × {quantityValue}{" "}
                  {quantityValue === 1 ? "unit" : "units"}
                </p>

                {formError && (
                  <p
                    role="alert"
                    className="mt-3 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
                  >
                    {formError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={!available || isPending || submitting}
                  className="mt-4 h-11 w-full rounded-lg bg-primary text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:pointer-events-none disabled:opacity-50"
                >
                  {submitting
                    ? "Saving your booking..."
                    : isPending
                      ? "Checking login..."
                      : !session
                        ? "Login to Book"
                        : "Book now and pay"}
                </button>

                <button
                  type="button"
                  onClick={onToggleFavorite}
                  aria-pressed={wished}
                  className={cn(
                    buttonVariants({ variant: "outline" }),
                    "mt-2.5 h-11 w-full gap-2",
                  )}
                >
                  <HeartIcon
                    aria-hidden
                    className={cn(
                      "size-4",
                      wished && "fill-red-500 text-red-500",
                    )}
                  />
                  {wished ? "Added to favorites" : "Add to favorites"}
                </button>
              </form>
            )}
          </section>

          {hasOwner && (
            <section className={cardClasses}>
              <div className="flex items-center gap-3">
                {owner?.avatar ? (
                  <img
                    src={owner.avatar}
                    alt=""
                    className="size-11 shrink-0 rounded-full object-cover"
                  />
                ) : (
                  <span
                    aria-hidden
                    className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground"
                  >
                    {(owner?.name ?? "OW")
                      .split(" ")
                      .map((part) => part[0])
                      .slice(0, 2)
                      .join("")
                      .toUpperCase()}
                  </span>
                )}

                <div className="min-w-0">
                  {owner?.name && (
                    <p className="truncate text-sm font-semibold text-foreground">
                      {owner.name}
                    </p>
                  )}
                  {owner?.email && (
                    <a
                      href={`mailto:${owner.email}`}
                      className="block truncate text-sm text-muted-foreground transition-colors hover:text-foreground"
                    >
                      {owner.email}
                    </a>
                  )}
                </div>
              </div>
            </section>
          )}
        </aside>
      </div>

      {/* Detail meta strip — keeps location/type visible on narrow screens */}

      <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <MapPinIcon aria-hidden className="size-4" />
          {product.location}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <TagIcon aria-hidden className="size-4" />
          {rentType} rental
        </span>
        {product.condition && (
          <span className="inline-flex items-center gap-1.5">
            <WrenchIcon aria-hidden className="size-4" />
            {product.condition}
          </span>
        )}
      </div>
    </div>
  );
}
