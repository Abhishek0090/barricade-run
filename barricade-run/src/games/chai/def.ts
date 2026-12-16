import { chaiBest } from "@/lib/stored";

import type { GameDef } from "../shared/types";

import { ChaiGame } from "./engine";
import { drawChaiHud, makeChaiView, renderChai } from "./render";

export const chaiDef: GameDef<ChaiGame> = {
  id: "chai",
  title: "STATION",
  titleAccent: "CHAIWALA",
  eyebrow: "First-person cooking sim • Platform 1 • Chai Nagar Junction",
  tagline:
    "Step behind the counter of your stall on platform 1 of a busy junction. Grab ingredients from the side shelves, cook chai, vada pav, Maggi, poha and idli vada, and hand the food to passengers before they give up. Trains come and go all day. Every evening the rent comes out of your savings, then the shop opens: unlock samosa, filter coffee and bread omelette, and buy bigger pots, faster burners and more.",
  blurb: "First-person food stall on a railway platform. Cook, carry, serve, pay the rent.",
  color: "#f77f00",
  canvasLabel: "Game view: first-person view inside a chai stall on a railway platform",
  chaseText: "",
  crashTitle: "SHOP TROUBLE!",
  overTitle: "STALL CLOSED",
  crashText: {
    rent: "Not enough savings to pay the shop rent. Serve faster, waste less, and don't overspend in the shop.",
  },
  notes: [
    "Shelf → stove → pick up the food → hand it to the customer (or park it on the counter). Food left on the stove too long burns.",
    "Customers wait 25-35 s (shown over their head), then leave without paying. Rent is due every evening. ♥ 1 second chance.",
  ],
  keys: [
    [["W", "A", "S", "D"], "walk"],
    [["Mouse"], "look (click the game first)"],
    [["E", "Click", "Space"], "use: take / cook / pick up / give / put down"],
    [["Q", "G"], "drop what you hold on the counter"],
    [["1-8", "Enter"], "evening shop: buy, then open"],
    [["Esc"], "pause"],
  ],
  gestures: [
    ["Left side", "drag to walk"],
    ["Right side", "drag to look"],
    ["USE / DROP", "pick up, cook, give, put down"],
  ],
  best: chaiBest,
  control: "stick",
  look3d: true,
  pointerLock: true,
  hud: "minimal",
  buttons: [
    { action: "kick", label: "DROP", keys: [] },
    { action: "punch", label: "USE", keys: [] },
  ],
  resultLabels: ["Customers served", "Day reached"],
  resultUnit: "",
  create: (events, ghost) => new ChaiGame(events, ghost),
  makeView: makeChaiView,
  render: renderChai,
  onKey: (g, code) => {
    if (code === "KeyE" || code === "KeyF") {
      g.use();
      return true;
    }
    if (code === "KeyQ" || code === "KeyG") {
      g.drop();
      return true;
    }
    return false;
  },
  scene3d: (canvas) => import("./scene3d").then((m) => m.createChaiScene(canvas)),
  overlay3d: (ctx, v, g, clock, project) => drawChaiHud(ctx, v, g, clock, project),
};
