import { getTokenFromClient } from "@/lib/getTokenFromClient";

const BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:5000";

/** Booking lifecycle, from the renter's request to the equipment coming back. */
export type RentalStatus = "pending" | "confirmed" | "completed" | "cancelled";

/**
 * Payment state. There is no payment provider wired up yet (no Stripe keys,
 * no payment route on the backend), so this is a plain flag the owner flips
 * once the money is in.
 */
export type PaymentStatus = "unpaid" | "paid";

/**
 * A document in the `rental` collection. `POST /rental` stores `req.body`
 * verbatim, so everything below is whatever the client chose to send.
 *
 * Field groups:
 *
 * - **Renter** — `userId` / `email` / `customerName` come from the better-auth
 *   session when the booking is made. `customerName` is denormalised so the
 *   CUSTOMER column never has to join against `/users`.
 * - **Listing snapshot** — `productId` / `productName` / `productImage` /
 *   `productCategory` are copied at booking time so the table renders without
 *   a product lookup and stays truthful if the listing is later edited.
 * - **Owner** — `ownerId` / `ownerEmail` / `ownerName` are optional: listings
 *   created before ownership was tracked store no owner at all, and the
 *   booking form can only copy them when `product.owner` is present. Once
 *   products carry an owner, these are what "My equipment rental" filters on.
 * - **Terms** — dates plus the quantity/billing breakdown, so `total` can be
 *   audited (`units × unitPrice × quantity`) instead of being a bare number.
 * - **Contact** — what the renter typed into the booking form.
 * - **Lifecycle** — `status` (owner action) and `paymentStatus` (money) are
 *   separate columns in the dashboard, so they are separate fields here.
 */
export type Rental = {
  /** Mongo document id. */
  _id?: string;
  /** Same id in `id` form — some payloads use one, some the other. */
  id?: string;

  // Renter (better-auth session at booking time)
  userId: string;
  email: string;
  customerName: string;

  // Listing snapshot
  productId: string;
  productName: string;
  productImage?: string | null;
  productCategory?: string;

  // Owner — only present when the listing records its owner
  ownerId?: string;
  ownerEmail?: string;
  ownerName?: string;

  // Rental terms
  /** `YYYY-MM-DD`. */
  startDate: string;
  /** `YYYY-MM-DD`. */
  endDate: string;
  /** Whole days inclusive, derived from the dates when not stored. */
  durationDays: number;
  /** Units rented. */
  quantity: number;
  /** Billing units for the listing's rent type (days / weeks / months). */
  units: number;
  /** Price per billing unit at booking time. */
  unitPrice: number;
  /** Amount to pay: `units × unitPrice × quantity`. */
  total: number;

  // Contact & delivery
  contact: string;
  address: string;
  notes: string;

  // Lifecycle
  status: RentalStatus;
  paymentStatus: PaymentStatus;

  createdAt?: string;
  updatedAt?: string;
};

/** What the booking form sends to `POST /rental` — no ids or timestamps. */
export type RentalInput = Omit<
  Rental,
  "_id" | "id" | "createdAt" | "updatedAt"
>;

/** Whole days between two `YYYY-MM-DD` strings, counting both ends. */
export function rentalDays(start: string, end: string): number | null {
  if (!start || !end) return null;

  const from = new Date(`${start}T00:00:00`);
  const to = new Date(`${end}T00:00:00`);

  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return null;

  const diff = Math.round((to.getTime() - from.getTime()) / 86_400_000);
  if (diff < 0) return null;

  return diff + 1;
}

/**
 * Reads a response body without assuming JSON — this backend answers some
 * routes with plain text ("rental added successfully").
 */
export async function readBody(response: Response): Promise<unknown> {
  const text = await response.text();

  if (!text) return null;

  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function toNumber(value: unknown, fallback: number): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function toText(value: unknown, fallback = ""): string {
  if (value === null || value === undefined) return fallback;
  return String(value).trim() || fallback;
}

function toChoice<T extends string>(
  value: unknown,
  choices: readonly T[],
  fallback: T,
): T {
  const match = choices.find(
    (choice) =>
      choice.toLowerCase() === toText(value).toLowerCase(),
  );
  return match ?? fallback;
}

/** Coerces a stored date (string or Date) into `YYYY-MM-DD`. */
function toDateOnly(value: unknown): string {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime())
      ? ""
      : value.toISOString().slice(0, 10);
  }

  const text = toText(value);
  if (!text) return "";

  const parsed = new Date(text.length <= 10 ? `${text}T00:00:00` : text);
  if (Number.isNaN(parsed.getTime())) return text;

  return parsed.toISOString().slice(0, 10);
}

const rentalStatuses = [
  "pending",
  "confirmed",
  "completed",
  "cancelled",
] as const;

const paymentStatuses = ["unpaid", "paid"] as const;

/** Unwraps the different response shapes a list endpoint may return. */
export function unwrapRentals(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;

  if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>;
    const candidate =
      record.rentals ?? record.items ?? record.data ?? record.results;
    if (Array.isArray(candidate)) return candidate;
  }

  return [];
}

/**
 * Mongo documents are loosely typed and older bookings may miss the newer
 * fields, so every value is coerced instead of trusting the payload shape.
 */
export function normalizeRentals(payload: unknown): Rental[] {
  return unwrapRentals(payload)
    .filter(
      (item): item is Record<string, unknown> =>
        typeof item === "object" && item !== null,
    )
    .map((item) => {
      const startDate = toDateOnly(item.startDate);
      const endDate = toDateOnly(item.endDate);
      const storedDays = toNumber(item.durationDays, 0);
      const derivedDays = rentalDays(startDate, endDate);
      const id = toText(item._id) || toText(item.id);

      return {
        _id: toText(item._id) || (id || undefined),
        id: id || undefined,

        userId: toText(item.userId),
        email: toText(item.email),
        customerName: toText(item.customerName) || toText(item.userName) ||
          toText(item.email) || "Unknown customer",

        productId: toText(item.productId),
        productName: toText(item.productName) || "Untitled equipment",
        productImage:
          typeof item.productImage === "string" ? item.productImage : null,
        productCategory: toText(item.productCategory),

        ownerId: toText(item.ownerId) || undefined,
        ownerEmail: toText(item.ownerEmail) || undefined,
        ownerName: toText(item.ownerName) || undefined,

        startDate,
        endDate,
        durationDays: storedDays > 0 ? storedDays : (derivedDays ?? 0),
        quantity: Math.max(1, toNumber(item.quantity, 1)),
        units: Math.max(1, toNumber(item.units, 1)),
        unitPrice: toNumber(item.unitPrice, 0),
        total: toNumber(item.total, 0),

        contact: toText(item.contact),
        address: toText(item.address),
        notes: toText(item.notes),

        status: toChoice(item.status, rentalStatuses, "pending"),
        paymentStatus: toChoice(item.paymentStatus, paymentStatuses, "unpaid"),

        createdAt: toText(item.createdAt) || undefined,
        updatedAt: toText(item.updatedAt) || undefined,
      } satisfies Rental;
    });
}

/**
 * Loads every booking the caller is allowed to see — the backend scopes the
 * list to the verified JWT (own bookings + bookings on owned listings;
 * admins get everything), so the Bearer token rides along here. The token
 * comes from better-auth's `/token` endpoint (session cookie, no storage).
 */
export const getRentals = async (): Promise<Rental[]> => {
  const token = await getTokenFromClient().catch(() => null);

  const res = await fetch(`${BASE_URL}/rental`, {
    cache: "no-store",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!res.ok) {
    throw new Error(`Failed to load rentals (${res.status})`);
  }

  return normalizeRentals(await readBody(res));
};
