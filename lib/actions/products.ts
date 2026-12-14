import { getTokenFromClient } from "@/lib/getTokenFromClient";

const BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:5000";


export  const createproduct = async (data: FormData) => {
  const token = await getTokenFromClient().catch(() => null);

   const res = await fetch(`${BASE_URL}/product`,{
    method: "POST",
    headers: {
        'content-type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(data),

   } );
   return res.json(); 
}

export const deleteproduct = async (productId: string) => {
  const token = await getTokenFromClient().catch(() => null);

  const res = await fetch(`${BASE_URL}/product/${productId}`, {
    method: "DELETE",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    throw new Error(`Delete failed with status ${res.status}`);
  }
  return res.json();
};

/**
 * `PATCH /product/:id` — writes the admin edit form back to the listing.
 *
 * The backend whitelists the keys it will set (listing details, numeric
 * price/quantity and `status`), answers 400 for an empty name/category or a
 * bad number/status, and 404 for an unknown id — all of which surface here
 * as a thrown error so the caller can roll its optimistic update back.
 */
export const updateProduct = async (
  productId: string,
  patch: Record<string, unknown>,
) => {
  const token = await getTokenFromClient().catch(() => null);

  const res = await fetch(`${BASE_URL}/product/${encodeURIComponent(productId)}`, {
    method: "PATCH",
    headers: {
      "content-type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(patch),
  });

  if (!res.ok) {
    throw new Error(`Update failed with status ${res.status}`);
  }

  return res.json();
};