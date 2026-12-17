import type { Metadata, Viewport } from "next";

import { ServiceWorker } from "@/components/pwa";
import { ARCADE_NAME, AUTHOR } from "@/games/shared/constants";
import { SITE_URL } from "@/lib/site";

import "./globals.css";

const description =
  "A gaming zone of seven 3D browser games: Barricade Run, Barricade Drive, City Rush, Drop Zone, Station Chaiwala, Rail Dash and Rail Yatra. Runners, racers, a driving sim, a shooter, a cooking sim and an Indian train simulator. Plays on laptop and mobile, works offline.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: ARCADE_NAME, template: `%s • ${ARCADE_NAME}` },
  description,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: ARCADE_NAME,
    title: ARCADE_NAME,
    description,
    images: [{ url: "/previews/city.jpg", width: 718, height: 449, alt: "City Rush, one of the games" }],
  },
  twitter: { card: "summary_large_image", title: ARCADE_NAME, description, images: ["/previews/city.jpg"] },
  applicationName: ARCADE_NAME,
  authors: [{ name: AUTHOR }],
  creator: AUTHOR,
  appleWebApp: {
    capable: true,
    title: ARCADE_NAME,
    statusBarStyle: "black-translucent",
  },
  formatDetection: { telephone: false },
};

/** Pages can be zoomed; the game pages turn zoom off with GAME_VIEWPORT. */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#140c29",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
