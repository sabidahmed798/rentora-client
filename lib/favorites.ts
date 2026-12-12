"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * A listing the signed-in customer saved from the catalog or the detail page.
 *
 * Only the id is stored: the favorites table joins it against `GET /product`
 * so the name, price and image are never stale. `addedAt` exists purely to
 * order the table (newest save first).
 */
export type FavoriteEntry = {
  productId: string;
  /** ISO timestamp of when the listing was saved. */
  addedAt: string;
};

const STORAGE_PREFIX = "rentora:favorites:";

/** Fired in the writing tab so every mounted list re-reads its bucket. */
const CHANGE_EVENT = "rentora:favorites:changed";

/**
 * One bucket per customer, so two accounts on the same browser never see each
 * other's favorites. Signed out there is no bucket — favorites are a
 * customer-only feature, and callers are expected to send the user to login
 * instead of writing to a shared guest key.
 */
function storageKey(owner: string | null | undefined): string | null {
  const identity = owner?.trim().toLowerCase();
  return identity ? `${STORAGE_PREFIX}${identity}` : null;
}

/** Accepts the stored object shape and the bare-id shape alike. */
function normalizeEntry(value: unknown): FavoriteEntry | null {
  if (typeof value === "string") {
    const productId = value.trim();
    return productId ? { productId, addedAt: "" } : null;
  }

  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const productId =
      typeof record.productId === "string" ? record.productId.trim() : "";
    const addedAt = typeof record.addedAt === "string" ? record.addedAt : "";

    if (productId) return { productId, addedAt };
  }

  return null;
}

/** Reads one customer's favorites. Corrupt or unreadable storage reads as empty. */
function readFavorites(key: string | null): FavoriteEntry[] {
  if (!key || typeof window === "undefined") return [];

  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const seen = new Set<string>();
    const entries: FavoriteEntry[] = [];

    for (const value of parsed) {
      const entry = normalizeEntry(value);
      if (!entry || seen.has(entry.productId)) continue;

      seen.add(entry.productId);
      entries.push(entry);
    }

    return entries;
  } catch {
    return [];
  }
}

/**
 * Persists a bucket and pings every mounted consumer. Failing to write (quota,
 * private mode) skips the event rather than announcing a change that did not
 * land on disk.
 */
function writeFavorites(key: string | null, entries: FavoriteEntry[]): void {
  if (!key || typeof window === "undefined") return;

  try {
    window.localStorage.setItem(key, JSON.stringify(entries));
  } catch {
    return;
  }

  window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
}

export type FavoritesStore = {
  /** Saved listings, newest save first. */
  entries: FavoriteEntry[];
  has: (productId?: string | null) => boolean;
  add: (productId: string) => void;
  remove: (productId: string) => void;
  toggle: (productId: string) => void;
};

/**
 * Live view of one customer's favorites.
 *
 * `owner` is the better-auth user id (falling back to the email), or `null`
 * while signed out — every mutation then no-ops. Each hook instance reads the
 * bucket on mount and re-reads it whenever any instance writes, so a heart in
 * the catalog and the favorites table stay in step without a shared store.
 */
export function useFavorites(owner: string | null | undefined): FavoritesStore {
  const key = storageKey(owner);
  const [entries, setEntries] = useState<FavoriteEntry[]>([]);

  useEffect(() => {
    const refresh = () => setEntries(readFavorites(key));

    refresh();

    // Other tabs write through `storage`; this tab never sees its own writes,
    // hence the custom event.
    const onStorage = (event: StorageEvent) => {
      if (event.key && event.key !== key) return;
      refresh();
    };

    window.addEventListener(CHANGE_EVENT, refresh);
    window.addEventListener("storage", onStorage);

    return () => {
      window.removeEventListener(CHANGE_EVENT, refresh);
      window.removeEventListener("storage", onStorage);
    };
  }, [key]);

  // Always re-read inside the mutation instead of trusting `entries`, so two
  // clicks in the same tick cannot drop a listing added between renders.
  const add = useCallback(
    (productId: string) => {
      const id = productId.trim();
      if (!id || !key) return;

      const current = readFavorites(key);
      if (current.some((entry) => entry.productId === id)) return;

      writeFavorites(key, [
        { productId: id, addedAt: new Date().toISOString() },
        ...current,
      ]);
    },
    [key],
  );

  const remove = useCallback(
    (productId: string) => {
      const id = productId.trim();
      if (!id || !key) return;

      const current = readFavorites(key);
      const next = current.filter((entry) => entry.productId !== id);
      if (next.length === current.length) return;

      writeFavorites(key, next);
    },
    [key],
  );

  const toggle = useCallback(
    (productId: string) => {
      const id = productId.trim();
      if (!id || !key) return;

      const current = readFavorites(key);
      const saved = current.some((entry) => entry.productId === id);

      writeFavorites(
        key,
        saved
          ? current.filter((entry) => entry.productId !== id)
          : [{ productId: id, addedAt: new Date().toISOString() }, ...current],
      );
    },
    [key],
  );

  const has = useCallback(
    (productId?: string | null) =>
      Boolean(productId) &&
      entries.some((entry) => entry.productId === productId),
    [entries],
  );

  return { entries, has, add, remove, toggle };
}
