"use client";

import {
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type FormEvent,
  type SetStateAction,
} from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowRightIcon,
  ArrowUpFromLineIcon,
  BoxesIcon,
  CameraIcon,
  CheckIcon,
  ConstructionIcon,
  CpuIcon,
  FunnelIcon,
  HardDriveIcon,
  HeartIcon,
  MapPinIcon,
  MonitorIcon,
  RotateCcwIcon,
  SearchIcon,
  SmartphoneIcon,
  SpeakerIcon,
  StarIcon,
  TruckIcon,
  WrenchIcon,
  ZapIcon,
  type LucideIcon,
} from "lucide-react";
import { cn } from "cn";

import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  getproduct,
  productId,
  type Product,
  type ProductQuery,
  type SortOption,
} from "@/lib/api/product";
import { authClient } from "@/lib/auth-client";
import { useFavorites } from "@/lib/favorites";

export type EquipmentItem = {
  id: string;
  name: string;
  category: string;
  price: number;
  rentType: string;
  location: string;
  quantity: number;
  available: boolean;
  imageUrl: string | null;
  rating?: number;
  reviews?: number;
  createdAt?: string;
};

/** Listings in these states must not appear in the public catalog. */
const HIDDEN_STATUSES = new Set(["pending", "rejected"]);

const RENT_TYPES = ["Daily", "Weekly", "Monthly"];

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: "price_asc", label: "Price: Low to High" },
  { value: "price_desc", label: "Price: High to Low" },
  { value: "recent", label: "Recently added" },
];

const categoryIcons: Record<string, LucideIcon> = {
  Earthmoving: TruckIcon,
  Access: ArrowUpFromLineIcon,
  Concrete: ConstructionIcon,
  Power: ZapIcon,
  Tools: WrenchIcon,
  Electronics: CpuIcon,
  Storage: HardDriveIcon,
  Mobile: SmartphoneIcon,
  Audio: SpeakerIcon,
  Computers: MonitorIcon,
  Photography: CameraIcon,
  Accessories: BoxesIcon,
  "Computer Parts": BoxesIcon,
  Wearables: BoxesIcon,
  Networking: BoxesIcon,
  Office: BoxesIcon,
  Furniture: BoxesIcon,
  Other: BoxesIcon,
};

const selectClasses =
  "h-11 w-full appearance-none rounded-lg border border-input bg-background py-2 pr-9 pl-3 text-sm text-foreground transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

const sectionLabel =
  "block text-xs font-semibold tracking-wider text-muted-foreground uppercase";

const checkboxClasses =
  "size-4 shrink-0 rounded border-input accent-[#d9f95f] cursor-pointer";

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

function normalizeProduct(product: Product): EquipmentItem {
  const quantity = Number(product.quantity);
  const id = productId(product);

  return {
    id,
    name: product.name ?? "Untitled equipment",
    category: product.category ?? "Other",
    price: Number(product.price) || 0,
    rentType: product.rentType ?? "Daily",
    location: product.location ?? "Location not set",
    quantity: Number.isFinite(quantity) ? quantity : 0,
    available: Number.isFinite(quantity) ? quantity > 0 : false,
    imageUrl: resolveImage(product),
    rating:
      typeof product.rating === "number" && Number.isFinite(product.rating)
        ? product.rating
        : undefined,
    reviews:
      typeof product.reviews === "number" && Number.isFinite(product.reviews)
        ? product.reviews
        : undefined,
    createdAt: product.createdAt,
  };
}

function EquipmentCard({ item }: { item: EquipmentItem }) {
  const Icon = categoryIcons[item.category] ?? BoxesIcon;
  const router = useRouter();
  const pathname = usePathname();

  // Favorites are stored per customer, so the heart needs the session
  // identity before it can write anything.
  const { data: sessionData, isPending } = authClient.useSession();
  const session = sessionData as
    | { user?: { id?: string; email?: string } }
    | null;
  const owner = session?.user?.id ?? session?.user?.email ?? null;

  const { has, toggle } = useFavorites(owner);
  const wished = has(item.id);

  function onToggleFavorite() {
    // Session still resolving — don't guess at an identity.
    if (isPending) return;

    if (!owner) {
      router.push(`/login?redirect=${encodeURIComponent(pathname)}`);
      return;
    }

    toggle(item.id);
  }

  return (
    <li className="flex flex-col overflow-hidden rounded-xl border border-border bg-card transition-shadow hover:shadow-lg">
      <div className="relative aspect-[16/9] overflow-hidden bg-muted">
        {item.imageUrl ? (
          <img
            src={item.imageUrl}
            alt={item.name}
            loading="lazy"
            className="size-full object-cover"
          />
        ) : (
          <span className="flex size-full items-center justify-center">
            <Icon aria-hidden className="size-12 text-muted-foreground/50" />
          </span>
        )}

        <button
          type="button"
          onClick={onToggleFavorite}
          aria-pressed={wished}
          aria-label={
            wished ? `Remove ${item.name} from wishlist` : `Save ${item.name}`
          }
          className="absolute top-2.5 left-2.5 inline-flex size-8 items-center justify-center rounded-full bg-background text-foreground shadow-md ring-1 ring-border/60 transition-colors hover:text-red-500"
        >
          <HeartIcon
            aria-hidden
            className={cn("size-4", wished && "fill-red-500 text-red-500")}
          />
        </button>

        <span
          className={cn(
            "absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-white shadow-md",
            item.available ? "bg-emerald-500" : "bg-muted-foreground/70",
          )}
        >
          {item.available ? <CheckIcon aria-hidden className="size-3" /> : null}
          {item.available ? "Available" : "Out of stock"}
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-2.5 p-4">
        <h2 className="text-[15px] leading-snug font-semibold text-foreground">
          {item.name}
        </h2>

        <span className="inline-flex w-fit max-w-full items-center gap-1.5 rounded-md border border-border px-2 py-1 text-xs font-medium text-muted-foreground">
          <Icon aria-hidden className="size-3 shrink-0" />
          <span className="truncate">{item.category}</span>
        </span>

        {item.rating !== undefined && (
          <div className="flex items-center gap-1.5 text-sm">
            <StarIcon
              aria-hidden
              className="size-4 shrink-0 fill-amber-400 text-amber-400"
            />
            <span className="font-semibold text-foreground">
              {item.rating.toFixed(1)}
            </span>
            {item.reviews !== undefined && (
              <span className="text-muted-foreground">
                ({item.reviews} review{item.reviews === 1 ? "" : "s"})
              </span>
            )}
          </div>
        )}

        <div className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
          <MapPinIcon aria-hidden className="size-4 shrink-0 text-[#ec0800]" />
          <span className="truncate">{item.location}</span>
        </div>

        <div className="mt-auto flex items-center justify-between gap-3 pt-1">
          <p className="shrink-0 text-xl font-bold text-foreground">
            ${item.price}
            <span className="text-xs font-normal text-muted-foreground">
              {" "}
              / {item.rentType.toLowerCase()}
            </span>
          </p>

          <Link
            href={`/all-equipment/${item.id}`}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#4f46e5] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-emerald-500"
          >
            View Details
            <ArrowRightIcon aria-hidden className="size-3.5" />
          </Link>
        </div>
      </div>
    </li>
  );
}

function CardSkeleton() {
  return (
    <li className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="aspect-[16/9] w-full animate-pulse bg-muted" />
      <div className="space-y-3 p-4">
        <div className="h-4 w-2/3 animate-pulse rounded bg-muted" />
        <div className="h-3 w-1/3 animate-pulse rounded bg-muted" />
        <div className="h-9 w-full animate-pulse rounded bg-muted" />
      </div>
    </li>
  );
}

type Filters = {
  search: string;
  categories: string[];
  location: string;
  rentTypes: string[];
  minPrice: string;
  maxPrice: string;
  availableOnly: boolean;
  sort: SortOption;
};

const initialFilters: Filters = {
  search: "",
  categories: [],
  location: "",
  rentTypes: [],
  minPrice: "",
  maxPrice: "",
  availableOnly: false,
  sort: "price_asc",
};

const PAGE_SIZE = 9;

/** Debounce for the server-side refetch (search / location / price inputs). */
const FETCH_DEBOUNCE_MS = 350;

/** Union of the categories already seen, sorted alphabetically. */
function mergeCategories(current: string[], products: Product[]): string[] {
  const next = new Set(current);

  for (const product of products) {
    const category = product.category?.trim();
    if (category) next.add(category);
  }

  if (next.size === current.length) return current;

  return [...next].sort((a, b) => a.localeCompare(b));
}

function toggleValue(values: string[], value: string): string[] {
  return values.includes(value)
    ? values.filter((entry) => entry !== value)
    : [...values, value];
}

function parseBound(value: string): number | null {
  if (value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function EquipmentCatalog() {
  const [items, setItems] = useState<EquipmentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [filters, setFiltersState] = useState<Filters>(initialFilters);
  const [searchInput, setSearchInput] = useState("");
  const [page, setPage] = useState(1);

  // Any filter change sends the user back to the first page. The reset lives
  // in the setter (event time) rather than an effect over `filters`, so a new
  // filter can never render one page behind the list it applies to.
  const setFilters: Dispatch<SetStateAction<Filters>> = (value) => {
    setFiltersState((current) =>
      typeof value === "function" ? value(current) : value,
    );
    setPage(1);
  };

  // Categories seen so far: the facet list only ever grows, so narrowing the
  // results server-side never collapses the checkboxes the user is picking from.
  const [knownCategories, setKnownCategories] = useState<string[]>([]);

  // Server-side filtering/sorting contract — every filter change refetches
  // `GET /product` with these params.
  const productQuery = useMemo<ProductQuery>(
    () => ({
      search: filters.search.trim(),
      location: filters.location.trim(),
      categories: filters.categories,
      rentTypes: filters.rentTypes,
      minPrice: filters.minPrice,
      maxPrice: filters.maxPrice,
      availability: filters.availableOnly ? "available" : "all",
      sort: filters.sort,
      approvedOnly: true,
    }),
    [filters],
  );

  // Debounced so typing in the search/price fields doesn't hammer the API.
  // The `filtered` memo below applies the same rules locally, which keeps the
  // UI correct until the backend honours the params (then it's a no-op).
  useEffect(() => {
    let cancelled = false;

    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);

      try {
        const payload = await getproduct(productQuery);

        if (cancelled) return;

        const approved = payload.filter(
          (product) =>
            !HIDDEN_STATUSES.has((product.status ?? "").trim().toLowerCase()),
        );

        setItems(approved.map(normalizeProduct));
        setKnownCategories((current) => mergeCategories(current, approved));
      } catch (err) {
        if (cancelled) return;

        console.error("Equipment catalog error:", err);
        setItems([]);
        setError(
          err instanceof Error
            ? err.message
            : "Something went wrong. Please try again.",
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, FETCH_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [productQuery]);

  const categoryOptions = knownCategories;

  const filtered = useMemo(() => {
    const query = filters.search.trim().toLowerCase();
    const location = filters.location.trim().toLowerCase();
    const minPrice = parseBound(filters.minPrice);
    const maxPrice = parseBound(filters.maxPrice);

    const result = items.filter((item) => {
      if (
        query &&
        !`${item.name} ${item.category} ${item.location}`
          .toLowerCase()
          .includes(query)
      ) {
        return false;
      }

      if (location && !item.location.toLowerCase().includes(location)) {
        return false;
      }

      if (
        filters.categories.length > 0 &&
        !filters.categories.includes(item.category)
      ) {
        return false;
      }

      if (
        filters.rentTypes.length > 0 &&
        !filters.rentTypes.includes(item.rentType)
      ) {
        return false;
      }

      if (filters.availableOnly && !item.available) return false;
      if (minPrice !== null && item.price < minPrice) return false;
      if (maxPrice !== null && item.price > maxPrice) return false;

      return true;
    });

    if (filters.sort === "price_asc") {
      result.sort((a, b) => a.price - b.price);
    } else if (filters.sort === "price_desc") {
      result.sort((a, b) => b.price - a.price);
    } else {
      result.sort((a, b) =>
        (b.createdAt ?? "").localeCompare(a.createdAt ?? ""),
      );
    }

    return result;
  }, [items, filters]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * PAGE_SIZE;
  const visible = filtered.slice(startIndex, startIndex + PAGE_SIZE);

  const rangeStart = filtered.length === 0 ? 0 : startIndex + 1;
  const rangeEnd = Math.min(startIndex + PAGE_SIZE, filtered.length);

  const isFiltered =
    filters.search !== "" ||
    filters.categories.length > 0 ||
    filters.location !== "" ||
    filters.rentTypes.length > 0 ||
    filters.minPrice !== "" ||
    filters.maxPrice !== "" ||
    filters.availableOnly;

  function applySearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFilters((current) => ({ ...current, search: searchInput.trim() }));
  }

  function clearFilters() {
    setSearchInput("");
    setFilters({ ...initialFilters, sort: filters.sort });
  }

  return (
    <div>
      {/* Search + sort */}

      <form
        onSubmit={applySearch}
        className="flex flex-col gap-4 lg:flex-row lg:items-center"
      >
        <div className="flex flex-1 items-center gap-2 rounded-xl border border-input bg-card px-3">
          <SearchIcon
            aria-hidden
            className="size-4 shrink-0 text-muted-foreground"
          />

          <Input
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search by equipment name or location..."
            aria-label="Search equipment"
            className="h-11 flex-1 border-0 bg-transparent px-0 shadow-none focus-visible:border-0 focus-visible:ring-0"
          />

          <button
            type="submit"
            className="my-1.5 shrink-0 rounded-lg bg-[#4f46e5] px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#3b82f6]"
          >
            Search
          </button>
        </div>

        <label className="flex shrink-0 items-center gap-2.5">
          <span className="whitespace-nowrap text-sm font-medium text-foreground">
            Sort by:
          </span>

          <span className="relative block">
            <select
              value={filters.sort}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  sort: event.target.value as SortOption,
                }))
              }
              className={cn(selectClasses, "w-full min-w-56")}
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>

            <span
              aria-hidden
              className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground"
            >
              ▾
            </span>
          </span>
        </label>
      </form>

      {/* Filters + results */}

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside
          aria-label="Equipment filters"
          className="rounded-xl border border-border bg-card p-5 lg:sticky lg:top-20 lg:self-start"
        >
          <div className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-md bg-white text-[#4f46e5]">
              <FunnelIcon aria-hidden className="size-4" />
            </span>
            <h2 className="font-semibold text-foreground">Filters</h2>
          </div>

          <div className="mt-5 space-y-5">
            <fieldset>
              <legend className={sectionLabel}>Category</legend>

              <div className="mt-2.5 max-h-56 space-y-2 overflow-y-auto pr-1">
                {categoryOptions.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {loading ? "Loading…" : "No categories yet"}
                  </p>
                ) : (
                  categoryOptions.map((category) => (
                    <label
                      key={category}
                      className="flex cursor-pointer items-center gap-2.5 text-sm text-foreground"
                    >
                      <input
                        type="checkbox"
                        checked={filters.categories.includes(category)}
                        onChange={() =>
                          setFilters((current) => ({
                            ...current,
                            categories: toggleValue(
                              current.categories,
                              category,
                            ),
                          }))
                        }
                        className={checkboxClasses}
                      />
                      <span className="truncate">{category}</span>
                    </label>
                  ))
                )}
              </div>
            </fieldset>

            <div className="border-t border-border pt-5">
              <label htmlFor="filter-location" className={sectionLabel}>
                Location
              </label>

              <Input
                id="filter-location"
                value={filters.location}
                onChange={(event) =>
                  setFilters((current) => ({
                    ...current,
                    location: event.target.value,
                  }))
                }
                placeholder="e.g. Dhaka, Bangladesh"
                className="mt-2.5"
              />
            </div>

            <fieldset className="border-t border-border pt-5">
              <legend className={sectionLabel}>Rental type</legend>

              <div className="mt-2.5 space-y-2">
                {RENT_TYPES.map((rentType) => (
                  <label
                    key={rentType}
                    className="flex cursor-pointer items-center gap-2.5 text-sm text-foreground"
                  >
                    <input
                      type="checkbox"
                      checked={filters.rentTypes.includes(rentType)}
                      onChange={() =>
                        setFilters((current) => ({
                          ...current,
                          rentTypes: toggleValue(current.rentTypes, rentType),
                        }))
                      }
                      className={checkboxClasses}
                    />
                    {rentType}
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="border-t border-border pt-5">
              <span className={sectionLabel}>Price range</span>

              <div className="mt-2.5 flex items-center gap-2">
                <Input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  value={filters.minPrice}
                  onChange={(event) =>
                    setFilters((current) => ({
                      ...current,
                      minPrice: event.target.value,
                    }))
                  }
                  placeholder="Min"
                  aria-label="Minimum price"
                />
                <span aria-hidden className="text-muted-foreground">
                  –
                </span>
                <Input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  value={filters.maxPrice}
                  onChange={(event) =>
                    setFilters((current) => ({
                      ...current,
                      maxPrice: event.target.value,
                    }))
                  }
                  placeholder="Max"
                  aria-label="Maximum price"
                />
              </div>
            </div>

            <div className="border-t border-border pt-5">
              <span className={sectionLabel}>Availability</span>

              <label className="mt-2.5 flex cursor-pointer items-center gap-2.5 text-sm text-foreground">
                <input
                  type="checkbox"
                  checked={filters.availableOnly}
                  onChange={(event) =>
                    setFilters((current) => ({
                      ...current,
                      availableOnly: event.target.checked,
                    }))
                  }
                  className={checkboxClasses}
                />
                Available Only
              </label>
            </div>
          </div>

          <button
            type="button"
            onClick={clearFilters}
            disabled={!isFiltered && searchInput === ""}
            className={cn(
              buttonVariants({ variant: "outline" }),
              "mt-5 h-10 w-full gap-2 disabled:opacity-50",
            )}
          >
            <RotateCcwIcon aria-hidden className="size-3.5" />
            Clear All Filters
          </button>
        </aside>

        <div className="min-w-0">
          <p className="text-sm text-muted-foreground" role="status">
            {loading && items.length === 0
              ? "Loading equipment…"
              : `Showing ${rangeStart}–${rangeEnd} of ${filtered.length} equipment`}
          </p>

          {error ? (
            <div className="mt-4 rounded-xl border border-dashed border-destructive/40 px-6 py-14 text-center">
              <p className="font-medium text-foreground">
                Couldn&apos;t load equipment
              </p>
              <p className="mt-1 text-sm text-muted-foreground">{error}</p>
            </div>
          ) : filtered.length === 0 && !loading ? (
            <div className="mt-4 rounded-xl border border-dashed border-border px-6 py-14 text-center">
              <p className="font-medium text-foreground">No equipment found</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Try a different search term or adjust the filters.
              </p>
            </div>
          ) : (
            <>
              <ul
                className={cn(
                  "mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3",
                  loading && "opacity-60 transition-opacity",
                )}
                aria-busy={loading}
              >
                {loading && items.length === 0
                  ? Array.from({ length: 9 }, (_, index) => (
                      <CardSkeleton key={index} />
                    ))
                  : visible.map((item, index) => (
                      <EquipmentCard
                        key={item.id || `equipment-${index}`}
                        item={item}
                      />
                    ))}
              </ul>

              {totalPages > 1 && (
                <nav
                  aria-label="Pagination"
                  className="mt-6 flex items-center justify-center gap-4"
                >
                  <button
                    type="button"
                    onClick={() => setPage((current) => current - 1)}
                    disabled={currentPage === 1}
                    className={cn(
                      buttonVariants({ variant: "outline" }),
                      "h-9 px-4 disabled:pointer-events-none disabled:opacity-50",
                    )}
                  >
                    Previous
                  </button>

                  <span className="text-sm text-muted-foreground">
                    Page {currentPage} of {totalPages}
                  </span>

                  <button
                    type="button"
                    onClick={() => setPage((current) => current + 1)}
                    disabled={currentPage === totalPages}
                    className={cn(
                      buttonVariants({ variant: "outline" }),
                      "h-9 px-4 disabled:pointer-events-none disabled:opacity-50",
                    )}
                  >
                    Next
                  </button>
                </nav>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
