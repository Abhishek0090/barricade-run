import type { Metadata, Viewport } from "next";

import PlayRunner from "@/games/runner/play";
import { GAME_VIEWPORT } from "@/lib/site";

export const metadata: Metadata = {
  title: "Barricade Run",
  description: "Endless runner down packed city streets. Jump barricades, slide under the police line and dodge the patrol and the bus.",
  alternates: { canonical: "/run/" },
  openGraph: { images: [{ url: "/previews/run.jpg", width: 718, height: 449 }] },
};

export const viewport: Viewport = GAME_VIEWPORT;

export default function RunPage() {
  return <PlayRunner />;
}
