"use client";

import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { MoonIcon, SunIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { cn } from "cn";

import { authClient, useSession } from "@/lib/auth-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import { getproduct, type Product } from "@/lib/api/product";
import { getRentals, type Rental } from "@/lib/api/rental";
import { ownedProducts, ownedRentals, toText } from "@/lib/owner-scope";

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

function initialsOf(name?: string | null): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);

  if (parts.length === 0) return "";

  return parts
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

// better-auth's client session type collapses to `never` in this repo, so the
// shape is narrowed here (same workaround as DashboardSidber.tsx).
type SessionUser = {
  id?: string;
  name?: string | null;
  email?: string;
  image?: string | null;
  emailVerified?: boolean;
  role?: string;
  phone?: string;
  address?: string;
};

type ProfileForm = {
  name: string;
  email: string;
  image: string;
  phone: string;
  address: string;
};

type Stats = {
  listed: number;
  rentals: number;
  earned: number;
};

const roleLabels: Record<string, string> = {
  owner: "Equipment owner",
  customer: "Renter",
  admin: "Administrator",
};

const dashboardLabels: Record<string, string> = {
  owner: "Owner dashboard",
  customer: "Customer dashboard",
  admin: "Admin dashboard",
};

/** Picked photos are inlined as data URLs, so keep them small enough to store. */
const MAX_PHOTO_BYTES = 500_000;

/**
 * Stats for the summary card. Attribution lives in lib/owner-scope.ts so the
 * owner overview counts the same listings and bookings.
 */
function computeStats(
  products: Product[],
  rentals: Rental[],
  user: SessionUser,
): Stats {
  const owned = ownedProducts(products, user);
  const mine = ownedRentals(rentals, user, owned);

  const earned = mine
    .filter((rental) => rental.paymentStatus === "paid")
    .reduce((sum, rental) => sum + rental.total, 0);

  return {
    listed: owned.length,
    rentals: mine.length,
    earned,
  };
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <p className="text-xl font-bold text-foreground">{value}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

const ProfilePage = () => {
  // better-auth's client session type collapses to `never` in this repo, so
  // the shape is narrowed here (same workaround as DashboardSidber.tsx).
  const { data: sessionData, isPending, refetch } = useSession();
  const session = sessionData as { user?: SessionUser } | null;
  const user = session?.user;

  const [saved, setSaved] = useState<ProfileForm | null>(null);
  const [form, setForm] = useState<ProfileForm | null>(null);
  const [saving, setSaving] = useState(false);

  const [stats, setStats] = useState<Stats | null>(null);
  const [statsPending, setStatsPending] = useState(true);
  // Set when the saved image URL fails to load, so we can fall back to the
  // initials avatar instead of an empty circle. Tagged with the URL it was
  // set for, so a new URL gets a fresh attempt without an effect.
  const [brokenPhoto, setBrokenPhoto] = useState<string | null>(null);

  const photo = form?.image.trim();
  const photoBroken = Boolean(photo) && brokenPhoto === photo;

  const photoInputRef = useRef<HTMLInputElement>(null);
  const hydratedId = useRef<string | null>(null);
  const statsKeyRef = useRef<string | null>(null);

  // Seed the form from the session once — later refetches must not clobber
  // whatever the user is typing.
  useEffect(() => {
    const id = user?.id;
    if (!id || hydratedId.current === id) return;

    hydratedId.current = id;
    const seed: ProfileForm = {
      name: user.name ?? "",
      email: user.email ?? "",
      image: user.image ?? "",
      phone: user.phone ?? "",
      address: user.address ?? "",
    };

    setSaved(seed);
    setForm(seed);
  }, [user]);

  useEffect(() => {
    const account = user;

    // Signed out (or session still resolving) → nothing to load. The derived
    // `statsLoading` below reads as done for a resolved signed-out visitor.
    if (!account?.id) return;

    const key = `${account.id}:${account.email ?? ""}`;
    // Same account → don't refetch just because the session object changed.
    if (statsKeyRef.current === key) return;
    statsKeyRef.current = key;

    let cancelled = false;

    const fetchStats = async () => {
      try {
        const [products, rentals] = await Promise.all([
          getproduct(),
          getRentals(),
        ]);

        if (!cancelled) setStats(computeStats(products, rentals, account));
      } catch {
        // No backend → show "—" instead of pretending the numbers are zero.
        if (!cancelled) setStats(null);
      } finally {
        if (!cancelled) setStatsPending(false);
      }
    };

    fetchStats();

    return () => {
      cancelled = true;
    };
  }, [user, isPending]);

  // Session still resolving, or a signed-in account waiting on its fetch.
  const statsLoading = isPending || (Boolean(user?.id) && statsPending);

  const dirty =
    form !== null &&
    saved !== null &&
    (form.name !== saved.name ||
      form.image !== saved.image ||
      form.phone !== saved.phone ||
      form.address !== saved.address);

  function update(patch: Partial<ProfileForm>) {
    setForm((current) => (current ? { ...current, ...patch } : current));
  }

  function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (file.size > MAX_PHOTO_BYTES) {
      toast.add({
        type: "error",
        title: "That photo is too large",
        description: "Pick an image under 500 KB, or paste a URL instead.",
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => update({ image: String(reader.result ?? "") });
    reader.onerror = () =>
      toast.add({
        type: "error",
        title: "Couldn't read that file",
        description: "Please try another image.",
      });
    reader.readAsDataURL(file);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form || !saved) return;

    const name = form.name.trim();
    if (!name) {
      toast.add({
        type: "error",
        title: "Name is required",
        description: "Renters see this name on your listings.",
      });
      return;
    }

    const next: ProfileForm = { ...form, name };

    // better-auth's client types don't surface this repo's additional user
    // fields on `updateUser` (the same inference gap that collapses the
    // session type), but the endpoint does accept any field declared with
    // `input: true` in lib/auth.ts. Passing a typed variable rather than an
    // object literal keeps TS from rejecting the extra keys.
    const payload: {
      name: string;
      image: string;
      phone: string;
      address: string;
    } = {
      name: next.name,
      image: next.image.trim(),
      phone: next.phone.trim(),
      address: next.address.trim(),
    };

    setSaving(true);
    try {
      // Email is intentionally absent: better-auth rejects it on this route.
      const { error } = await authClient.updateUser(payload);

      if (error) throw new Error(error.message || "Update failed");

      setSaved(next);
      setForm(next);
      await refetch();
      toast.add({
        type: "success",
        title: "Profile updated",
        description: "Your name, photo, and contact details are saved.",
      });
    } catch (err) {
      toast.add({
        type: "error",
        title: "Couldn't save your profile",
        description:
          err instanceof Error && err.message
            ? err.message
            : "Please try again.",
      });
    } finally {
      setSaving(false);
    }
  }

  const role = toText(user?.role);
  const displayName = form?.name.trim() || "Your name";
  const avatarInitials = initialsOf(form?.name) || "AB";

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl leading-tight font-bold tracking-tight text-foreground sm:text-3xl">
            My profile
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {dashboardLabels[role] ?? "Dashboard"}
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

      <div className="grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
        {/* Summary card */}
        <Card className="h-fit [--card-spacing:--spacing(6)]">
          <CardContent className="flex flex-col items-center gap-4 text-center">
            {photo && !photoBroken ? (
              <img
                src={photo}
                alt=""
                onError={() => {
                  setBrokenPhoto(photo);
                  toast.add({
                    type: "error",
                    title: "That image didn't load",
                    description:
                      "Use a direct link to an image file (.jpg/.png or a CDN URL), not a photo page.",
                  });
                }}
                className="size-28 rounded-full bg-primary object-cover"
              />
            ) : (
              <span
                aria-hidden="true"
                className="flex size-28 items-center justify-center rounded-full bg-primary text-3xl font-semibold text-primary-foreground"
              >
                {avatarInitials}
              </span>
            )}

            <div className="flex flex-col gap-1">
              <p className="text-lg font-bold text-foreground">{displayName}</p>
              <p className="text-sm text-muted-foreground">
                {form?.email || "—"}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <Badge className="bg-primary/10 text-primary" variant="secondary">
                {roleLabels[role] ?? "Member"}
              </Badge>
              <Badge
                className={cn(
                  user?.emailVerified
                    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400"
                    : "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400",
                )}
                variant="secondary"
              >
                {user?.emailVerified ? "Verified" : "Unverified"}
              </Badge>
            </div>

            <Button
              type="button"
              variant="outline"
              className="border-primary/40 text-primary hover:bg-primary/10 hover:text-primary"
              onClick={() => photoInputRef.current?.click()}
            >
              Change photo
            </Button>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handlePhotoChange}
            />

            <dl className="mt-2 grid w-full grid-cols-3 gap-2">
              <Stat
                value={statsLoading ? "…" : stats ? String(stats.listed) : "—"}
                label="Listed"
              />
              <Stat
                value={statsLoading ? "…" : stats ? String(stats.rentals) : "—"}
                label="Rentals"
              />
              <Stat
                value={
                  statsLoading
                    ? "…"
                    : stats
                      ? `$${stats.earned.toLocaleString()}`
                      : "—"
                }
                label="Earned"
              />
            </dl>
          </CardContent>
        </Card>

        {/* Personal information */}
        <form onSubmit={handleSubmit}>
          <Card className="[--card-spacing:--spacing(6)]">
            <CardHeader>
              <CardTitle className="text-base font-semibold">
                Personal information
              </CardTitle>
              <CardDescription>
                Renters see your name and photo on your listings.
              </CardDescription>
            </CardHeader>

            <CardContent>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="profile-name">Name</Label>
                  <Input
                    id="profile-name"
                    name="name"
                    placeholder="Your name"
                    value={form?.name ?? ""}
                    onChange={(event) => update({ name: event.target.value })}
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="profile-email">Email</Label>
                  <Input
                    id="profile-email"
                    name="email"
                    type="email"
                    value={form?.email ?? ""}
                    disabled
                    readOnly
                    className="bg-muted text-muted-foreground"
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="profile-phone">Phone number</Label>
                  <Input
                    id="profile-phone"
                    name="phone"
                    type="tel"
                    placeholder="01XXXXXXXXX"
                    value={form?.phone ?? ""}
                    onChange={(event) => update({ phone: event.target.value })}
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="profile-image">Profile image URL</Label>
                  <Input
                    id="profile-image"
                    name="image"
                    type="url"
                    placeholder="https://"
                    value={form?.image ?? ""}
                    onChange={(event) => update({ image: event.target.value })}
                  />
                  <p className="text-xs text-muted-foreground">
                    Direct link to an image file (.jpg/.png or a CDN URL) — not
                    a photo page like unsplash.com/photos/…
                  </p>
                </div>

                <div className="flex flex-col gap-2 sm:col-span-2">
                  <Label htmlFor="profile-address">Address</Label>
                  <Input
                    id="profile-address"
                    name="address"
                    placeholder="House, road, area, city"
                    value={form?.address ?? ""}
                    onChange={(event) =>
                      update({ address: event.target.value })
                    }
                  />
                </div>
              </div>
            </CardContent>

            <div className="flex flex-wrap gap-3">
              <Button type="submit" size="lg" disabled={saving || !form}>
                {saving ? "Saving…" : "Save changes"}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="border-primary/40 text-primary hover:bg-primary/10 hover:text-primary"
                disabled={!dirty || saving}
                onClick={() => setForm(saved)}
              >
                Cancel
              </Button>
            </div>
          </Card>
        </form>
      </div>
    </div>
  );
};

export default ProfilePage;
