import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";

import { auth } from "@/lib/auth";
import { stripe } from "@/lib/stripe";

// Stripe caps a line item at $1,000,000 (100,000,000 cents).
const MAX_AMOUNT_CENTS = 100_000_000;

// Metadata values are capped at 500 characters by Stripe.
const MAX_METADATA_VALUE = 500;

// Only these booking fields travel to Stripe — anything else in the body is
// dropped so the session metadata stays predictable.
const METADATA_FIELDS = [
  "rentalId",
  "startDate",
  "endDate",
  "quantity",
] as const;

type CheckoutBody = {
  productName?: unknown;
  amountCents?: unknown;
  rentalId?: unknown;
  startDate?: unknown;
  endDate?: unknown;
  quantity?: unknown;
};

/** Stripe's errors carry `statusCode`; ordinary errors do not. */
function statusCodeOf(error: unknown): number {
  if (typeof error === "object" && error !== null && "statusCode" in error) {
    const { statusCode } = error as { statusCode?: unknown };
    if (typeof statusCode === "number") return statusCode;
  }

  return 500;
}

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

/**
 * Creates the hosted Stripe Checkout page for a booking that has already been
 * saved. The renter is sent straight to `url`, so this never renders UI.
 */
export async function POST(request: NextRequest) {
  try {
    const requestHeaders = await headers();

    // 1. Only a signed-in renter can pay — Stripe needs to know who is paying.
    const authSession = await auth.api.getSession({ headers: requestHeaders });
    const customerEmail = authSession?.user?.email;

    if (!customerEmail) {
      return NextResponse.json(
        { error: "Please sign in to continue with payment." },
        { status: 401 },
      );
    }

    // 2. Read the booking we are charging for.
    const body = (await request
      .json()
      .catch(() => null)) as CheckoutBody | null;

    const productName =
      typeof body?.productName === "string" ? body.productName.trim() : "";

    const amountCents = Number(body?.amountCents);

    if (!productName) {
      return NextResponse.json(
        { error: "Missing product name." },
        { status: 400 },
      );
    }

    if (!Number.isInteger(amountCents) || amountCents < 50) {
      return NextResponse.json(
        { error: "Invalid payment amount." },
        { status: 400 },
      );
    }

    // A booking with a nonsense date range would exceed Stripe's cap, so it is
    // refused here rather than failing deep inside the Stripe SDK.
    if (amountCents > MAX_AMOUNT_CENTS) {
      return NextResponse.json(
        {
          error:
            "This booking is too large to pay online. Please contact the owner to arrange payment.",
        },
        { status: 400 },
      );
    }

    // 3. Booking facts ride along in metadata so /success can reconcile the
    //    booking without a second lookup.
    const metadata: Record<string, string> = {};

    for (const field of METADATA_FIELDS) {
      const value = body?.[field];

      if (value === undefined || value === null || value === "") continue;

      metadata[field] = String(value).slice(0, MAX_METADATA_VALUE);
    }

    // Used by /success to re-price a retry after the renter cancels.
    metadata.amountCents = String(amountCents);
    metadata.productName = productName.slice(0, MAX_METADATA_VALUE);

    // The site URL drives Stripe's post-payment redirects. Prefer the
    // configured app URL: the request's Origin/Host headers are client
    // input and must not decide where a paid customer is sent.
    const origin = (process.env.BETTER_AUTH_URL || request.nextUrl.origin).replace(
      /\/+$/,
      "",
    );

    // 4. Create the checkout session. A cancelled payment comes back with the
    //    session id so the renter can retry the same booking instead of
    //    filling the form in a second time.
    const session = await stripe.checkout.sessions.create({
      mode: "payment",

      // Prefill the signed-in renter's email.
      customer_email: customerEmail,

      line_items: [
        {
          price_data: {
            currency: "usd",
            unit_amount: amountCents,
            product_data: { name: productName },
          },
          quantity: 1,
        },
      ],

      metadata,

      success_url: `${origin}/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/success?session_id={CHECKOUT_SESSION_ID}&cancelled=1`,

      integration_identifier: "rentora001",
    });

    if (!session.url) {
      throw new Error("Stripe did not return a checkout URL.");
    }

    return NextResponse.json({
      url: session.url,
      sessionId: session.id,
    });
  } catch (err) {
    return NextResponse.json(
      { error: messageOf(err, "We could not start the payment.") },
      { status: statusCodeOf(err) },
    );
  }
}
