import { getTokenFromClient } from "@/lib/getTokenFromClient";

const BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:5000";

/**
 * `POST /payments/checkout-verify` — asks the backend to verify a Stripe
 * checkout session. The Bearer JWT is required: the backend checks that the
 * booking the session pays for belongs to the caller.
 */
export const checkoutVerify = async (sessionId: string) => {
  const token = await getTokenFromClient().catch(() => null);

  const response = await fetch(`${BASE_URL}/payments/checkout-verify`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ sessionId }),
  });
  return response.json();
};
