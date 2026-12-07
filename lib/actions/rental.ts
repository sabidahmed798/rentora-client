import { readBody, type RentalInput } from "@/lib/api/rental";

const BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:5000";

export const getRentalById = async (rentalId: string) => {
  const response = await fetch(`${BASE_URL}/rentals`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ rentalId }),
  });
  return readBody(response);
};

/** Saves a booking (payment pending) to the database. */
export const applyRental = async (data: RentalInput) => {
  const response = await fetch(`${BASE_URL}/rental`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    throw new Error(`Booking failed (${response.status})`);
  }

  return readBody(response);
};
