import type { Metadata, Viewport } from "next";

import PlayDrive from "@/games/drive/play";
import { GAME_VIEWPORT } from "@/lib/site";

export const metadata: Metadata = {
  title: "Barricade Drive",
  description: "Drive a kaali-peeli taxi through a jammed highway at night. Weave through stuck traffic and police jeeps, and burn nitro to smash the barricades.",
  alternates: { canonical: "/drive/" },
  openGraph: { images: [{ url: "/previews/drive.jpg", width: 718, height: 449 }] },
};

export const viewport: Viewport = GAME_VIEWPORT;

export default function DrivePage() {
  return <PlayDrive />;
}
