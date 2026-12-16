import type { Metadata } from "next";

import PlayCity from "@/games/city/play";

export const metadata: Metadata = {
  title: "City Rush",
  description: "Cockpit-view city driving: weave through traffic and reach every checkpoint before the clock runs out.",
};

export default function CityPage() {
  return <PlayCity />;
}
