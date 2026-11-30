import type { Metadata } from "next";

import { EquipmentCatalog } from "@/components/equipment-catalog";
import { EquipmentIllustration } from "@/components/equipment-illustration";

export const metadata: Metadata = {
  title: "All Equipment",
  description:
    "Find the perfect equipment for your project or event — browse verified listings from trusted owners.",
};

export default function Page() {
  return (
    <section className="bg-background">
      {/* Hero header */}

      <div className="bg-[#3b2416]">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-10 sm:px-6 lg:py-14">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-xs font-semibold tracking-[0.2em] text-[#e8834a] uppercase">
              <span aria-hidden className="h-px w-4 bg-[#e8834a]" />
              Explore &amp; Rent
              <span aria-hidden className="h-px w-4 bg-[#e8834a]" />
            </p>

            <h1 className="mt-3 text-3xl leading-[1.1] font-bold tracking-tight text-white sm:text-4xl lg:text-5xl">
              All Equipment
            </h1>

            <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/70 sm:text-base">
              Find the perfect equipment for your project or event.
            </p>
          </div>

          <div className="relative hidden aspect-[3/2] w-40 shrink-0 overflow-hidden rounded-xl ring-1 ring-white/10 sm:block lg:w-56">
            <EquipmentIllustration />
          </div>
        </div>
      </div>

      {/* Catalog */}

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-10">
        <EquipmentCatalog />
      </div>
    </section>
  );
}
