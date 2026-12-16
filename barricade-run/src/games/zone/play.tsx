"use client";

import { GameShell } from "@/components/game-shell";

import { zoneDef } from "./def";

export default function PlayZone() {
  return <GameShell def={zoneDef} />;
}
