"use client";

import { useEffect, useState } from "react";
import { MoonIcon, ShieldCheckIcon, SunIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { cn } from "cn";

import { authClient } from "@/lib/auth-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  getUsers,
  roleLabel,
  userId,
  USER_ROLES,
  type AppUser,
  type UserRole,
} from "@/lib/api/user";
import { updateUserRole } from "@/lib/actions/users";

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

const columns = ["Name", "Email", "Role", "Registration Date", "Actions"] as const;

const roleStyles: Record<UserRole, string> = {
  customer:
    "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-400",
  owner:
    "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400",
  admin:
    "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-400",
};

/** `12 Nov 2026` from a stored ISO string; `—` when missing or unparseable. */
function formatDate(value?: string): string {
  if (!value) return "—";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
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

function RolePill({ role }: { role: UserRole }) {
  return (
    <Badge
      className={cn("h-7 rounded-full px-3 font-medium", roleStyles[role])}
    >
      {roleLabel(role)}
    </Badge>
  );
}

/**
 * The Change Role control. One select per row: picking a role fires the PATCH
 * straight away, and the row stays disabled until the request settles so two
 * clicks cannot race each other.
 */
function RoleSelect({
  user,
  busy,
  onChange,
}: {
  user: AppUser;
  busy: boolean;
  onChange: (role: UserRole) => void;
}) {
  return (
    <Select
      value={user.role}
      onValueChange={(value) => {
        if (!value || value === user.role) return;
        onChange(value as UserRole);
      }}
    >
      <SelectTrigger
        size="sm"
        disabled={busy}
        aria-label={`Change role for ${user.name}`}
        className="w-32"
      >
        <SelectValue>
          {(value: string | null) =>
            roleLabel((value ?? user.role) as UserRole)
          }
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {USER_ROLES.map((role) => (
          <SelectItem key={role} value={role}>
            {roleLabel(role)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const ManageUsersPage = () => {
  const [users, setUsers] = useState<AppUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // better-auth's client session type collapses to `never` in this repo, so
  // the shape is narrowed here (same workaround as DashboardSidber.tsx).
  const { data: sessionData, isPending } = authClient.useSession();
  const session = sessionData as
    | { user?: { id?: string; name?: string; email?: string; role?: string } }
    | null;
  const isAdmin = session?.user?.role === "admin";

  // The list is only fetched for an administrator — and the sidebar only shows
  // this link to one — so a customer who types the URL never pulls the roster.
  useEffect(() => {
    let cancelled = false;

    if (isPending || !isAdmin) return;

    const fetchUsers = async () => {
      try {
        const list = await getUsers();

        if (!cancelled) {
          setUsers(list);
          setError(null);
        }
      } catch {
        if (!cancelled) {
          setError("We couldn't load your users. Please try again.");
        }
      }
    };

    fetchUsers();

    return () => {
      cancelled = true;
    };
  }, [isPending, isAdmin]);

  const loading =
    isPending || (isAdmin && users === null && error === null);

  /**
   * Optimistically flips the pill and the select, then reconciles with the
   * API — a failed write rolls the row back so the table never claims a
   * promotion that did not happen.
   */
  async function changeRole(user: AppUser, role: UserRole) {
    const id = userId(user);
    if (!id || busyId) return;

    const previous = user.role;
    setBusyId(id);
    setUsers((current) =>
      current?.map((entry) =>
        userId(entry) === id ? { ...entry, role } : entry,
      ) ?? current,
    );

    try {
      await updateUserRole(id, role);
      setError(null);
      toast.add({
        type: "success",
        title: "Role updated",
        description: `${user.name}'s role is now ${roleLabel(role)}.`,
      });
    } catch {
      setUsers((current) =>
        current?.map((entry) =>
          userId(entry) === id ? { ...entry, role: previous } : entry,
        ) ?? current,
      );
      toast.add({
        type: "error",
        title: "Couldn't change role",
        description: `${user.name}'s role is unchanged. Please try again.`,
      });
    } finally {
      setBusyId(null);
    }
  }

  const avatarInitials = initialsOf(session?.user?.name) || "AD";

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl leading-tight font-bold tracking-tight text-foreground sm:text-3xl">
            Manage Users
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Admin dashboard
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

      <div className="rounded-2xl border border-border bg-card p-4 sm:p-6">
        {loading ? (
          <div
            role="status"
            className="rounded-xl border border-dashed border-border px-6 py-14 text-center"
          >
            <p className="font-medium text-foreground">Loading users…</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Fetching every registered account.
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
            <p className="mt-3 font-medium text-foreground">
              Admins only
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Sign in with an administrator account to manage users.
            </p>
          </div>
        ) : (users ?? []).length === 0 ? (
          <div className="rounded-xl border border-dashed border-border px-6 py-14 text-center">
            <p className="font-medium text-foreground">No users yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Registered accounts will show up here.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop / tablet — table. The shadcn Table scrolls its own
                container, so it degrades gracefully on narrow tablets. */}
            <div className="hidden md:block">
              <Table className="min-w-[820px]">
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
                  {(users ?? []).map((user) => {
                    const id = userId(user);
                    const busy = busyId === id;

                    return (
                      <TableRow key={id || user.email}>
                        <TableCell className="px-3 py-4">
                          <div className="flex items-center gap-3">
                            {user.image ? (
                              <img
                                src={user.image}
                                alt=""
                                className="size-9 shrink-0 rounded-full border border-border object-cover"
                              />
                            ) : (
                              <span
                                aria-hidden
                                className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground"
                              >
                                {initialsOf(user.name) || "?"}
                              </span>
                            )}
                            <p className="font-medium break-words text-foreground">
                              {user.name}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell className="px-3 py-4 break-all text-muted-foreground">
                          {user.email || "—"}
                        </TableCell>
                        <TableCell className="px-3 py-4">
                          <RolePill role={user.role} />
                        </TableCell>
                        <TableCell className="px-3 py-4 whitespace-nowrap text-muted-foreground">
                          {formatDate(user.createdAt)}
                        </TableCell>
                        <TableCell className="px-3 py-4">
                          <RoleSelect
                            user={user}
                            busy={busy}
                            onChange={(role) => changeRole(user, role)}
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
              {(users ?? []).map((user) => {
                const id = userId(user);
                const busy = busyId === id;

                return (
                  <li
                    key={id || user.email}
                    className="rounded-xl border border-border p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        {user.image ? (
                          <img
                            src={user.image}
                            alt=""
                            className="size-9 shrink-0 rounded-full border border-border object-cover"
                          />
                        ) : (
                          <span
                            aria-hidden
                            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground"
                          >
                            {initialsOf(user.name) || "?"}
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="truncate font-medium text-foreground">
                            {user.name}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-muted-foreground">
                            {user.email || "—"}
                          </p>
                        </div>
                      </div>
                      <RolePill role={user.role} />
                    </div>

                    <dl className="mt-3 grid grid-cols-2 gap-x-2 gap-y-3 text-sm">
                      <div>
                        <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                          Registered
                        </dt>
                        <dd className="mt-1 text-foreground">
                          {formatDate(user.createdAt)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                          Change Role
                        </dt>
                        <dd className="mt-1">
                          <RoleSelect
                            user={user}
                            busy={busy}
                            onChange={(role) => changeRole(user, role)}
                          />
                        </dd>
                      </div>
                    </dl>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </div>
  );
};

export default ManageUsersPage;
