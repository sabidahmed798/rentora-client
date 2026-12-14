import type { Metadata } from "next";
import Link from "next/link";
import { CheckIcon, ClockIcon } from "lucide-react";
import { cn } from "cn";

import { buttonVariants } from "@/components/ui/button";
import { CheckoutButton } from "@/components/checkout-button";
import { stripe } from "@/lib/stripe";
import { getTokenFromServer } from "@/lib/getTokenFromServer";

export const metadata: Metadata = {
  title: "Payment",
  description: "Confirm the payment for your equipment booking.",
};

const BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:5000";

const cardClasses = "rounded-2xl border border-border bg-card p-6";

type Props = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

/** `searchParams` values arrive as `string | string[] | undefined`. */
function first(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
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

function formatAmount(amountCents: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency.toUpperCase(),
    }).format(amountCents / 100);
  } catch {
    return `$${(amountCents / 100).toFixed(2)}`;
  }
}

/**
 * Flips the booking to `paid`. Best effort: if the backend is down the renter
 * still sees a confirmed payment, and the owner can flip the column by hand —
 * Stripe is the source of truth for whether the money arrived.
 */
async function markBookingPaid(rentalId: string | undefined) {
  if (!rentalId) return;

  try {
    // Server component: the JWT comes from the request's session cookie so
    // the backend's ownership check on PATCH /rental/:id can pass.
    const token = await getTokenFromServer().catch(() => null);

    await fetch(`${BASE_URL}/rental/${encodeURIComponent(rentalId)}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ paymentStatus: "paid" }),
      cache: "no-store",
    });
  } catch (err) {
    console.error("Could not mark booking as paid:", err);
  }
}

export default async function SuccessPage({ searchParams }: Props) {
  const params = await searchParams;
  const sessionId = first(params.session_id);
  const cancelled = first(params.cancelled) === "1";

  if (!sessionId) {
    return (
      <section className="bg-background">
        <div className="mx-auto max-w-xl px-4 py-14 sm:px-6">
          <div className={cardClasses}>
            <h1 className="text-xl font-bold text-foreground">
              We couldn&apos;t find that payment
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              This page only works when it is opened from Stripe after a
              booking.
            </p>
            <Link
              href="/all-equipment"
              className={cn(buttonVariants(), "mt-5 h-11 w-full")}
            >
              Browse equipment
            </Link>
          </div>
        </div>
      </section>
    );
  }

  let session;
  try {
    session = await stripe.checkout.sessions.retrieve(sessionId);
  } catch (err) {
    console.error("Could not load checkout session:", err);
    return (
      <section className="bg-background">
        <div className="mx-auto max-w-xl px-4 py-14 sm:px-6">
          <div className={cardClasses}>
            <h1 className="text-xl font-bold text-foreground">
              We couldn&apos;t verify that payment
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Something went wrong while talking to Stripe. Nothing was charged
              twice — try again from your booking.
            </p>
            <Link
              href="/all-equipment"
              className={cn(buttonVariants(), "mt-5 h-11 w-full")}
            >
              Browse equipment
            </Link>
          </div>
        </div>
      </section>
    );
  }

  const metadata = session.metadata ?? {};
  const customerEmail =
    session.customer_details?.email || session.customer_email || "";
  const paid = session.payment_status === "paid";

  const rentalId = metadata.rentalId || undefined;
  const productName = metadata.productName || "Equipment rental";
  const startDate = metadata.startDate || "";
  const endDate = metadata.endDate || "";
  const quantity = Number(metadata.quantity) || undefined;
  const amountCents = Number(metadata.amountCents) || session.amount_total || 0;
  const currency = session.currency || "usd";

  if (paid) await markBookingPaid(rentalId);

  return (
    <section className="bg-background">
      <div className="mx-auto max-w-xl px-4 py-14 sm:px-6">
        <div className={cardClasses}>
          <span
            className={cn(
              "inline-flex size-10 items-center justify-center rounded-full",
              paid
                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400"
                : "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400",
            )}
          >
            {paid ? (
              <CheckIcon aria-hidden className="size-5" />
            ) : (
              <ClockIcon aria-hidden className="size-5" />
            )}
          </span>

          <h1 className="mt-3 text-xl font-bold text-foreground">
            {paid ? "Payment confirmed" : "Payment not completed"}
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {paid
              ? "Your booking is paid for and on its way to the owner."
              : cancelled
                ? "You didn't finish paying. Your booking is saved and still waiting for payment."
                : "Your booking is saved and still waiting for payment."}
          </p>

          <dl className="mt-5 space-y-2.5 border-t border-border pt-4 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Customer Email</dt>
              <dd className="break-all text-right font-medium text-foreground">
                {customerEmail || "Email not available"}
              </dd>
            </div>

            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Listing</dt>
              <dd className="truncate text-right font-medium text-foreground">
                {productName}
              </dd>
            </div>

            {startDate && endDate && (
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Dates</dt>
                <dd className="text-right font-medium text-foreground">
                  {formatDate(startDate)} – {formatDate(endDate)}
                </dd>
              </div>
            )}

            {quantity && (
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Quantity</dt>
                <dd className="font-medium text-foreground">{quantity}</dd>
              </div>
            )}

            <div className="flex items-baseline justify-between gap-3 border-t border-border pt-3">
              <dt className="font-semibold text-foreground">
                {paid ? "Amount paid" : "Amount due"}
              </dt>
              <dd className="text-xl font-bold text-foreground">
                {formatAmount(amountCents, currency)}
              </dd>
            </div>

            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Payment</dt>
              <dd
                className={cn(
                  "font-medium",
                  paid
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-amber-600 dark:text-amber-400",
                )}
              >
                {paid ? "Paid" : "Pending"}
              </dd>
            </div>
          </dl>

          {!paid && (
            <div className="mt-5">
              <CheckoutButton
                productName={productName}
                amountCents={amountCents}
                rentalId={rentalId}
                startDate={startDate}
                endDate={endDate}
                quantity={quantity}
                label="Complete payment"
              />
            </div>
          )}

          <div className="mt-5 space-y-2.5 border-t border-border pt-4">
            <Link
              href="/dashboard/customer"
              className={cn(buttonVariants(), "h-11 w-full")}
            >
              View my rentals
            </Link>
            <Link
              href="/all-equipment"
              className={cn(
                buttonVariants({ variant: "outline" }),
                "h-11 w-full",
              )}
            >
              Browse more equipment
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
