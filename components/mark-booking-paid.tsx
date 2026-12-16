"use client";

import { useEffect } from "react";

/**
 * Confirms a paid booking with the backend once, after mount. Renders
 * nothing — it exists so the write happens from a POST (see
 * `/api/mark-paid`) rather than during the `/success` render pass, which
 * would re-fire on every refresh and RSC navigation.
 */
export function MarkBookingPaid({ sessionId }: { sessionId: string }) {
  useEffect(() => {
    fetch("/api/mark-paid", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId }),
    }).catch(() => {
      // Best effort: Stripe already holds the money, and the route
      // re-verifies everything server-side if this call never lands.
    });
  }, [sessionId]);

  return null;
}
