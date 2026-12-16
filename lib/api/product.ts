const BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:5000"

export type RentType = "Daily" | "Weekly" | "Monthly"

export type AvailabilityFilter = "all" | "available" | "unavailable"

export type SortOption = "price_asc" | "price_desc" | "recent"

/** Query params sent to `GET /product` for server-side filtering/sorting. */
export type ProductQuery = {
  /** Free text matched against name + location by the backend. */
  search?: string
  /** Free text matched against the location field only. */
  location?: string
  /** Exact category match. "All" is treated as "no filter". */
  category?: string
  /** Multiple category matches (sent as repeated `category` params). */
  categories?: string[]
  /** Exact rent type match. "All" is treated as "no filter". */
  rentType?: string
  /** Multiple rent type matches (sent as repeated `rentType` params). */
  rentTypes?: string[]
  /** Inclusive price bounds (numbers, ignored when not a valid number). */
  minPrice?: string | number
  maxPrice?: string | number
  /** Availability state. "all" is treated as "no filter". */
  availability?: AvailabilityFilter
  /** Sort order: price_asc | price_desc | recent (newest first). */
  sort?: SortOption
  /** Only approved listings. Defaults to true for the public catalog. */
  approvedOnly?: boolean
}

export type Product = {
  id?: string
  _id?: string
  name: string
  category: string
  brand?: string
  model?: string
  condition?: string
  price: number
  quantity: number
  rentType: RentType
  location: string
  description?: string
  terms?: string
  status?: string
  image?: string | null
  imageUrl?: string | null
  images?: string[]
  rating?: number
  reviews?: number
  createdAt?: string
  updatedAt?: string
  /** Listing owner. Optional — most backends don't expose it yet. */
  owner?: {
    name?: string
    email?: string
    avatar?: string
  }
}

const toNumber = (value: string | number | undefined): number | null => {
  if (value === undefined || value === null || value === "") return null
  const parsed = typeof value === "number" ? value : Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null
}

/**
 * The listing's canonical id. Mongo documents carry `_id`, some payloads use
 * `id`, and a few carry both — every consumer (links, React keys, the
 * favorites store and its joins) must agree on which one wins, or a saved
 * favorite silently stops matching its listing.
 */
export const productId = (product: Pick<Product, "id" | "_id">): string =>
  product._id ?? product.id ?? ""

/** Builds the query string for server-side filtering, sorting and search. */
export function buildProductQuery(query: ProductQuery = {}): string {
  const params = new URLSearchParams()

  const search = query.search?.trim()
  if (search) params.set("search", search)

  const location = query.location?.trim()
  if (location) params.set("location", location)

  const category = query.category?.trim()
  if (category && category !== "All") params.set("category", category)

  for (const entry of query.categories ?? []) {
    const value = entry.trim()
    if (value && value !== "All") params.append("category", value)
  }

  const rentType = query.rentType?.trim()
  if (rentType && rentType !== "All") params.set("rentType", rentType)

  for (const entry of query.rentTypes ?? []) {
    const value = entry.trim()
    if (value && value !== "All") params.append("rentType", value)
  }

  const minPrice = toNumber(query.minPrice)
  if (minPrice !== null) params.set("minPrice", String(minPrice))

  const maxPrice = toNumber(query.maxPrice)
  if (maxPrice !== null) params.set("maxPrice", String(maxPrice))

  if (query.availability && query.availability !== "all") {
    params.set("availability", query.availability)
  }

  if (query.sort) params.set("sort", query.sort)

  if (query.approvedOnly !== false) params.set("status", "approved")

  return params.toString()
}

/** Unwraps the different response shapes a list endpoint may return. */
function unwrapList(payload: unknown): Product[] {
  if (Array.isArray(payload)) return payload as Product[]

  if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>
    const candidate =
      record.products ?? record.items ?? record.data ?? record.results
    if (Array.isArray(candidate)) return candidate as Product[]
  }

  return []
}

export const getproduct = async (query: ProductQuery = {}) => {
  const queryString = buildProductQuery(query)

  const res = await fetch(
    `${BASE_URL}/product${queryString ? `?${queryString}` : ""}`,
    { cache: "no-store" },
  )

  if (!res.ok) {
    throw new Error(`Failed to load equipment (${res.status})`)
  }

  return unwrapList(await res.json())
}

/**
 * Featured listings for the homepage: approved (not pending/rejected) and
 * ready to book (quantity > 0), newest first.
 */
export const getfeaturedequipment = async (limit = 6): Promise<Product[]> => {
  const res = await fetch(
    `${BASE_URL}/featured-equipment?limit=${encodeURIComponent(limit)}`,
    { cache: "no-store" },
  )

  if (!res.ok) {
    throw new Error(`Failed to load featured equipment (${res.status})`)
  }

  return unwrapList(await res.json())
}

export const getproductById = async (id: string): Promise<Product> => {
  const res = await fetch(`${BASE_URL}/product/${encodeURIComponent(id)}`, {
    cache: "no-store",
  })

  if (!res.ok) {
    throw new Error(`Equipment not found (${res.status})`)
  }

  const payload = await res.json()

  if (Array.isArray(payload)) {
    const first = unwrapList(payload)[0]
    if (first) return first
    throw new Error("Equipment not found (404)")
  }

  if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>
    const product = record.product ?? record.data ?? record
    if (product && typeof product === "object") return product as Product
  }

  throw new Error("Equipment not found (404)")
}
