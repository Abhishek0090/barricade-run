import type { Metadata } from "next";

import PlayChai from "@/games/chai/play";

export const metadata: Metadata = {
  title: "Station Chaiwala",
  description: "Run a chai and snack stall on a railway platform: cook, serve every passenger in time, and pay the shop rent.",
};

export default function ChaiPage() {
  return <PlayChai />;
}
