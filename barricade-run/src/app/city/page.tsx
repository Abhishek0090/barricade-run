import type { Metadata, Viewport } from "next";

import PlayCity from "@/games/city/play";
import { GAME_VIEWPORT } from "@/lib/site";

export const metadata: Metadata = {
  title: "City Rush",
  description: "Cockpit-view city driving: weave through traffic and reach every checkpoint before the clock runs out.",
  alternates: { canonical: "/city/" },
  openGraph: { images: [{ url: "/previews/city.jpg", width: 718, height: 449 }] },
};

export const viewport: Viewport = GAME_VIEWPORT;

export default function CityPage() {
  return <PlayCity />;
}
