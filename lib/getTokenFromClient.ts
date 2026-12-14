import { authClient } from "./auth-client";

/**
 * Reads the caller's JWT from better-auth's `GET /token` endpoint
 * (`jwtClient()` is registered in `lib/auth-client.ts`, `jwt()` in
 * `lib/auth.ts`, so the route exists at `<baseURL>/token`).
 *
 * Runs **in the browser** — the request carries the session cookie because it
 * is same-origin. Returns `null` instead of throwing when there is no session
 * or the call fails, so callers decide how to report it.
 *
 * For a log line that lands in the `next dev` terminal, fetch the token on the
 * server instead (`auth.api.getToken({ headers: await headers() })`).
 */
export const getTokenFromClient = async (): Promise<string | null> => {
  const { data, error } = await authClient.token({ query: {} });

  if (error || !data?.token) return null;

  return data.token;
};
