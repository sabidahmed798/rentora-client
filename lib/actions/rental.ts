import {
  readBody,
  type PaymentStatus,
  type RentalInput,
  type RentalStatus,
} from "@/lib/api/rental";
import { getTokenFromClient } from "@/lib/getTokenFromClient";

const BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:5000";

/** Saves a booking (payment pending) to the database. */
export const applyRental = async (data: RentalInput) => {
  const token = await getTokenFromClient().catch(() => null);

  const response = await fetch(`${BASE_URL}/rental`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    throw new Error(`Booking failed (${response.status})`);
  }

  return readBody(response);
};

/**
 * `PATCH /rental/:id` — flips a booking's lifecycle fields.
 *
 * The backend only ever writes `status` / `paymentStatus` (everything else in
 * a rental is a snapshot taken at booking time) and answers 400 for an empty
 * or unknown-valued patch and 404 for an unknown id — all of which surface
 * here as a thrown error so the caller can roll back its optimistic update.
 */
export const updateRental = async (
  rentalId: string,
  patch: { status?: RentalStatus; paymentStatus?: PaymentStatus },
) => {
  const token = await getTokenFromClient().catch(() => null);

  const response = await fetch(
    `${BASE_URL}/rental/${encodeURIComponent(rentalId)}`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(patch),
    },
  );

  if (!response.ok) {
    throw new Error(`Booking update failed (${response.status})`);
  }

  return readBody(response);
};
