"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { MoonIcon, SunIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { cn } from "cn";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useSession } from "@/lib/auth-client";
import { getproduct, type Product } from "@/lib/api/product";
import { deleteproduct, updateProduct } from "@/lib/actions/products";
import { ownedProducts } from "@/lib/owner-scope";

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

/** The three moderation states this table works with. */
type Status = "pending" | "approved" | "rejected";

const STATUSES = ["pending", "approved", "rejected"] as const;

/**
 * Anything unrecognised — including a listing created before a `status` field
 * existed — reads as `pending`, i.e. not yet moderated.
 */
function toStatus(value: unknown): Status {
  const text = String(value ?? "")
    .trim()
    .toLowerCase();

  return (STATUSES as readonly string[]).includes(text)
    ? (text as Status)
    : "pending";
}

const statusLabels: Record<Status, string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
};

const statusStyles: Record<Status, string> = {
  pending:
    "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400",
  approved:
    "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400",
  rejected: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-400",
};

const columns = [
  "Equipment Name",
  "Category",
  "Rental Price",
  "Available Quantity",
  "Status",
  "Actions",
] as const;

/** Mongo documents use `_id`, some payloads use `id` — either works. */
function productId(product: Product): string {
  return product._id ?? product.id ?? "";
}

function StatusBadge({ status }: { status: Status }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-3 py-1 text-xs font-medium",
        statusStyles[status],
      )}
    >
      {statusLabels[status]}
    </span>
  );
}

function productImage(product: Product): string {
  return product.image ?? product.imageUrl ?? product.images?.[0] ?? "";
}

const actionClasses = {
  view: cn(
    "border-sky-500/40 text-sky-600 hover:bg-sky-500/10 hover:text-sky-700 dark:text-sky-400",
  ),
  update: cn(
    "border-primary/40 text-primary hover:bg-primary/10 hover:text-primary",
  ),
  delete: cn("border-destructive/40 text-destructive hover:bg-destructive/10"),
};

/**
 * View Details (a link — the detail page owns its own fetch), Update (opens
 * the edit sheet) and Delete (confirms, then removes the row).
 */
function RowActions({
  id,
  onUpdate,
  onDelete,
  className,
}: {
  id: string;
  onUpdate: () => void;
  onDelete: () => void;
  className?: string;
}) {
  const hasDetailPage = Boolean(id);

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <Button
        variant="outline"
        size="sm"
        disabled={!hasDetailPage}
        render={<Link href={`/all-equipment/${id}`} />}
        className={cn("rounded-lg", actionClasses.view)}
      >
        View Details
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className={cn("rounded-lg", actionClasses.update)}
        onClick={onUpdate}
      >
        Update
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className={cn("rounded-lg", actionClasses.delete)}
        onClick={onDelete}
      >
        Delete
      </Button>
    </div>
  );
}

/** Edit form state — numbers stay strings so the inputs accept any keystroke. */
type EditForm = {
  name: string;
  category: string;
  price: string;
  quantity: string;
  location: string;
  description: string;
  terms: string;
};

function formOf(product: Product): EditForm {
  return {
    name: product.name ?? "",
    category: product.category ?? "",
    price: String(product.price ?? ""),
    quantity: String(product.quantity ?? ""),
    location: product.location ?? "",
    description: product.description ?? "",
    terms: product.terms ?? "",
  };
}

const fieldClasses =
  "flex flex-col gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase";

/** better-auth's client session type collapses to `never` in this repo. */
type SessionUser = {
  id?: string;
  name?: string;
  email?: string;
  role?: string;
};

const MyEquipmentPage = () => {
  const { data: sessionData, isPending } = useSession();
  const session = sessionData as { user?: SessionUser } | null;
  const user = session?.user;

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState<EditForm>({
    name: "",
    category: "",
    price: "",
    quantity: "",
    location: "",
    description: "",
    terms: "",
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const fetchProduct = async () => {
      try {
        // approvedOnly: false — this table has to show listings that are
        // still awaiting moderation (or were rejected), not just live ones.
        const list = await getproduct({ approvedOnly: false });

        if (!cancelled) {
          setProducts(list);
          setError(null);
        }
      } catch {
        if (!cancelled) {
          setError("We couldn't load your equipment. Please try again.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchProduct();

    return () => {
      cancelled = true;
    };
  }, []);

  // Scoping happens here instead of inside the fetch, so the rows appear as
  // soon as the session lands — even if the data arrived first.
  const equipment = useMemo(
    () =>
      ownedProducts(products, { id: user?.id, email: user?.email }),
    [products, user?.id, user?.email],
  );

  const signedOut = !isPending && !user?.id && !user?.email;

  /** Applies `next` to one row, returning the list as it was before. */
  function patchRow(id: string, next: Partial<Product>): Product[] {
    const previous = products;

    setProducts((current) =>
      current.map((product) =>
        productId(product) === id ? { ...product, ...next } : product,
      ),
    );

    return previous;
  }

  /** Optimistically drops the row, then reconciles with the API. */
  async function removeProduct(product: Product) {
    const id = productId(product);
    if (!id) return;

    const confirmed = window.confirm(
      `Delete "${product.name}"? This cannot be undone.`,
    );
    if (!confirmed) return;

    const previous = products;
    const label = product.name || "This listing";
    setProducts((current) =>
      current.filter((entry) => productId(entry) !== id),
    );

    try {
      await deleteproduct(id);
      setError(null);
      toast.add({
        type: "success",
        title: "Equipment deleted",
        description: `${label} was removed from your listings.`,
      });
    } catch {
      // Roll back so the row doesn't disappear when the delete failed.
      setProducts(previous);
      toast.add({
        type: "error",
        title: "Couldn't delete equipment",
        description: `${label} is still in your listings. Please try again.`,
      });
    }
  }

  function openEdit(product: Product) {
    setForm(formOf(product));
    setFormError(null);
    setEditing(product);
  }

  /**
   * Saves the edit sheet. The row updates optimistically; a failed write
   * rolls it back and keeps the sheet open so the typed values survive.
   */
  async function saveEdit() {
    if (!editing || saving) return;

    const id = productId(editing);
    if (!id) return;

    const name = form.name.trim();
    const category = form.category.trim();
    const price = Number(form.price);
    const quantity = Number(form.quantity);

    if (!name || !category) {
      setFormError("Name and category are required.");
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      setFormError("Price must be a number of 0 or more.");
      return;
    }
    if (!Number.isFinite(quantity) || quantity < 0) {
      setFormError("Available quantity must be a number of 0 or more.");
      return;
    }

    const patch: Partial<Product> = {
      name,
      category,
      price,
      quantity,
      location: form.location.trim(),
      description: form.description.trim(),
      terms: form.terms.trim(),
    };
    const previous = patchRow(id, patch);

    setSaving(true);
    setFormError(null);

    try {
      await updateProduct(id, patch);
      setEditing(null);
      setError(null);
      toast.add({
        type: "success",
        title: "Listing updated",
        description: `${name} was saved.`,
      });
    } catch {
      setProducts(previous);
      setFormError("Couldn't save your changes. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  const displayName = user?.name?.trim() || user?.email || "Owner";
  const avatarInitials =
    displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "OW";

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl leading-tight font-bold tracking-tight text-foreground sm:text-3xl">
            My Equipment
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">Owner dashboard</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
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
        {loading || (isPending && !signedOut) ? (
          <div
            role="status"
            className="rounded-xl border border-dashed border-border px-6 py-14 text-center"
          >
            <p className="font-medium text-foreground">
              Loading your equipment…
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Fetching the latest listings.
            </p>
          </div>
        ) : signedOut ? (
          <div className="rounded-xl border border-dashed border-border px-6 py-14 text-center">
            <p className="font-medium text-foreground">
              Sign in to see your equipment
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              The listings you add as an owner show up here once you&apos;re
              logged in.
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
        ) : equipment.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border px-6 py-14 text-center">
            <p className="font-medium text-foreground">
              You have no equipment listed yet
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Items you add will show up here for review.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop / tablet — table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[820px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border">
                    {columns.map((column) => (
                      <th
                        key={column}
                        scope="col"
                        className={cn(
                          "px-3 py-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase",
                          column === "Actions" && "text-right",
                        )}
                      >
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {equipment.map((item) => {
                    const id = productId(item);
                    const status = toStatus(item.status);
                    const image = productImage(item);

                    return (
                      <tr
                        key={id || item.name}
                        className="border-b border-border/60 last:border-b-0 hover:bg-muted/50"
                      >
                        <td className="px-3 py-4">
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
                                className="flex size-10 shrink-0 items-center justify-center rounded-md border border-border bg-muted text-xs text-muted-foreground/60"
                              >
                                —
                              </span>
                            )}
                            <div className="min-w-0">
                              <p className="font-medium break-words text-foreground">
                                {item.name || "Untitled equipment"}
                              </p>
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                {[item.location, item.rentType]
                                  .filter(Boolean)
                                  .join(" · ") || "—"}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-4 text-muted-foreground">
                          {item.category || "—"}
                        </td>
                        <td className="px-3 py-4 text-foreground">
                          ${item.price}
                          <span className="text-xs font-normal text-muted-foreground">
                            /{String(item.rentType ?? "daily").toLowerCase()}
                          </span>
                        </td>
                        <td className="px-3 py-4 text-muted-foreground">
                          {item.quantity}
                        </td>
                        <td className="px-3 py-4">
                          <StatusBadge status={status} />
                        </td>
                        <td className="px-3 py-4">
                          <RowActions
                            className="justify-end"
                            id={id}
                            onUpdate={() => openEdit(item)}
                            onDelete={() => removeProduct(item)}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile — stacked cards */}
            <ul className="space-y-4 md:hidden">
              {equipment.map((item) => {
                const id = productId(item);
                const status = toStatus(item.status);

                return (
                  <li
                    key={id || item.name}
                    className="rounded-xl border border-border p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground">
                          {item.name || "Untitled equipment"}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {[item.location, item.rentType]
                            .filter(Boolean)
                            .join(" · ") || "—"}
                        </p>
                      </div>
                      <StatusBadge status={status} />
                    </div>

                    <dl className="mt-3 grid grid-cols-3 gap-3 text-sm">
                      <div>
                        <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                          Category
                        </dt>
                        <dd className="mt-1 truncate text-foreground">
                          {item.category || "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                          Price
                        </dt>
                        <dd className="mt-1 text-foreground">
                          ${item.price}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                          Quantity
                        </dt>
                        <dd className="mt-1 text-foreground">
                          {item.quantity}
                        </dd>
                      </div>
                    </dl>

                    <RowActions
                      className="mt-4"
                      id={id}
                      onUpdate={() => openEdit(item)}
                      onDelete={() => removeProduct(item)}
                    />
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>

      {/* Update — a drawer rather than a centred dialog, so the table stays
          visible behind the form you are editing it from. */}
      <Sheet
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open && !saving) setEditing(null);
        }}
      >
        <SheetContent side="right" className="w-full sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>Update equipment</SheetTitle>
            <SheetDescription>
              {editing?.name || "Update this listing's details."}
            </SheetDescription>
          </SheetHeader>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4">
            {formError ? (
              <p
                role="alert"
                className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                {formError}
              </p>
            ) : null}

            <div className={fieldClasses}>
              <Label htmlFor="edit-name">Equipment Name</Label>
              <Input
                id="edit-name"
                value={form.name}
                onChange={(event) =>
                  setForm((current) => ({ ...current, name: event.target.value }))
                }
                placeholder="e.g. Kubota Tractor"
              />
            </div>

            <div className={fieldClasses}>
              <Label htmlFor="edit-category">Category</Label>
              <Input
                id="edit-category"
                value={form.category}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    category: event.target.value,
                  }))
                }
                placeholder="e.g. Agriculture Equipment"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className={fieldClasses}>
                <Label htmlFor="edit-price">Rental Price ($)</Label>
                <Input
                  id="edit-price"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.price}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      price: event.target.value,
                    }))
                  }
                />
              </div>
              <div className={fieldClasses}>
                <Label htmlFor="edit-quantity">Available Quantity</Label>
                <Input
                  id="edit-quantity"
                  type="number"
                  min="0"
                  step="1"
                  value={form.quantity}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      quantity: event.target.value,
                    }))
                  }
                />
              </div>
            </div>

            <div className={fieldClasses}>
              <Label htmlFor="edit-location">Location</Label>
              <Input
                id="edit-location"
                value={form.location}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    location: event.target.value,
                  }))
                }
                placeholder="e.g. Dhaka"
              />
            </div>

            <div className={fieldClasses}>
              <Label htmlFor="edit-description">Description</Label>
              <Textarea
                id="edit-description"
                rows={4}
                value={form.description}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    description: event.target.value,
                  }))
                }
                placeholder="What is this equipment, and what is it good for?"
              />
            </div>

            <div className={fieldClasses}>
              <Label htmlFor="edit-terms">Rental terms</Label>
              <Textarea
                id="edit-terms"
                rows={3}
                value={form.terms}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    terms: event.target.value,
                  }))
                }
                placeholder="Deposit, delivery, damage policy…"
              />
            </div>
          </div>

          <SheetFooter className="flex-row justify-end">
            <Button
              variant="outline"
              onClick={() => setEditing(null)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button onClick={saveEdit} disabled={saving}>
              {saving ? "Saving…" : "Save changes"}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
};

export default MyEquipmentPage;
