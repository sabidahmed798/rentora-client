"use client";

import { useEffect, useState } from "react";
import { MoonIcon, ShieldCheckIcon, SunIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { cn } from "cn";

import { authClient } from "@/lib/auth-client";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getproduct, type Product } from "@/lib/api/product";
import { deleteproduct, updateProduct } from "@/lib/actions/products";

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

/** The three moderation states the admin table works with. */
type ListingStatus = "pending" | "approved" | "rejected";

const LISTING_STATUSES = ["pending", "approved", "rejected"] as const;

/**
 * Anything unrecognised — including a listing that was created before a
 * `status` field existed — reads as `pending`, i.e. not yet moderated.
 */
function toStatus(value: unknown): ListingStatus {
  const text = String(value ?? "")
    .trim()
    .toLowerCase();

  return (LISTING_STATUSES as readonly string[]).includes(text)
    ? (text as ListingStatus)
    : "pending";
}

const statusLabels: Record<ListingStatus, string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
};

const statusStyles: Record<ListingStatus, string> = {
  pending:
    "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400",
  approved:
    "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400",
  rejected: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-400",
};

const columns = [
  "Equipment",
  "Category",
  "Price",
  "Stock",
  "Status",
  "Actions",
] as const;

/** Mongo documents use `_id`, some payloads use `id` — either works. */
function productId(product: Product): string {
  return product._id ?? product.id ?? "";
}

function StatusPill({ status }: { status: ListingStatus }) {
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
  approve: cn(
    "border-emerald-500/40 text-emerald-600 hover:bg-emerald-500/10 hover:text-emerald-700 dark:text-emerald-400",
  ),
  reject: cn(
    "border-red-500/40 text-red-600 hover:bg-red-500/10 hover:text-red-700 dark:text-red-400",
  ),
  update: cn(
    "border-primary/40 text-primary hover:bg-primary/10 hover:text-primary",
  ),
  delete: cn("border-destructive/40 text-destructive hover:bg-destructive/10"),
};

/** The four row actions; `disabled` blanks out the one already applied. */
function RowActions({
  status,
  busy,
  onApprove,
  onReject,
  onUpdate,
  onDelete,
  className,
}: {
  status: ListingStatus;
  busy: boolean;
  onApprove: () => void;
  onReject: () => void;
  onUpdate: () => void;
  onDelete: () => void;
  className?: string;
}) {
  const actions = [
    {
      key: "approve",
      label: "Approve",
      disabled: status === "approved",
      onClick: onApprove,
    },
    {
      key: "reject",
      label: "Reject",
      disabled: status === "rejected",
      onClick: onReject,
    },
    { key: "update", label: "Update", disabled: false, onClick: onUpdate },
    { key: "delete", label: "Delete", disabled: false, onClick: onDelete },
  ] as const;

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      {actions.map((action) => (
        <Button
          key={action.key}
          type="button"
          variant="outline"
          size="sm"
          disabled={busy || action.disabled}
          className={cn("rounded-lg", actionClasses[action.key])}
          onClick={action.onClick}
        >
          {action.label}
        </Button>
      ))}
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

const ManageEquipmentPage = () => {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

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

  // better-auth's client session type collapses to `never` in this repo, so
  // the shape is narrowed here (same workaround as DashboardSidber.tsx).
  const { data: sessionData, isPending } = authClient.useSession();
  const session = sessionData as
    | { user?: { id?: string; name?: string; email?: string; role?: string } }
    | null;
  const isAdmin = session?.user?.role === "admin";

  // Only fetched for an administrator — and the sidebar only shows this link
  // to one — so a customer who types the URL never pulls the whole catalog.
  useEffect(() => {
    let cancelled = false;

    if (isPending || !isAdmin) return;

    const fetchProducts = async () => {
      try {
        // approvedOnly: false — the admin table needs every listing, including
        // pending/rejected ones the public catalog hides.
        const list = await getproduct({ approvedOnly: false });

        if (!cancelled) {
          setProducts(list);
          setError(null);
        }
      } catch {
        if (!cancelled) {
          setError("We couldn't load your equipment. Please try again.");
        }
      }
    };

    fetchProducts();

    return () => {
      cancelled = true;
    };
  }, [isPending, isAdmin]);

  const loading =
    isPending || (isAdmin && products === null && error === null);

  /** Applies `next` to one row, returning the list as it was before. */
  function patchRow(id: string, next: Partial<Product>): Product[] | null {
    const previous = products;

    setProducts(
      (current) =>
        current?.map((product) =>
          productId(product) === id ? { ...product, ...next } : product,
        ) ?? current,
    );

    return previous;
  }

  /**
   * Approve / Reject — a one-click status write through the same PATCH the
   * edit form uses. Optimistic, with a rollback so the pill never claims a
   * moderation that did not land.
   */
  async function setStatus(product: Product, next: ListingStatus) {
    const id = productId(product);
    if (!id || busyId) return;

    const previousStatus = toStatus(product.status);
    if (previousStatus === next) return;

    setBusyId(id);
    const previous = patchRow(id, { status: next });

    try {
      await updateProduct(id, { status: next });
      setError(null);
      toast.add({
        type: "success",
        title: next === "approved" ? "Listing approved" : "Listing rejected",
        description:
          next === "approved"
            ? `${product.name} is live in the catalog.`
            : `${product.name} is hidden from the catalog.`,
      });
    } catch {
      if (previous) setProducts(previous);
      toast.add({
        type: "error",
        title: "Couldn't update status",
        description: `${product.name} is still ${statusLabels[previousStatus].toLowerCase()}. Please try again.`,
      });
    } finally {
      setBusyId(null);
    }
  }

  /** Optimistically drops the row, then reconciles with the API. */
  async function removeProduct(product: Product) {
    const id = productId(product);
    if (!id || busyId) return;

    const confirmed = window.confirm(
      `Delete "${product.name}"? This cannot be undone.`,
    );
    if (!confirmed) return;

    const previous = products;
    const label = product.name || "This listing";
    setProducts((current) =>
      current?.filter((entry) => productId(entry) !== id) ?? current,
    );
    setBusyId(id);

    try {
      await deleteproduct(id);
      setError(null);
      toast.add({
        type: "success",
        title: "Equipment deleted",
        description: `${label} was removed from the catalog.`,
      });
    } catch {
      setProducts(previous);
      toast.add({
        type: "error",
        title: "Couldn't delete equipment",
        description: `${label} is still in the catalog. Please try again.`,
      });
    } finally {
      setBusyId(null);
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
      setFormError("Stock must be a number of 0 or more.");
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
      if (previous) setProducts(previous);
      setFormError("Couldn't save your changes. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  const avatarInitials =
    session?.user?.name
      ?.trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "AD";

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl leading-tight font-bold tracking-tight text-foreground sm:text-3xl">
            All Equipment
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">Admin dashboard</p>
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
            <p className="font-medium text-foreground">Loading equipment…</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Fetching every listing in the catalog.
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
        ) : !isAdmin ? (
          <div className="rounded-xl border border-dashed border-border px-6 py-14 text-center">
            <ShieldCheckIcon
              aria-hidden
              className="mx-auto size-6 text-muted-foreground/70"
            />
            <p className="mt-3 font-medium text-foreground">Admins only</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Sign in with an administrator account to manage equipment.
            </p>
          </div>
        ) : (products ?? []).length === 0 ? (
          <div className="rounded-xl border border-dashed border-border px-6 py-14 text-center">
            <p className="font-medium text-foreground">No equipment yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Listings added by owners will show up here for review.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop / tablet — table. The shadcn Table scrolls its own
                container, so it degrades gracefully on narrow tablets. */}
            <div className="hidden md:block">
              <Table className="min-w-[980px]">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    {columns.map((column) => (
                      <TableHead
                        key={column}
                        className="h-11 px-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase"
                      >
                        {column}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(products ?? []).map((product) => {
                    const id = productId(product);
                    const status = toStatus(product.status);
                    const busy = busyId === id;
                    const image = productImage(product);

                    return (
                      <TableRow key={id || product.name}>
                        <TableCell className="px-3 py-4 whitespace-normal">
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
                                {product.name || "Untitled equipment"}
                              </p>
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                {[product.location, product.rentType]
                                  .filter(Boolean)
                                  .join(" · ") || "—"}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="px-3 py-4 text-muted-foreground">
                          {product.category || "—"}
                        </TableCell>
                        <TableCell className="px-3 py-4 text-foreground">
                          ${product.price}
                          <span className="text-xs font-normal text-muted-foreground">
                            /{String(product.rentType ?? "daily").toLowerCase()}
                          </span>
                        </TableCell>
                        <TableCell className="px-3 py-4 text-muted-foreground">
                          {product.quantity}
                        </TableCell>
                        <TableCell className="px-3 py-4">
                          <StatusPill status={status} />
                        </TableCell>
                        <TableCell className="px-3 py-4">
                          <RowActions
                            className="justify-end"
                            status={status}
                            busy={busy}
                            onApprove={() => setStatus(product, "approved")}
                            onReject={() => setStatus(product, "rejected")}
                            onUpdate={() => openEdit(product)}
                            onDelete={() => removeProduct(product)}
                          />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            {/* Mobile — stacked cards */}
            <ul className="space-y-4 md:hidden">
              {(products ?? []).map((product) => {
                const id = productId(product);
                const status = toStatus(product.status);
                const busy = busyId === id;
                const image = productImage(product);

                return (
                  <li
                    key={id || product.name}
                    className="rounded-xl border border-border p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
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
                          <p className="truncate font-medium text-foreground">
                            {product.name || "Untitled equipment"}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-muted-foreground">
                            {product.category || "—"}
                          </p>
                        </div>
                      </div>
                      <StatusPill status={status} />
                    </div>

                    <dl className="mt-3 grid grid-cols-2 gap-x-2 gap-y-3 text-sm">
                      <div>
                        <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                          Price
                        </dt>
                        <dd className="mt-1 text-foreground">
                          ${product.price}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                          Stock
                        </dt>
                        <dd className="mt-1 text-foreground">
                          {product.quantity}
                        </dd>
                      </div>
                    </dl>

                    <RowActions
                      className="mt-4"
                      status={status}
                      busy={busy}
                      onApprove={() => setStatus(product, "approved")}
                      onReject={() => setStatus(product, "rejected")}
                      onUpdate={() => openEdit(product)}
                      onDelete={() => removeProduct(product)}
                    />
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>

      {/* Edit listing — a drawer rather than a centred dialog, so the table
          stays visible behind the form you are editing it from. */}
      <Sheet
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open && !saving) setEditing(null);
        }}
      >
        <SheetContent side="right" className="w-full sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>Edit listing</SheetTitle>
            <SheetDescription>
              {editing?.name || "Update this equipment's details."}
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
              <Label htmlFor="edit-name">Name</Label>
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
                <Label htmlFor="edit-price">Price ($)</Label>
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
                <Label htmlFor="edit-quantity">Stock</Label>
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

export default ManageEquipmentPage;
