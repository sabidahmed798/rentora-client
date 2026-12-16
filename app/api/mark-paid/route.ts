import { NextResponse } from "next/server";
import { headers } from "next/headers";

import { auth } from "@/lib/auth";
import { stripe } from "@/lib/stripe";
import { getTokenFromServer } from "@/lib/getTokenFromServer";

const BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:5000";

/**
 * `POST /api/mark-paid` — flips a booking to `paid` after Stripe confirmed
 * the money arrived. The mutation lives behind a POST (called once from
 * `/success` after mount) instead of the page's render pass, so refreshing,
 * back/forward or an RSC re-navigation never re-fires a write on a GET.
 *
 * Every call re-verifies the session against Stripe: the caller must be
 * signed in, the checkout session must actually be paid, and it must have
 * been created for the caller's own email. Best effort afterwards — if the
 * backend is down the renter still sees a confirmed payment and the owner
 * can flip the column by hand; Stripe is the source of truth.
 */
export async function POST(request: Request) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    const callerEmail = session?.user?.email;

    if (!callerEmail) {
      return NextResponse.json(
        { error: "Please sign in to continue." },
        { status: 401 },
      );
    }

    const body = (await request.json().catch(() => null)) as {
      sessionId?: unknown;
    } | null;

    const sessionId =
      typeof body?.sessionId === "string" ? body.sessionId.trim() : "";

    if (!sessionId) {
      return NextResponse.json(
        { error: "Missing checkout session." },
        { status: 400 },
      );
    }

    const checkout = await stripe.checkout.sessions.retrieve(sessionId);

    if (checkout.payment_status !== "paid") {
      return NextResponse.json(
        { error: "This payment has not completed yet." },
        { status: 409 },
      );
    }

    const customerEmail =
      checkout.customer_details?.email || checkout.customer_email || "";

    if (customerEmail.toLowerCase() !== callerEmail.toLowerCase()) {
      return NextResponse.json(
        { error: "This payment belongs to another account." },
        { status: 403 },
      );
    }

    const rentalId = checkout.metadata?.rentalId;

    if (rentalId) {
      try {
        // The JWT comes from the request's session cookie so the backend's
        // ownership check on PATCH /rental/:id can pass.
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

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message =
      err instanceof Error && err.message
        ? err.message
        : "We could not confirm that payment.";

    return NextResponse.json({ error: message }, { status: 500 });
  }
}
