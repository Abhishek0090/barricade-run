import type { Metadata, Viewport } from "next";

import PlayRail from "@/games/rail/play";
import { GAME_VIEWPORT } from "@/lib/site";

export const metadata: Metadata = {
  title: "Rail Dash",
  description: "Ride a track trolley down a busy line. Switch tracks around stopped trains, oncoming locos and barricades, and duck the police line.",
  alternates: { canonical: "/rail/" },
  openGraph: { images: [{ url: "/previews/rail.jpg", width: 718, height: 449 }] },
};

export const viewport: Viewport = GAME_VIEWPORT;

export default function RailPage() {
  return <PlayRail />;
}
