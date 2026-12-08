// import { Banner } from "@/components/banner";

import { Banner } from "../components/banner";
import FeaturedEquipment from "@/components/FeaturedEquipment";
import { HowItWorks } from "../components/how-it-works";
import { RecentlyAdded } from "../components/recently-added";
import { Testimonials } from "../components/testimonials";
import { WhyChoose } from "../components/why-choose";

export default function Page() {
  return (
    <div className="bg-[#f6f7f9] dark:bg-background">
      <Banner />
      <FeaturedEquipment />
      <WhyChoose />
      <RecentlyAdded />
      <HowItWorks />
      <Testimonials />
    </div>
  );
}
