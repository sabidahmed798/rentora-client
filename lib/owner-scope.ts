import { productId, type Product } from "@/lib/api/product";
import type { Rental } from "@/lib/api/rental";

/**
 * The bits of the signed-in account needed to scope owner data.
 *
 * better-auth's client session type collapses in this repo, so callers narrow
 * their own session shape and pass it in here.
 */
export type AccountScope = {
  id?: string;
  email?: string;
};

export function toText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Listings that belong to the account.
 *
 * Attribution is best-effort because older documents carry no owner at all:
 * when no listing records one, everything is returned — that matches what the
 * "My Equipment" table shows.
 */
export function ownedProducts(
  products: Product[],
  account: AccountScope,
): Product[] {
  const email = toText(account.email).toLowerCase();

  const productsWithOwner = products.filter(
    (product) => toText(product.owner?.email) || toText(product.owner?.name),
  );

  if (productsWithOwner.length === 0) return products;

  return products.filter(
    (product) => toText(product.owner?.email).toLowerCase() === email,
  );
}

/**
 * Bookings for the account's listings, given the already-scoped
 * `ownedProducts` result.
 *
 * Order of preference: the booking's own owner fields, then its product id,
 * and nothing when other owners' bookings are present but none match.
 */
export function ownedRentals(
  rentals: Rental[],
  account: AccountScope,
  products: Product[],
): Rental[] {
  const userId = toText(account.id);
  const email = toText(account.email).toLowerCase();

  const ownedIds = new Set(
    products
      .map((product) => productId(product))
      .filter((id): id is string => Boolean(id)),
  );

  const rentalsWithOwner = rentals.filter(
    (rental) => toText(rental.ownerId) || toText(rental.ownerEmail),
  );
  const byOwner = rentalsWithOwner.filter(
    (rental) =>
      (toText(rental.ownerId) && toText(rental.ownerId) === userId) ||
      toText(rental.ownerEmail).toLowerCase() === email,
  );
  const byProduct = rentals.filter((rental) =>
    ownedIds.has(toText(rental.productId)),
  );

  if (byOwner.length > 0) return byOwner;
  if (rentalsWithOwner.length > 0) return [];
  return byProduct;
}
