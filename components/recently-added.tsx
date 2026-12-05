import Link from "next/link";
import {
  CameraIcon,
  ConstructionIcon,
  DropletsIcon,
  type LucideIcon,
} from "lucide-react";

import { Card, CardDescription, CardTitle } from "@/components/ui/card";

const recentListings: {
  icon: LucideIcon;
  title: string;
  category: string;
  price: string;
}[] = [
  {
    icon: ConstructionIcon,
    title: "Scaffolding Set",
    category: "Construction",
    price: "$80/day",
  },
  {
    icon: CameraIcon,
    title: "Drone Camera",
    category: "Photography",
    price: "$70/day",
  },
  {
    icon: DropletsIcon,
    title: "Water Pump",
    category: "Agriculture",
    price: "$100/day",
  },
];

export function RecentlyAdded() {
  return (
    <section>
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
        <h2 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          Recently added
        </h2>

        <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted-foreground">
          Fresh listings from our owners.
        </p>

        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {recentListings.map((listing) => (
            <Link key={listing.title} href="/all-equipment">
              <Card className="flex items-center gap-4 border border-border bg-card p-4 shadow-sm ring-0 transition-shadow hover:shadow-md">
                <span
                  aria-hidden
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"
                >
                  <listing.icon className="size-5" />
                </span>

                <div className="min-w-0">
                  <CardTitle className="truncate text-sm font-semibold">
                    {listing.title}
                  </CardTitle>
                  <CardDescription className="truncate text-sm">
                    {listing.category} · {listing.price}
                  </CardDescription>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
