import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const steps: { step: string; title: string; description: string }[] = [
  {
    step: "01",
    title: "Find equipment",
    description:
      "Search by name or location and filter by category, price, and availability.",
  },
  {
    step: "02",
    title: "Book your dates",
    description:
      "Pick dates and quantity. The total is calculated for you.",
  },
  {
    step: "03",
    title: "Pay and collect",
    description:
      "Pay with Stripe, then receive or pick up your equipment.",
  },
];

export function HowItWorks() {
  return (
    <section>
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
        <h2 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          How it works
        </h2>

        <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted-foreground">
          Three steps from search to pickup.
        </p>

        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {steps.map((step) => (
            <Card
              key={step.step}
              className="border border-border bg-card p-6 shadow-sm ring-0"
            >
              <span
                aria-hidden
                className="block text-3xl font-bold tracking-tight text-primary"
              >
                {step.step}
              </span>

              <CardHeader className="mt-3 gap-1.5 p-0">
                <CardTitle className="font-semibold">{step.title}</CardTitle>
                <CardDescription className="leading-relaxed">
                  {step.description}
                </CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}
