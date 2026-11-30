"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeftIcon,
  BoxesIcon,
  CalendarIcon,
  MapPinIcon,
  TagIcon,
  WrenchIcon,
} from "lucide-react";
import { cn } from "cn";

import { buttonVariants } from "@/components/ui/button";
import { getproduct, getproductById, type Product } from "@/lib/api/product";

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; product: Product };

const detailLabel =
  "text-xs font-semibold tracking-wider text-muted-foreground uppercase";

const cardClasses = "rounded-2xl border border-border bg-card p-6";

async function loadProduct(id: string): Promise<Product> {
  try {
    return await getproductById(id);
  } catch {
    // Some backends don't expose a single-product route — fall back to the list.
    const list = await getproduct();
    const match = list.find((item) => (item._id ?? item.id) === id);

    if (!match) throw new Error("This listing is no longer available.");
    return match;
  }
}

export function EquipmentDetail({ id }: { id: string }) {
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;

    loadProduct(id)
      .then((product) => {
        if (!cancelled) setState({ status: "ready", product });
      })
      .catch((err) => {
        if (cancelled) return;

        console.error("Equipment detail error:", err);
        setState({
          status: "error",
          message:
            err instanceof Error
              ? err.message
              : "Something went wrong. Please try again.",
        });
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  const backLink = (
    <Link
      href="/all-equipment"
      className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
    >
      <ArrowLeftIcon aria-hidden className="size-4" />
      Back to all equipment
    </Link>
  );

  if (state.status === "loading") {
    return (
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
        <div className="h-4 w-48 animate-pulse rounded bg-muted" />
        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="aspect-[4/3] w-full animate-pulse rounded-2xl bg-muted" />
          <div className="h-72 animate-pulse rounded-2xl bg-muted" />
        </div>
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
        {backLink}

        <div className="mt-8 rounded-2xl border border-dashed border-border px-6 py-14 text-center">
          <p className="font-medium text-foreground">
            Couldn&apos;t load this listing
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {state.message}
          </p>

          <Link
            href="/all-equipment"
            className={cn(
              buttonVariants({ variant: "outline" }),
              "mt-5 inline-flex",
            )}
          >
            Browse all equipment
          </Link>
        </div>
      </div>
    );
  }

  const { product } = state;

  const quantity = Number(product.quantity);
  const available = Number.isFinite(quantity) && quantity > 0;
  const imageUrl =
    typeof product.image === "string" && product.image
      ? product.image
      : typeof product.imageUrl === "string" && product.imageUrl
        ? product.imageUrl
        : (product.images?.find((entry) => typeof entry === "string") ??
          null);

  return (
    <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
      {backLink}

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-2xl border border-border bg-muted">
            {imageUrl ? (
              <img
                src={imageUrl}
                alt={product.name}
                className="size-full object-cover"
              />
            ) : (
              <WrenchIcon
                aria-hidden
                className="size-16 text-muted-foreground/50"
              />
            )}

            <span
              className={cn(
                "absolute top-4 right-4 inline-flex items-center gap-1.5 rounded-full bg-background px-3 py-1.5 text-xs font-medium shadow-lg ring-1 ring-border/60",
                available ? "text-emerald-700 dark:text-emerald-500" : "text-muted-foreground",
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "size-1.5 rounded-full",
                  available ? "bg-emerald-500" : "bg-muted-foreground/60",
                )}
              />
              {available ? "Available" : "Out of stock"}
            </span>
          </div>

          {product.description && (
            <section className={cardClasses}>
              <h2 className={detailLabel}>Description</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground whitespace-pre-line">
                {product.description}
              </p>
            </section>
          )}

          {product.terms && (
            <section className={cardClasses}>
              <h2 className={detailLabel}>Rental terms and conditions</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground whitespace-pre-line">
                {product.terms}
              </p>
            </section>
          )}
        </div>

        <aside className="lg:sticky lg:top-6 lg:self-start">
          <div className={cardClasses}>
            <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              {product.category}
            </p>

            <h1 className="mt-2 text-2xl font-bold tracking-tight text-foreground">
              {product.name}
            </h1>

            <p className="mt-4 text-3xl font-bold text-foreground">
              ${Number(product.price) || 0}
              <span className="text-sm font-normal text-muted-foreground">
                /{product.rentType.toLowerCase()}
              </span>
            </p>

            <dl className="mt-5 space-y-3 border-t border-border pt-5 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="inline-flex items-center gap-2 text-muted-foreground">
                  <TagIcon aria-hidden className="size-4" />
                  Rental type
                </dt>
                <dd className="font-medium text-foreground">
                  {product.rentType}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-3">
                <dt className="inline-flex items-center gap-2 text-muted-foreground">
                  <MapPinIcon aria-hidden className="size-4" />
                  Location
                </dt>
                <dd className="truncate font-medium text-foreground">
                  {product.location}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-3">
                <dt className="inline-flex items-center gap-2 text-muted-foreground">
                  <BoxesIcon aria-hidden className="size-4" />
                  Availability
                </dt>
                <dd className="font-medium text-foreground">
                  {available ? `${quantity} unit${quantity === 1 ? "" : "s"}` : "Out of stock"}
                </dd>
              </div>

              {product.condition && (
                <div className="flex items-center justify-between gap-3">
                  <dt className="inline-flex items-center gap-2 text-muted-foreground">
                    <WrenchIcon aria-hidden className="size-4" />
                    Condition
                  </dt>
                  <dd className="font-medium text-foreground">
                    {product.condition}
                  </dd>
                </div>
              )}

              {(product.brand || product.model) && (
                <div className="flex items-center justify-between gap-3">
                  <dt className="inline-flex items-center gap-2 text-muted-foreground">
                    <TagIcon aria-hidden className="size-4" />
                    Make
                  </dt>
                  <dd className="truncate font-medium text-foreground">
                    {[product.brand, product.model].filter(Boolean).join(" ")}
                  </dd>
                </div>
              )}

              {product.createdAt && (
                <div className="flex items-center justify-between gap-3">
                  <dt className="inline-flex items-center gap-2 text-muted-foreground">
                    <CalendarIcon aria-hidden className="size-4" />
                    Listed
                  </dt>
                  <dd className="font-medium text-foreground">
                    {new Date(product.createdAt).toLocaleDateString(undefined, {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                    })}
                  </dd>
                </div>
              )}
            </dl>

            <Link
              href="/all-equipment"
              className={cn(
                buttonVariants({ variant: "outline" }),
                "mt-6 h-11 w-full",
              )}
            >
              Browse similar equipment
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
