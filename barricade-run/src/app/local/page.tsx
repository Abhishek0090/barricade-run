import type { Metadata, Viewport } from "next";

import PlayLocal from "@/games/local/play";
import { GAME_VIEWPORT } from "@/lib/site";

export const metadata: Metadata = {
  title: "Rail Yatra",
  description: "Indian train simulator: drive a WAP-7 electric or WDM-3A diesel with LHB or ICF coaches, or the Mumbai local, on famous routes: Kalyan to CSMT, Mumbai to Pune over the Bhor Ghat, Delhi to Agra, the Konkan Railway, the Dudhsagar ghat and the Kasara Ghat, driving real trains like the Godan, Tulsi and Saket Expresses and Vande Bharat.",
  alternates: { canonical: "/local/" },
  openGraph: { images: [{ url: "/previews/local.jpg", width: 718, height: 449 }] },
};

export const viewport: Viewport = GAME_VIEWPORT;

export default function LocalPage() {
  return <PlayLocal />;
}
