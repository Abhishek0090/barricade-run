import type { Metadata } from "next";

import PlayZone from "@/games/zone/play";

export const metadata: Metadata = {
  title: "Drop Zone",
  description: "First-person island shootout for 16 players: loot, fight and outlast the shrinking zone.",
};

export default function ZonePage() {
  return <PlayZone />;
}
