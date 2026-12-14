"use server";

import { getTokenFromServer } from "@/lib/getTokenFromServer";
import type { UserRole } from "@/lib/api/user";

const BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:5000";

/**
 * `PATCH /users/:id/role` — promotes or demotes an account.
 *
 * The backend rejects anything outside `customer | owner | admin` with a 400,
 * and answers 404 for an id that matches no account, so both surface here as
 * a thrown error for the caller to roll back against.
 *
 * `"use server"` makes this run inside the Next.js server: the JWT comes from
 * the request's session cookie (`getTokenFromServer`) and is never logged.
 */
export const updateUserRole = async (userId: string, role: UserRole) => {
  let token: string | null = null;

  try {
    token = (await getTokenFromServer()) ?? null;
  } catch {
    // No session — the backend answers with its own 401 below.
  }

  if (!token) {
    throw new Error("Not signed in — no JWT available for the role update");
  }

  const res = await fetch(
    `${BASE_URL}/users/${encodeURIComponent(userId)}/role`,
    {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ role }),
    },
  );

  if (!res.ok) {
    throw new Error(`Role update failed with status ${res.status}`);
  }

  return res.json();
};
