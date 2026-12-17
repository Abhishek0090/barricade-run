import { bestScore } from "@/lib/stored";

import { sirenGlow } from "../shared/scene";
import type { GameDef } from "../shared/types";

import { RunnerGame } from "./engine";
import { makeRunnerView, renderRunner } from "./render";

export const runnerDef: GameDef<RunnerGame> = {
  id: "run",
  title: "BARRICADE",
  titleAccent: "RUN",
  eyebrow: "Endless runner • City streets • Dusk",
  tagline:
    "The streets are packed and the crowd is cheering you on. Run as far as you can: jump the barricades, slide under the police line, dodge the patrol and the bus, and grab the coins on the way.",
  blurb: "Endless runner down packed city streets. Jump barricades, slide under the police line.",
  color: "#ffcc00",
  canvasLabel: "Game view: running down a crowded city road",
  chaseText: "POLICE ON YOUR TAIL!",
  crashTitle: "BUSTED!",
  overTitle: "CAUGHT!",
  crashText: {
    barricade: "You crashed into a police barricade.",
    banner: "Stopped at the police line. Slide under it next time.",
    police: "The riot police blocked your way.",
    bus: "You ran into the police bus.",
    caught: "The police caught you. Shake them off next run.",
  },
  notes: ["♥ Every run comes with 1 free lifeline. Grab hearts on the road for more.", "Collect coins on the road (+10 each)."],
  keys: [
    [["←", "→", "A", "D"], "change lane"],
    [["↑", "W", "Space"], "jump"],
    [["↓", "S"], "slide"],
    [["P", "Esc"], "pause"],
  ],
  gestures: [
    ["Swipe ← →", "change lane"],
    ["Swipe ↑", "jump over barricades"],
    ["Swipe ↓", "slide under the police line"],
  ],
  best: bestScore,
  create: (events, ghost) => new RunnerGame(events, ghost),
  makeView: makeRunnerView,
  render: renderRunner,
  // Real 3D street; the 2D renderer above is the fallback without WebGL.
  scene3d: (canvas) => import("./scene3d").then((m) => m.createRunnerScene(canvas)),
  overlay3d: (ctx, v, g, clock) => sirenGlow(ctx, v, clock, g.chaseT),
};
