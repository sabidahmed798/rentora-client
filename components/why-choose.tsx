import type { LucideIcon } from "lucide-react";
import {
  CalendarIcon,
  CreditCardIcon,
  ShieldCheckIcon,
  TagIcon,
} from "lucide-react";

import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const reasons: { icon: LucideIcon; title: string; description: string }[] = [
  {
    icon: TagIcon,
    title: "Fair prices",
    description: "Rent by the day, week, month instead of buying.",
  },
  {
    icon: ShieldCheckIcon,
    title: "Verified owners",
    description: "Every listing is approved by an admin first.",
  },
  {
    icon: CalendarIcon,
    title: "Flexible periods",
    description: "Choose your own start and end dates.",
  },
  {
    icon: CreditCardIcon,
    title: "Secure payments",
    description: "Checkout is handled safely by Stripe.",
  },
];

export function WhyChoose() {
  return (
    <section>
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
        <h2 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          Why choose Rentora
        </h2>

        <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted-foreground">
          A rental marketplace built around trust and flexibility.
        </p>

        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {reasons.map((reason) => (
            <Card
              key={reason.title}
              className="border border-border bg-card p-6 shadow-sm ring-0"
            >
              <span
                aria-hidden
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"
              >
                <reason.icon className="size-5" />
              </span>

              <CardHeader className="gap-1.5 p-0">
                <CardTitle className="font-semibold">
                  {reason.title}
                </CardTitle>
                <CardDescription className="leading-relaxed">
                  {reason.description}
                </CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}
