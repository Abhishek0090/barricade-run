import { localBest } from "@/lib/stored";

import type { GameDef } from "../shared/types";

import { LocalGame } from "./engine";
import { drawLocalHud } from "./hud";
import { renderLocal } from "./render2d";
import { Yard } from "./yard";

export const localDef: GameDef<LocalGame> = {
  id: "local",
  title: "RAIL",
  titleAccent: "YATRA",
  eyebrow: "Indian train simulator • Engines • Coaches • Famous routes",
  tagline:
    "Drive Indian trains on famous routes: the Mumbai local from Kalyan to CSMT, a superfast up the Bhor Ghat to Pune with bankers pushing, Delhi to Agra flat out, the Konkan Railway to Goa through tunnels and over river bridges, up the Braganza Ghat past the Dudhsagar falls, and over the Kasara Ghat to Nashik. Drive real trains: the Godan, Tulsi and Saket Expresses, the Deccan Queen, Gatimaan, Mandovi, Konkan Kanya and Vande Bharat. Pick a WAP-7 electric or a WDM-3A diesel, couple your own LHB or ICF coaches, then obey the signals, respect the grades and stop on the marker. Announcements in Marathi, Hindi and English.",
  blurb: "Indian train sim: real trains like Godan, Tulsi and Vande Bharat on six famous routes.",
  color: "#2ec4b6",
  canvasLabel: "Game view: driving an Indian train from the cab, in 3D",
  chaseText: "",
  crashTitle: "INCIDENT",
  overTitle: "OFF DUTY",
  crashText: {
    spad: "You passed a red signal. The train is stopped and there will be an inquiry.",
    buffer: "You hit the buffer stops at the terminus. Brake earlier on the approach.",
  },
  notes: [
    "Heavy trains are slow to start and slow to stop: brake early. On the ghat, gravity pulls you back up the climb and pushes you down it.",
    "Perfect stop within 2 m of the marker +300, on time +200. Red signal or buffer stops = incident.",
    "♥ A lifeline clears an incident and puts you back on the line.",
  ],
  keys: [
    [["↑", "W"], "power notch up / release brake"],
    [["↓", "S"], "brake notch (press more for emergency)"],
    [["←", "→", "C"], "camera: cab, chase, side, drone, front, trackside"],
    [["+", "-", "Wheel"], "zoom in / out"],
    [["Enter", "Space"], "depart after the guard's signal"],
    [["H"], "horn"],
    [["Q", "E", "Mouse drag"], "look around 360°"],
    [["P", "Esc"], "pause"],
  ],
  gestures: [
    ["POWER ▲", "notch up"],
    ["BRAKE ▼", "brake"],
    ["Swipe ← →", "change view"],
    ["Drag right side", "look around"],
    ["Pinch", "zoom in / out"],
  ],
  best: localBest,
  hud: "minimal",
  look3d: true,
  zoomable: true,
  buttons: [
    { action: "up", label: "POWER ▲", keys: [] },
    { action: "kick", label: "HORN", keys: ["KeyH"] },
    { action: "down", label: "BRAKE ▼", keys: [] },
    { action: "grab", label: "VIEW", keys: ["KeyC", "KeyV"] },
    // Space / Enter: start the duty, depart after the bell, next duty. Keyboard only.
    { action: "punch", label: "GO", keys: ["Space", "Enter", "NumpadEnter"], touch: false },
  ],
  titleUi: Yard,
  resultLabels: ["Duties", "Passengers"],
  resultUnit: "",
  create: (events, ghost) => new LocalGame(events, ghost),
  makeView: (w, h) => ({ w, h, cx: w / 2, focal: 0, horizon: 0, camH: 0, back: 1, near: 0, camX: 0, curve: 0, backdrop: null }),
  render: renderLocal,
  scene3d: (canvas) => import("./scene3d").then((m) => m.createLocalScene(canvas)),
  overlay3d: drawLocalHud,
};
