import type { Metadata, Viewport } from "next";

import PlayChai from "@/games/chai/play";
import { GAME_VIEWPORT } from "@/lib/site";

export const metadata: Metadata = {
  title: "Station Chaiwala",
  description: "Run a chai and snack stall on a railway platform: cook, serve every passenger in time, and pay the shop rent.",
  alternates: { canonical: "/chai/" },
  openGraph: { images: [{ url: "/previews/chai.jpg", width: 718, height: 449 }] },
};

export const viewport: Viewport = GAME_VIEWPORT;

export default function ChaiPage() {
  return <PlayChai />;
}
