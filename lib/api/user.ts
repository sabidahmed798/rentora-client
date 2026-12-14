import { getTokenFromClient } from "@/lib/getTokenFromClient";

const BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:5000";

/**
 * Roles an account can hold. Mirrors the `role` enum in `lib/auth.ts`
 * (better-auth's `additionalFields.role`), which is what the backend validates
 * against on `PATCH /users/:id/role`.
 */
export type UserRole = "customer" | "owner" | "admin";

export const USER_ROLES: readonly UserRole[] = [
  "customer",
  "owner",
  "admin",
] as const;

/** A document from better-auth's `user` collection, as `GET /users` returns it. */
export type AppUser = {
  /** Mongo document id — stored as `_id`, some payloads use `id`. */
  _id?: string;
  id?: string;

  name: string;
  email: string;

  /**
   * Accounts written before better-auth's `role` field existed store no role
   * at all. They read as `customer` — the same default `lib/auth.ts` gives
   * new signups — until an admin promotes them.
   */
  role: UserRole;
  image?: string | null;

  /** ISO timestamp of the signup. */
  createdAt?: string;
  updatedAt?: string;
};

const roleLabels: Record<UserRole, string> = {
  customer: "Customer",
  owner: "Owner",
  admin: "Admin",
};

/** Display label for a role; also the toast wording. */
export function roleLabel(role: UserRole): string {
  return roleLabels[role] ?? "Customer";
}

/** Mongo documents use `_id`, older payloads use `id` — either works as a key. */
export function userId(user: AppUser): string {
  return user._id ?? user.id ?? "";
}

function toText(value: unknown, fallback = ""): string {
  if (value === null || value === undefined) return fallback;
  return String(value).trim() || fallback;
}

/** Unknown or missing roles collapse to `customer`, never to `undefined`. */
function toRole(value: unknown): UserRole {
  const text = toText(value).toLowerCase();
  return (USER_ROLES as readonly string[]).includes(text)
    ? (text as UserRole)
    : "customer";
}

/**
 * The backend returns raw Mongo documents, so every field is coerced instead
 * of trusting the payload shape — older accounts miss `role`, Google signups
 * may miss `image`.
 */
export function normalizeUsers(payload: unknown): AppUser[] {
  if (!Array.isArray(payload)) return [];

  return payload
    .filter(
      (item): item is Record<string, unknown> =>
        typeof item === "object" && item !== null,
    )
    .map((item) => ({
      _id: toText(item._id) || toText(item.id) || undefined,
      id: toText(item.id) || toText(item._id) || undefined,
      name: toText(item.name) || toText(item.email) || "Unnamed account",
      email: toText(item.email),
      role: toRole(item.role),
      image: typeof item.image === "string" ? item.image : null,
      createdAt: toText(item.createdAt) || undefined,
      updatedAt: toText(item.updatedAt) || undefined,
    }));
}

/**
 * Loads every registered account, newest signup first.
 *
 * `GET /users` is JWT-protected on the backend, so the better-auth JWT is
 * attached as a Bearer header. The token comes from `getTokenFromClient()`
 * (better-auth's official `/token` endpoint, backed by the session cookie —
 * nothing is persisted in localStorage).
 */
export const getUsers = async (): Promise<AppUser[]> => {
  const token = await getTokenFromClient().catch(() => null);

  const res = await fetch(`${BASE_URL}/users`, {
    cache: "no-store",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!res.ok) {
    throw new Error(`Failed to load users (${res.status})`);
  }

  return normalizeUsers(await res.json());
};
