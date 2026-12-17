import type { MetadataRoute } from "next";

import { GAME_IDS, SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${SITE_URL}/`, priority: 1 }, ...GAME_IDS.map((id) => ({ url: `${SITE_URL}/${id}/`, priority: 0.8 }))];
}
