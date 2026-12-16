import { zoneBest } from "@/lib/stored";

import type { GameDef } from "../shared/types";

import { ZoneGame } from "./engine";
import { drawZoneHud, makeZoneView, renderZone } from "./render";

export const zoneDef: GameDef<ZoneGame> = {
  id: "zone",
  title: "DROP",
  titleAccent: "ZONE",
  eyebrow: "First-person shooter • 16 players • Last one standing",
  tagline:
    "Sixteen fighters land on a small island. Grab ammo, armor and medkits from the houses, use walls and crates as cover, and stay inside the safe circle: the storm closes in every round. Be the last one standing.",
  blurb: "First-person island shootout. Loot, fight and outlast the shrinking zone.",
  color: "#ff5a36",
  canvasLabel: "Game view: first-person view on an island with a rifle",
  chaseText: "",
  crashTitle: "ELIMINATED",
  overTitle: "MATCH OVER",
  crashText: {
    eliminated: "You were taken out. Use cover, heal up and fight from inside the zone.",
    winner: "Last one standing. You won the match!",
  },
  notes: ["♥ 1 free redeploy per match: you land again inside the zone.", "100 points a kill, a bonus for a top-5 finish and a big one for the win."],
  keys: [
    [["W", "A", "S", "D"], "move"],
    [["Mouse"], "aim (click the game first)"],
    [["Left click"], "fire (hold for auto)"],
    [["Right click"], "aim down sights"],
    [["R"], "reload"],
    [["H"], "use a medkit"],
    [["Space"], "jump"],
    [["Esc"], "pause"],
  ],
  gestures: [
    ["Left side", "drag to move"],
    ["Right side", "drag to look around"],
    ["Buttons", "fire, aim, reload, heal"],
  ],
  best: zoneBest,
  control: "stick",
  look3d: true,
  pointerLock: true,
  hud: "minimal",
  buttons: [
    { action: "kick", label: "RELOAD", keys: ["KeyR"] },
    { action: "special", label: "AIM", keys: [] },
    { action: "punch", label: "FIRE", keys: ["KeyF"] },
    { action: "grab", label: "HEAL", keys: ["KeyH", "KeyC"] },
  ],
  resultLabels: ["Kills", "Place"],
  resultUnit: "",
  create: (events, ghost) => new ZoneGame(events, ghost),
  makeView: makeZoneView,
  render: renderZone,
  scene3d: (canvas) => import("./scene3d").then((m) => m.createZoneScene(canvas)),
  overlay3d: (ctx, v, g, clock) => drawZoneHud(ctx, v, g, clock),
};
