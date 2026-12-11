"use client";

import { useState } from "react";
import { cn } from "cn";

import { buttonVariants } from "@/components/ui/button";
import {
  createCheckoutSession,
  type CheckoutPayload,
} from "@/lib/api/checkout";

type Props = CheckoutPayload & {
  /** Idle-state label. */
  label?: string;
  className?: string;
};

/**
 * Sends the renter to the hosted Stripe Checkout page for an already-saved
 * booking. Used both to retry after a failed start and to pay a booking the
 * renter walked away from.
 */
export function CheckoutButton({ label = "Pay now", className, ...payload }: Props) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function startPayment() {
    if (pending) return;

    setPending(true);
    setError(null);

    try {
      window.location.assign(await createCheckoutSession(payload));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "We couldn't start the payment.",
      );
      setPending(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={startPayment}
        disabled={pending}
        className={cn(
          buttonVariants(),
          "h-11 w-full bg-primary text-primary-foreground hover:bg-primary/90",
          className,
        )}
      >
        {pending ? "Redirecting to payment..." : label}
      </button>

      {error && (
        <p
          role="alert"
          className="mt-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </p>
      )}
    </div>
  );
}
