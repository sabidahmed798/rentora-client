/** Everything Stripe needs to price a booking, taken from the booking form. */
export type CheckoutPayload = {
  /** Line item shown on the Stripe page — the listing name. */
  productName: string;
  /** Total in cents. Stripe only accepts whole smallest-unit amounts. */
  amountCents: number;
  /** Booking id, so /success can flip the booking to `paid`. */
  rentalId?: string;
  startDate?: string;
  endDate?: string;
  quantity?: number;
};

/**
 * Asks the app to create a Stripe Checkout session and returns the hosted
 * page URL. Throws with a message safe to show to the renter.
 */
export async function createCheckoutSession(
  payload: CheckoutPayload,
): Promise<string> {
  const response = await fetch("/api/checkout_sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const data = (await response.json().catch(() => null)) as {
    url?: string;
    error?: string;
  } | null;

  if (!response.ok || !data?.url) {
    throw new Error(data?.error ?? "We couldn't start the payment.");
  }

  return data.url;
}
