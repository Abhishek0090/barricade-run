import { cityBest } from "@/lib/stored";

import type { GameDef } from "../shared/types";

import { CityGame } from "./engine";
import { Garage } from "./garage";
import { ParkGame } from "./park";
import { addCoins, nightPref, selectedCar, selectedMission } from "./progress";
import { drawCityHud, makeCityView, renderCity } from "./render";

export const cityDef: GameDef<CityGame | ParkGame> = {
  id: "city",
  title: "CITY",
  titleAccent: "RUSH",
  eyebrow: "Driving sim • Cockpit view • City and highway",
  tagline:
    "Pick a mission and a car. Drive from the cockpit with mirrors, indicators, hazard lights and headlights, by day or by night. Every run earns coins to buy faster cars in the garage.",
  blurb: "Cockpit-view driving: city, highway, speed and parking missions.",
  color: "#3a9bdc",
  canvasLabel: "Game view: driver's seat of a car in traffic",
  chaseText: "",
  crashTitle: "CRASHED!",
  overTitle: "DRIVE OVER",
  crashText: {
    crash: "You hit another vehicle. Brake earlier and watch for indicators.",
    time: "Time ran out before the checkpoint. Near misses add a second each.",
    slow: "You stayed under the minimum speed too long. Weave through and keep your foot down.",
    ped: "You hit someone on the zebra crossing. Stop at red lights and wait for people to cross.",
    hit: "You touched something. Go slowly and use the top camera (C) to judge the gaps.",
    parktime: "Time ran out before you parked.",
  },
  notes: [
    "♥ 1 free lifeline: in Parking it retries the level.",
    "Change lanes with the indicator on for +30. Every run pays coins for the garage.",
    "Stop at red lights (the clock pauses while you wait) and give way to people on the zebra.",
  ],
  keys: [
    [["←", "→", "A", "D"], "steer"],
    [["↑", "W"], "gas"],
    [["↓", "S"], "brake"],
    [["Q", "E"], "left / right indicator"],
    [["X"], "hazard lights"],
    [["L"], "headlights"],
    [["M"], "mirrors on / off"],
    [["C"], "change camera (5 angles)"],
    [["H"], "horn (slow cars move over)"],
    [["R"], "reverse gear when stopped (or hold S); in reverse S backs up, W brakes"],
  ],
  gestures: [
    ["◀ ▶", "steer"],
    ["GAS / BRAKE", "pedals on the right"],
    ["CAM / HORN / R-D", "camera, horn and gear"],
    ["◁ ⚠ ▷ ◉ ▭", "indicators, hazard, lights, mirrors"],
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
  dash: [
    { id: "indL", label: "◁", title: "Left indicator", keys: ["KeyQ"], blink: true },
    { id: "hazard", label: "⚠", title: "Hazard lights", keys: ["KeyX"], blink: true },
    { id: "indR", label: "▷", title: "Right indicator", keys: ["KeyE"], blink: true },
    { id: "lights", label: "◉", title: "Headlights", keys: ["KeyL"] },
    { id: "mirrors", label: "▭", title: "Mirrors", keys: ["KeyM"] },
  ],
  titleUi: Garage,
  resultLabels: ["Distance", "Near misses"],
  resultUnit: " m",
  resultText: (g) => (g.mode === "park" ? { labels: ["Cars parked", "Level reached"], unit: "" } : { labels: ["Distance", "Near misses"], unit: " m" }),
  onFinish: (g) => {
    const earned = g.coinsEarned;
    const total = addCoins(earned);
    return `+${earned} coins • ${total.toLocaleString()} in the garage`;
  },
  // Mission, car and time of day come from the garage on the title screen. The title-screen demo is a Rush drive.
  create: (events, ghost) => {
    const setup = { mode: selectedMission(), car: selectedCar().id, night: String(nightPref.get()) };
    return setup.mode === "park" && !ghost ? new ParkGame(events, setup) : new CityGame(events, ghost, ghost ? {} : setup);
  },
  makeView: makeCityView,
  render: renderCity,
  scene3d: (canvas) => import("./scene3d").then((m) => m.createCityScene(canvas)),
  overlay3d: (ctx, v, g, clock) => drawCityHud(ctx, v, g, clock),
};
