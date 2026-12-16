import Link from "next/link";
import {
  ArrowUpFromLineIcon,
  BoxesIcon,
  CameraIcon,
  ConstructionIcon,
  CpuIcon,
  HardDriveIcon,
  MonitorIcon,
  SmartphoneIcon,
  SpeakerIcon,
  SproutIcon,
  TruckIcon,
  WrenchIcon,
  ZapIcon,
  type LucideIcon,
} from "lucide-react";
import { cn } from "cn";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getfeaturedequipment, productId, type Product } from "@/lib/api/product";

const categoryIcons: Record<string, LucideIcon> = {
  Construction: ConstructionIcon,
  Photography: CameraIcon,
  Event: SpeakerIcon,
  Agriculture: SproutIcon,
  Vehicles: TruckIcon,
  Earthmoving: TruckIcon,
  Concrete: ConstructionIcon,
  Access: ArrowUpFromLineIcon,
  Power: ZapIcon,
  Tools: WrenchIcon,
  Electronics: CpuIcon,
  Storage: HardDriveIcon,
  Mobile: SmartphoneIcon,
  Audio: SpeakerIcon,
  Computers: MonitorIcon,
  Accessories: BoxesIcon,
  "Computer Parts": BoxesIcon,
  Wearables: BoxesIcon,
  Networking: BoxesIcon,
  Office: BoxesIcon,
  Furniture: BoxesIcon,
};

/** First usable image the product exposes (data URL or http URL). */
function resolveImage(product: Product): string | null {
  const candidates = [
    product.image,
    product.imageUrl,
    ...(product.images ?? []),
  ];

  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) {
      return candidate.trim();
    }
  }

  return null;
}

function formatPrice(price: number): string {
  return Number.isInteger(price) ? String(price) : price.toFixed(2);
}

function FeaturedCard({ product }: { product: Product }) {
  const Icon = categoryIcons[product.category] ?? BoxesIcon;
  const imageUrl = resolveImage(product);
  const rentType = product.rentType ?? "Daily";
  const price = Number(product.price) || 0;

  return (
    <Link href={`/all-equipment/${productId(product)}`}>
      <Card size="sm" className="transition-shadow hover:shadow-md">
        <CardContent className="flex flex-col gap-2.5">
          <div className="relative aspect-[16/9] overflow-hidden rounded-lg bg-primary/10">
            {imageUrl ? (
              <img
                src={imageUrl}
                alt={product.name}
                loading="lazy"
                className="absolute inset-0 size-full object-cover"
              />
            ) : (
              <span className="flex size-full items-center justify-center">
                <Icon aria-hidden className="size-8 text-primary" />
              </span>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <Badge className="max-w-[65%] truncate rounded-md bg-primary/10 text-foreground">
              {product.category}
            </Badge>

            <Badge className="rounded-md bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
              Available
            </Badge>
          </div>

          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-foreground">
              {product.name}
            </h3>

            <p className="mt-1 truncate text-xs text-muted-foreground">
              {product.location || "Location not set"} · {rentType}
            </p>
          </div>

          <div className="flex items-center justify-between gap-2">
            <p className="shrink-0 text-base font-bold text-foreground">
              ${formatPrice(price)}
              <span className="ml-1 text-xs font-normal text-muted-foreground">
                / {rentType.toLowerCase()}
              </span>
            </p>

            <span className={cn(buttonVariants({ size: "sm" }), "shrink-0")}>
              View details
            </span>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

export default async function FeaturedEquipment() {
  let products: Product[];

  try {
    products = await getfeaturedequipment();
  } catch (error) {
    // The homepage must not fail when the API is unreachable.
    console.error("Failed to load featured equipment:", error);
    return null;
  }

  if (products.length === 0) return null;

  return (
    <section>
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              Featured equipment
            </h2>

            <p className="mt-2 text-sm text-muted-foreground">
              Approved listings, ready to book.
            </p>
          </div>

          <Link
            href="/all-equipment"
            className={buttonVariants({
              variant: "outline",
              size: "lg",
              className: "px-4",
            })}
          >
            View all
          </Link>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product, index) => (
            <FeaturedCard
              key={productId(product) || `featured-${index}`}
              product={product}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
