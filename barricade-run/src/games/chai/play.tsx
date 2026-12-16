"use client";

import { GameShell } from "@/components/game-shell";

import { chaiDef } from "./def";

export default function PlayChai() {
  return <GameShell def={chaiDef} />;
}
