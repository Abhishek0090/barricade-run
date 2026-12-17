import { notFound } from "next/navigation";

/*
 * Slam Night is switched off for now: the page shows "not found". To bring it back, restore this file to:
 *
 * import type { Metadata } from "next";
 *
 * import PlayDangal from "@/games/dangal/play";
 *
 * export const metadata: Metadata = {
 *   title: "Slam Night",
 *   description: "WWE-style championship wrestling. Pick Thunder Singh, Rani Blaze or Kid Cyclone and fight up the ladder to King Kursi for the belt. All wrestlers are fictional.",
 * };
 *
 * export default function DangalPage() {
 *   return <PlayDangal />;
 * }
 *
 * and uncomment it in src/games/registry.ts, scripts/build-playables.mjs and public/sw.js.
 */
export default function DangalPage() {
  notFound();
}
