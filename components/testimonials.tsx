import { StarIcon } from "lucide-react";

import { Card, CardDescription } from "@/components/ui/card";

const reviews: { rating: number; quote: string; name: string }[] = [
  {
    rating: 5,
    quote: "Booking took minutes and the camcorder arrived ready to shoot.",
    name: "Rafi A.",
  },
  {
    rating: 5,
    quote: "Clear pricing and a responsive owner. Easy for our site work.",
    name: "Nazir J.",
  },
  {
    rating: 4,
    quote: "Great for our event weekend. Would use the sound system again.",
    name: "Imran H.",
  },
  {
    rating: 5,
    quote: "Listing our filler earned income from something sitting idle.",
    name: "Sabbir K.",
  },
];

function Stars({ rating }: { rating: number }) {
  return (
    <div
      className="flex items-center gap-0.5"
      role="img"
      aria-label={`${rating} out of 5 stars`}
    >
      {Array.from({ length: 5 }, (_, i) => (
        <StarIcon
          key={i}
          className={`size-3.5 ${
            i < rating ? "fill-primary text-primary" : "text-muted-foreground/40"
          }`}
        />
      ))}
    </div>
  );
}

export function Testimonials() {
  return (
    <section>
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
        <h2 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          What customers say
        </h2>

        <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted-foreground">
          Sample reviews for layout purposes.
        </p>

        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {reviews.map((review) => (
            <Card
              key={review.name}
              className="border border-border bg-card p-6 shadow-sm ring-0"
            >
              <Stars rating={review.rating} />

              <CardDescription className="mt-3 leading-relaxed">
                {review.quote}
              </CardDescription>

              <div className="mt-5 flex items-center gap-2.5">
                <span
                  aria-hidden
                  className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary"
                >
                  {review.name.charAt(0)}
                </span>
                <span className="text-sm font-medium text-foreground">
                  {review.name}
                </span>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}
