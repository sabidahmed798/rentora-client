"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BoxesIcon, MoonIcon, SunIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { cn } from "cn";

import { authClient } from "@/lib/auth-client";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getproduct, type Product } from "@/lib/api/product";
import { useFavorites, type FavoriteEntry } from "@/lib/favorites";

function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  return (
    <Button
      variant="outline"
      size="icon"
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      onClick={() => setTheme(isDark ? "light" : "dark")}
    >
      <SunIcon className="hidden dark:block" />
      <MoonIcon className="block dark:hidden" />
    </Button>
  );
}

const columns = [
  "Equipment",
  "Price",
  "Location",
  "Availability",
  "Saved On",
  "Actions",
] as const;

type Availability = { label: string; className: string };

const availabilityStyles: Record<"available" | "out" | "unavailable", Availability> = {
  available: {
    label: "Available",
    className:
      "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400",
  },
  out: {
    label: "Out of stock",
    className:
      "bg-muted text-muted-foreground dark:bg-muted/40 dark:text-muted-foreground",
  },
  unavailable: {
    label: "Unavailable",
    className:
      "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400",
  },
};

/**
 * Pending/rejected listings were pulled from the catalog after the customer
 * saved them, so they are labeled by state rather than by stock count.
 */
function availabilityOf(product: Product): Availability {
  const status = product.status?.trim().toLowerCase();
  if (status && status !== "approved") return availabilityStyles.unavailable;

  const quantity = Number(product.quantity);
  if (!Number.isFinite(quantity) || quantity <= 0) {
    return availabilityStyles.out;
  }

  return availabilityStyles.available;
}

/** `12 Nov 2026` from a stored ISO string; `—` when missing or unparseable. */
function formatDate(value?: string): string {
  if (!value) return "—";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Accepts a string, a `{ url }` object, or an array of either. */
function resolveImage(product: Product): string | null {
  const candidates: unknown[] = [
    product.image,
    product.imageUrl,
    ...(product.images ?? []),
  ];

  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) {
      return candidate.trim();
    }

    if (candidate && typeof candidate === "object" && "url" in candidate) {
      const url = (candidate as { url?: unknown }).url;
      if (typeof url === "string" && url.trim()) return url.trim();
    }
  }

  return null;
}

/** Mongo documents use `_id`, older payloads use `id` — either works as a key. */
function productKey(product: Product): string {
  return product._id ?? product.id ?? "";
}

function initialsOf(name?: string | null): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);

  if (parts.length === 0) return "";

  return parts
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

const MyFavoritesPage = () => {
  // The catalog answer is tagged with the identity it was fetched for, so a
  // signed-out visitor — or an account switch — never reads another
  // account's rows, and there is nothing to clear in an effect.
  const [loaded, setLoaded] = useState<{
    owner: string;
    products: Product[] | null;
    error: string | null;
  } | null>(null);

  // better-auth's client session type collapses to `never` in this repo, so
  // the shape is narrowed here (same workaround as DashboardSidber.tsx).
  const { data: sessionData, isPending } = authClient.useSession();
  const session = sessionData as
    | { user?: { id?: string; email?: string; name?: string } }
    | null;
  const userId = session?.user?.id;
  const userEmail = session?.user?.email?.toLowerCase();
  const owner = userId ?? userEmail ?? null;

  const { entries, remove } = useFavorites(owner);

  const signedIn = Boolean(owner);

  const products = loaded?.owner === owner ? loaded.products : null;
  const error = loaded?.owner === owner ? loaded.error : null;

  // Favorites are stored per customer, so there is nothing to fetch until the
  // session resolves and nothing to show until it is signed in.
  useEffect(() => {
    let cancelled = false;

    if (isPending || !owner) return;

    const fetchProducts = async () => {
      try {
        // `approvedOnly: false` so a listing the customer saved but the owner
        // later pulled still renders (labeled "Unavailable") instead of
        // vanishing from the table.
        const list = await getproduct({ approvedOnly: false });

        if (!cancelled) setLoaded({ owner, products: list, error: null });
      } catch {
        if (!cancelled) {
          setLoaded({
            owner,
            products: null,
            error: "We couldn't load your favorites. Please try again.",
          });
        }
      }
    };

    fetchProducts();

    return () => {
      cancelled = true;
    };
  }, [isPending, owner]);

  /** Entries whose listing is gone for good, dropped from storage once the
   *  catalog has answered — a failed fetch never reaches this effect. */
  useEffect(() => {
    if (!products || products.length === 0) return;

    const known = new Set<string>();
    for (const product of products) {
      const id = productKey(product);
      if (id) known.add(id);
    }

    for (const entry of entries) {
      if (!known.has(entry.productId)) remove(entry.productId);
    }
  }, [products, entries, remove]);

  // Newest save first: `add` prepends, so the stored order is already newest
  // first, but a re-saved listing moves back to the top.
  const rows = useMemo(() => {
    if (!products) return [];

    const byId = new Map<string, Product>();
    for (const product of products) {
      const id = productKey(product);
      if (id) byId.set(id, product);
    }

    return entries
      .map((entry) => ({ entry, product: byId.get(entry.productId) }))
      .filter(
        (row): row is { entry: FavoriteEntry; product: Product } =>
          Boolean(row.product),
      );
  }, [products, entries]);

  const loading =
    isPending || (signedIn && products === null && error === null);

  function handleRemove(product: Product) {
    const id = productKey(product);
    if (!id) return;

    remove(id);

    toast.add({
      type: "success",
      title: "Removed from favorites",
      description: `${product.name} is no longer in your favorites.`,
    });
  }

  const avatarInitials = initialsOf(session?.user?.name) || "AB";

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl leading-tight font-bold tracking-tight text-foreground sm:text-3xl">
            Favorites
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Customer dashboard
          </p>
        </div>
        {/* ml-auto keeps these right-aligned when the title forces a wrap. */}
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <ThemeToggle />
          <span
            aria-label="Account"
            className="flex size-9 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground"
          >
            {avatarInitials}
          </span>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-4 sm:p-6">
        {loading ? (
          <div
            role="status"
            className="rounded-xl border border-dashed border-border px-6 py-14 text-center"
          >
            <p className="font-medium text-foreground">
              Loading your favorites…
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Fetching the equipment you saved.
            </p>
          </div>
        ) : error ? (
          <div
            role="alert"
            className="rounded-xl border border-dashed border-border px-6 py-14 text-center"
          >
            <p className="font-medium text-foreground">Something went wrong</p>
            <p className="mt-1 text-sm text-muted-foreground">{error}</p>
          </div>
        ) : !signedIn ? (
          <div
            className="rounded-xl border border-dashed border-border px-6 py-14 text-center"
          >
            <p className="font-medium text-foreground">
              Sign in to see your favorites
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Equipment you save shows up here once you&apos;re logged in.
            </p>
            <Link
              href="/login?redirect=/dashboard/customer/favorites"
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "mt-4 rounded-lg",
              )}
            >
              Sign in
            </Link>
          </div>
        ) : rows.length === 0 ? (
          <div
            className="rounded-xl border border-dashed border-border px-6 py-14 text-center"
          >
            <p className="font-medium text-foreground">No favorites yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Save equipment you like and it will show up here.
            </p>
            <Link
              href="/all-equipment"
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "mt-4 rounded-lg",
              )}
            >
              Browse equipment
            </Link>
          </div>
        ) : (
          <>
            {/* Desktop / tablet — table. The shadcn Table scrolls its own
                container, so it degrades gracefully on narrow tablets. */}
            <div className="hidden md:block">
              <Table className="min-w-[860px]">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    {columns.map((column) => (
                      <TableHead
                        key={column}
                        className="h-11 px-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase last:text-right"
                      >
                        {column}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map(({ entry, product }) => {
                    const id = productKey(product);
                    const image = resolveImage(product);
                    const availability = availabilityOf(product);

                    return (
                      <TableRow key={id || entry.productId}>
                        <TableCell className="px-3 py-4">
                          <div className="flex items-center gap-3">
                            {image ? (
                              <img
                                src={image}
                                alt=""
                                className="size-10 shrink-0 rounded-md border border-border object-cover"
                              />
                            ) : (
                              <span
                                aria-hidden
                                className="flex size-10 shrink-0 items-center justify-center rounded-md border border-border bg-muted"
                              >
                                <BoxesIcon className="size-5 text-muted-foreground/60" />
                              </span>
                            )}
                            <div className="min-w-0">
                              <p className="font-medium break-words text-foreground">
                                {product.name}
                              </p>
                              <p className="mt-0.5 text-xs break-words text-muted-foreground">
                                {product.category || "Equipment"}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="px-3 py-4 font-medium whitespace-nowrap text-foreground">
                          ${Number(product.price) || 0}
                          <span className="text-xs font-normal text-muted-foreground">
                            {" "}
                            / {product.rentType?.toLowerCase() ?? "day"}
                          </span>
                        </TableCell>
                        <TableCell className="px-3 py-4 whitespace-nowrap text-muted-foreground">
                          {product.location || "Location not set"}
                        </TableCell>
                        <TableCell className="px-3 py-4">
                          <Badge
                            className={cn(
                              "h-7 rounded-full px-3 font-medium",
                              availability.className,
                            )}
                          >
                            {availability.label}
                          </Badge>
                        </TableCell>
                        <TableCell className="px-3 py-4 whitespace-nowrap text-muted-foreground">
                          {formatDate(entry.addedAt)}
                        </TableCell>
                        <TableCell className="px-3 py-4">
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            <Link
                              href={`/all-equipment/${id}`}
                              className={buttonVariants({
                                variant: "outline",
                                size: "sm",
                                className: cn(
                                  "rounded-lg border-primary/40 text-primary hover:bg-primary/10 hover:text-primary",
                                ),
                              })}
                            >
                              View Details
                            </Link>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="rounded-lg border-destructive/40 text-destructive hover:bg-destructive/10"
                              onClick={() => handleRemove(product)}
                            >
                              Remove Favorite
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            {/* Mobile — stacked cards */}
            <ul className="space-y-4 md:hidden">
              {rows.map(({ entry, product }) => {
                const id = productKey(product);
                const image = resolveImage(product);
                const availability = availabilityOf(product);

                return (
                  <li
                    key={id || entry.productId}
                    className="rounded-xl border border-border p-4"
                  >
                    <div className="flex items-start gap-3">
                      {image ? (
                        <img
                          src={image}
                          alt=""
                          className="size-12 shrink-0 rounded-md border border-border object-cover"
                        />
                      ) : (
                        <span
                          aria-hidden
                          className="flex size-12 shrink-0 items-center justify-center rounded-md border border-border bg-muted"
                        >
                          <BoxesIcon className="size-5 text-muted-foreground/60" />
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-foreground">
                          {product.name}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {product.category || "Equipment"}
                        </p>
                      </div>
                      <Badge
                        className={cn(
                          "h-7 shrink-0 rounded-full px-3 font-medium",
                          availability.className,
                        )}
                      >
                        {availability.label}
                      </Badge>
                    </div>

                    <dl className="mt-3 grid grid-cols-2 gap-x-2 gap-y-3 text-sm">
                      <div>
                        <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                          Price
                        </dt>
                        <dd className="mt-1 text-foreground">
                          ${Number(product.price) || 0}
                          <span className="text-xs font-normal text-muted-foreground">
                            {" "}
                            / {product.rentType?.toLowerCase() ?? "day"}
                          </span>
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                          Location
                        </dt>
                        <dd className="mt-1 truncate text-foreground">
                          {product.location || "Location not set"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                          Saved On
                        </dt>
                        <dd className="mt-1 text-foreground">
                          {formatDate(entry.addedAt)}
                        </dd>
                      </div>
                    </dl>

                    <div className="mt-4 flex flex-wrap gap-2">
                      <Link
                        href={`/all-equipment/${id}`}
                        className={buttonVariants({
                          variant: "outline",
                          size: "sm",
                          className: cn(
                            "rounded-lg border-primary/40 text-primary hover:bg-primary/10 hover:text-primary",
                          ),
                        })}
                      >
                        View Details
                      </Link>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="rounded-lg border-destructive/40 text-destructive hover:bg-destructive/10"
                        onClick={() => handleRemove(product)}
                      >
                        Remove Favorite
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </div>
  );
};

export default MyFavoritesPage;
