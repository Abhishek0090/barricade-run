import { cityBest, storedNumber } from "@/lib/stored";

import type { GameDef } from "../shared/types";

import { CARS } from "./constants";
import { CityGame } from "./engine";
import { ParkGame } from "./park";
import { drawCityHud, makeCityView, renderCity } from "./render";

export const cityDef: GameDef<CityGame | ParkGame> = {
  id: "city",
  title: "CITY",
  titleAccent: "RUSH",
  eyebrow: "Driving sim • Cockpit view • City traffic",
  tagline:
    "Pick a car and a mission. City Rush: keep left through busy traffic and reach every checkpoint before the clock runs out. Parking: stop inside the green bay, lined up, without touching anything, from straight-in bays to parallel parking.",
  blurb: "Cockpit-view city driving. Beat the clock through busy traffic.",
  color: "#3a9bdc",
  canvasLabel: "Game view: driver's seat of a car in city traffic",
  chaseText: "",
  crashTitle: "CRASHED!",
  overTitle: "DRIVE OVER",
  crashText: {
    crash: "You hit another vehicle. Brake earlier and watch for indicators.",
    time: "Time ran out before the checkpoint. Near misses add a second each.",
    hit: "You touched something. Go slowly and use the top camera (C) to judge the gaps.",
    parktime: "Time ran out before you parked.",
  },
  notes: ["♥ 1 free lifeline: in Parking it retries the level.", "Rush: metres + 50 per near miss + 250 per checkpoint. Parking: 500 per car parked + 10 per second left."],
  setup: [
    {
      key: "mode",
      label: "Mission",
      choices: [
        { id: "rush", label: "City Rush", note: "Beat the clock through traffic to each checkpoint." },
        { id: "park", label: "Parking", note: "Park in the green bay. Each level is tighter." },
      ],
      pref: storedNumber("barricade-run:city-mode"),
    },
    {
      key: "car",
      label: "Car",
      choices: CARS.map((c) => ({ id: c.id, label: c.name, note: `Top speed ${Math.round(c.top * 3.6)} km/h • ${c.len.toFixed(1)} m long` })),
      pref: storedNumber("barricade-run:city-car"),
    },
  ],
  keys: [
    [["←", "→", "A", "D"], "steer"],
    [["↑", "W"], "gas"],
    [["↓", "S"], "brake"],
    [["C"], "change camera"],
    [["H"], "horn (slow cars move over)"],
    [["R"], "parking: drive / reverse gear (S also backs up)"],
  ],
  gestures: [
    ["◀ ▶", "steer"],
    ["GAS / BRAKE", "pedals on the right"],
    ["CAM / HORN / R-D", "camera, horn and gear"],
  ],
  best: cityBest,
  control: "stick",
  hud: "minimal",
  pad: "drive",
  buttons: [
    { action: "kick", label: "R/D", keys: ["KeyR"] },
    { action: "left", label: "◀", keys: [] },
    { action: "right", label: "▶", keys: [] },
    { action: "special", label: "CAM", keys: ["KeyC"] },
    { action: "grab", label: "HORN", keys: ["KeyH"] },
    { action: "down", label: "BRAKE", keys: [] },
    { action: "up", label: "GAS", keys: [] },
  ],
  resultLabels: ["Distance", "Near misses"],
  resultUnit: " m",
  resultText: (g) => (g.mode === "park" ? { labels: ["Cars parked", "Level reached"], unit: "" } : { labels: ["Distance", "Near misses"], unit: " m" }),
  // The title-screen demo is always a Rush drive.
  create: (events, ghost, setup = {}) => (setup.mode === "park" && !ghost ? new ParkGame(events, setup) : new CityGame(events, ghost, setup)),
  makeView: makeCityView,
  render: renderCity,
  scene3d: (canvas) => import("./scene3d").then((m) => m.createCityScene(canvas)),
  overlay3d: (ctx, v, g, clock) => drawCityHud(ctx, v, g, clock),
};
