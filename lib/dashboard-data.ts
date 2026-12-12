import { getproduct, type Product } from "@/lib/api/product";
import { getRentals, type Rental } from "@/lib/api/rental";

/**
 * Everything the owner overview derives its numbers from: the raw listings
 * and bookings, before `lib/owner-scope.ts` narrows them to one account.
 */
export type DashboardData = {
  products: Product[];
  rentals: Rental[];
};

/** Last bundle fetched in this tab. Survives route changes, not a reload. */
let snapshot: DashboardData | null = null;

/** In-flight fetch, so two mounts at once share one round-trip. */
let inflight: Promise<DashboardData> | null = null;

/**
 * The cached bundle, or `null` on the first visit.
 *
 * Callers paint this immediately and then revalidate with
 * `loadDashboardData()`, so a revisit renders without waiting on the network.
 */
export function peekDashboardData(): DashboardData | null {
  return snapshot;
}

/**
 * Fetches the dashboard bundle, joining any request already in flight.
 *
 * There is no expiry here: every page that uses this revalidates on mount, so
 * the snapshot only ever gets served while a refresh is on its way (stale
 * while revalidate). A failed fetch leaves the previous snapshot in place and
 * clears the in-flight marker, so the next mount retries from scratch.
 *
 * `approvedOnly: false` because the overview counts pending and rejected
 * listings — the default catalog query would filter those out and pin both
 * chips to zero.
 */
export function loadDashboardData(): Promise<DashboardData> {
  if (inflight) return inflight;

  const request = Promise.all([
    getproduct({ approvedOnly: false }),
    getRentals(),
  ])
    .then(([products, rentals]) => {
      snapshot = { products, rentals };
      return snapshot;
    })
    .finally(() => {
      inflight = null;
    });

  inflight = request;

  return request;
}
