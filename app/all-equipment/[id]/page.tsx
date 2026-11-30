import type { Metadata } from "next";

import { EquipmentDetail } from "@/components/equipment-detail";

export const metadata: Metadata = {
  title: "Equipment details",
  description: "View rental details, pricing and availability for this listing.",
};

type Props = {
  params: Promise<{ id: string }>;
};

export default async function EquipmentDetailPage({ params }: Props) {
  const { id } = await params;

  return <EquipmentDetail id={id} />;
}
