import type { Viewport } from "next";

/**
 * Where the site is published, for share previews, the sitemap and robots.txt. Set NEXT_PUBLIC_SITE_URL at build
 * time (see .env.example); without it the links point at the local dev server.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");

/** Game pages: no pinch zoom (two-thumb play would zoom the page). The hub and other pages keep zoom. */
export const GAME_VIEWPORT: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#140c29",
};

/** Game routes for the sitemap, in hub order. Keep in step with src/games/registry.ts (`npm test` checks it). */
export const GAME_IDS = ["run", "drive", "city", "zone", "chai", "rail", "local"] as const;
