import type { Metadata, Viewport } from "next";

import PlayZone from "@/games/zone/play";
import { GAME_VIEWPORT } from "@/lib/site";

export const metadata: Metadata = {
  title: "Drop Zone",
  description: "First-person island shootout for 16 players: loot, fight and outlast the shrinking zone.",
  alternates: { canonical: "/zone/" },
  openGraph: { images: [{ url: "/previews/zone.jpg", width: 718, height: 449 }] },
};

export const viewport: Viewport = GAME_VIEWPORT;

export default function ZonePage() {
  return <PlayZone />;
}
