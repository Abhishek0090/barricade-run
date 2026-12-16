"use client";

import { GameShell } from "@/components/game-shell";

import { cityDef } from "./def";

export default function PlayCity() {
  return <GameShell def={cityDef} />;
}
