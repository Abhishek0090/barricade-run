import { FREE_LIFELINES } from "../shared/constants";
import { pick, rand } from "../shared/random";
import type { Action, ArcadeEvents, ArcadeGame, GameMenu, MenuItem } from "../shared/types";

/**
 * Station Chaiwala rules, first person: you are the chaiwala, walking inside your stall on platform 1.
 * Take raw ingredients from the shelves, put them on the matching stove, pick up what is cooked, and hand it
 * to passengers (or park it on the counter) before their time runs out. Trains bring rushes. At the end of each
 * day the shop rent is paid from your savings; if you cannot pay it, the mission fails. After paying, the upgrade
 * shop opens: new dishes, bigger pots, faster burners and more.
 *
 * Axes are the 3D scene's: x along the stall, y up, z towards the platform (customers stand at +z).
 */

export type Food = "chai" | "vadapav" | "maggi" | "poha" | "idli" | "samosa" | "coffee" | "omelette";

/** Stoves left to right. The last three are locked until bought in the shop. */
export const FOOD_ORDER: Food[] = ["chai", "vadapav", "maggi", "poha", "idli", "samosa", "coffee", "omelette"];
export const STARTERS: Food[] = ["chai", "vadapav", "maggi", "poha", "idli"];

export const FOODS: Record<Food, { name: string; raw: string; price: number; cook: number; hold: number; batch: number }> = {
  chai: { name: "Cutting Chai", raw: "Tea & milk", price: 10, cook: 4, hold: 14, batch: 3 },
  vadapav: { name: "Vada Pav", raw: "Vada batter", price: 20, cook: 5, hold: 12, batch: 2 },
  maggi: { name: "Maggi", raw: "Maggi packet", price: 40, cook: 6, hold: 12, batch: 1 },
  poha: { name: "Poha", raw: "Poha flakes", price: 25, cook: 4.5, hold: 16, batch: 2 },
  idli: { name: "Idli Vada", raw: "Idli batter", price: 40, cook: 6, hold: 14, batch: 2 },
  samosa: { name: "Samosa", raw: "Samosa dough", price: 15, cook: 5, hold: 14, batch: 3 },
  coffee: { name: "Filter Coffee", raw: "Coffee powder", price: 20, cook: 4, hold: 14, batch: 2 },
  omelette: { name: "Bread Omelette", raw: "Eggs & bread", price: 35, cook: 5, hold: 12, batch: 1 },
};

/** What can be bought between days. Unlocks are one-off; the rest have levels. */
export const UPGRADES = {
  samosa: { title: "Samosa stove", desc: "Adds Samosa (₹15, 3 a batch) to the menu.", prices: [150] },
  coffee: { title: "Coffee filter", desc: "Adds Filter Coffee (₹20, 2 a batch).", prices: [200] },
  omelette: { title: "Omelette tawa", desc: "Adds Bread Omelette (₹35).", prices: [250] },
  pots: { title: "Bigger pots", desc: "+1 portion from every batch.", prices: [200, 450] },
  burners: { title: "Fast burners", desc: "Everything cooks 15% faster.", prices: [150, 350, 600] },
  warmers: { title: "Food warmers", desc: "Cooked food lasts 6 s longer before it burns.", prices: [120, 300] },
  bench: { title: "Waiting bench", desc: "Customers wait 5 s longer.", prices: [180, 400] },
  prices: { title: "New price board", desc: "+₹5 on every dish.", prices: [250, 550] },
} as const;
export type Upgrade = keyof typeof UPGRADES;

// ---- stall layout (shared with the 3D scene) ------------------------------------------------------

export const STOVE_X = [-3.5, -2.5, -1.5, -0.5, 0.5, 1.5, 2.5, 3.5];
export const BACK_Z = -1.6;
export const FRONT_Z = 1.25;
export const COUNTER_SPOTS_X = [-3.75, -2.25, -0.75, 0.75, 2.25, 3.75];
/** Rent on day 1, and how much it rises each day. */
const RENT_BASE = 300;
const RENT_STEP = 200;
export const SLOTS = 6;
export const SLOT_X = [-3.4, -2.05, -0.7, 0.7, 2.05, 3.4];
const SLOT_IDS = SLOT_X.map((_, i) => i);
export const COUNTER_Z = 2.45;
/** Raw ingredient crates on the side counters, and the dustbin. */
export const SHELVES: { food: Food; x: number; z: number }[] = [
  { food: "chai", x: -4.45, z: -1.1 },
  { food: "vadapav", x: -4.45, z: -0.45 },
  { food: "maggi", x: -4.45, z: 0.2 },
  { food: "poha", x: -4.45, z: 0.85 },
  { food: "idli", x: 4.45, z: -1.1 },
  { food: "samosa", x: 4.45, z: -0.45 },
  { food: "coffee", x: 4.45, z: 0.2 },
  { food: "omelette", x: 4.45, z: 0.85 },
];
/** The dustbin stands on the floor at the front right of the walkway. */
export const BIN = { x: 3.6, z: 0.55 };
/** Where you can walk: the floor between the stove counter, the front counter and the side shelves. */
export const WALK = { x0: -3.85, x1: 3.85, z0: -0.95, z1: 0.6 };
export const EYE = 1.7;
const REACH = 3.2;
const DAY_LENGTH = 150;
const CLEAN_COST = 5;

export interface Station {
  food: Food;
  state: "idle" | "cooking" | "ready" | "burnt";
  t: number;
  /** Portions left to pick up while ready. */
  portions: number;
}

export type Held = { kind: "raw" | "dish"; food: Food } | null;

export interface Customer {
  id: number;
  order: Food[];
  /** Which order items have been handed over. */
  got: boolean[];
  patience: number;
  maxPatience: number;
  slot: number;
  state: "walking" | "waiting" | "leaving";
  x: number;
  z: number;
  happy: boolean;
  nopeT: number;
  look: number;
  fromTrain: boolean;
}

/** A train running through on one of the far tracks (they do not stop at platform 1). */
export interface Passing {
  /** Track 2 and 3 run beside platform 1; track 4 is beyond platform 2. */
  track: 2 | 3 | 4;
  dir: 1 | -1;
  t: number;
  speed: number;
  coaches: number;
  livery: number;
  /** Stops at platform 2 for a while (a long halt) instead of running through. */
  halts: boolean;
}

/** Where a passing train's front is along x, and whether it is stopped. */
/** How long a halting train stands at platform 2, and the local train at platform 1. */
const HALT = 45;
export const STAND = 40;

export function passingX(p: Passing) {
  const L = 260;
  if (!p.halts) return p.dir * (-L + p.t * p.speed);
  // Slow in, stand 45 s, pull out.
  const tin = L / p.speed;
  if (p.t < tin) return p.dir * (-L + p.t * p.speed);
  if (p.t < tin + HALT) return 0;
  return p.dir * (p.t - tin - HALT) * p.speed;
}

export interface Popup {
  text: string;
  t: number;
  good: boolean;
}

/** Something you can look at and use. */
export type Target =
  | { kind: "stove"; i: number }
  | { kind: "spot"; i: number }
  | { kind: "customer"; i: number }
  | { kind: "shelf"; i: number }
  | { kind: "bin" };

const sameTarget = (a: Target | null, b: Target | null) => !!a && !!b && a.kind === b.kind && ("i" in a ? a.i : -1) === ("i" in b ? b.i : -1);

/** Centre and radius of a target, for aiming. */
export function targetPos(t: Target, g: ChaiGame): [number, number, number, number] {
  switch (t.kind) {
    case "stove":
      return [STOVE_X[t.i], 1.4, BACK_Z, 0.42];
    case "spot":
      return [COUNTER_SPOTS_X[t.i], 1.13, FRONT_Z, 0.32];
    case "customer": {
      const c = g.customers.find((p) => p.slot === t.i && p.state === "waiting");
      return [c ? c.x : SLOT_X[t.i], 1.55, COUNTER_Z, 0.5];
    }
    case "shelf":
      return [SHELVES[t.i].x, 1.25, SHELVES[t.i].z, 0.32];
    case "bin":
      return [BIN.x, 0.6, BIN.z, 0.4];
  }
}

export class ChaiGame implements ArcadeGame {
  status: "running" | "crashed" = "running";
  lifelines = FREE_LIFELINES;
  readonly chaseT = 0;
  time = 0;
  day = 1;
  dayT = 0;
  /** Savings in the cash box. Rent comes out of this. */
  money = 0;
  /** Everything earned before rent: the score. */
  earned = 0;
  served = 0;
  /** Customers who gave up today (no penalty but the lost sale). */
  missed = 0;
  /** Dishes on the menu: the starters, plus anything bought. */
  unlocked = new Set<Food>(STARTERS);
  levels: Record<Upgrade, number> = { samosa: 0, coffee: 0, omelette: 0, pots: 0, burners: 0, warmers: 0, bench: 0, prices: 0 };
  /** The upgrade shop, open between days. */
  menu: GameMenu | null = null;
  stations: Station[] = FOOD_ORDER.map((food) => ({ food, state: "idle", t: 0, portions: 0 }));
  /** Dishes parked on the front counter. */
  spots: (Food | null)[] = COUNTER_SPOTS_X.map(() => null);
  held: Held = null;
  customers: Customer[] = [];
  popups: Popup[] = [];
  // You.
  x = 0;
  z = -0.2;
  /** Facing: yaw 0 looks at the customers (+z); forward is (-sin yaw, cos yaw), so a larger yaw turns right. */
  yaw = 0;
  pitch = -0.1;
  moving = 0;
  /** What the crosshair is on, if it is in reach. */
  aim: Target | null = null;
  /** Short arm swing after using something. */
  useT = 0;
  train: "away" | "arriving" | "standing" | "leaving" = "away";
  passing: Passing[] = [];
  private nextPass = 8;
  trainT = 0;
  crashReason: "rent" | null = null;
  private moveX = 0;
  private moveY = 0;
  private nextId = 0;
  private spawnT = 3;
  private nextTrain = 30;
  private wave = false;
  private plan: Target | null = null;
  private planT = 0;

  constructor(
    private events: ArcadeEvents = {},
    readonly ghost = false,
  ) {
    if (!ghost) this.say(`Shop open! Rent today ₹${this.rent}. Ingredients are on the side shelves.`, true, 4);
  }

  // Upgraded numbers.
  cookTime(f: Food) {
    return FOODS[f].cook * (1 - 0.15 * this.levels.burners);
  }

  holdTime(f: Food) {
    return FOODS[f].hold + 6 * this.levels.warmers;
  }

  batch(f: Food) {
    return FOODS[f].batch + this.levels.pots;
  }

  price(f: Food) {
    return FOODS[f].price + 5 * this.levels.prices;
  }

  /** Shop rent due at the end of today. */
  get rent() {
    return RENT_BASE + (this.day - 1) * RENT_STEP;
  }

  get timeLeft() {
    return Math.max(0, DAY_LENGTH - this.dayT);
  }

  get score() {
    return this.earned;
  }

  /** Results screen: customers served, then the day reached. */
  get distance() {
    return this.served;
  }

  get coins() {
    return this.day;
  }

  /** 1 = away to the right, 0 = at the platform, -1 = gone to the left. */
  get trainPos() {
    if (this.train === "arriving") return 1 - Math.min(1, this.trainT / 4);
    if (this.train === "standing") return 0;
    if (this.train === "leaving") return -Math.min(1, (this.trainT / 4) ** 2);
    return 1;
  }

  /** Where you are looking, as a unit vector. */
  get lookDir(): [number, number, number] {
    const c = Math.cos(this.pitch);
    return [-Math.sin(this.yaw) * c, Math.sin(this.pitch), Math.cos(this.yaw) * c];
  }

  /** What USE would do now, for the on-screen prompt. Empty when nothing. */
  get prompt() {
    const t = this.aim;
    const h = this.held;
    if (!t) return h ? "Q: put it down" : "";
    if (t.kind === "shelf") {
      const f = SHELVES[t.i].food;
      if (!this.unlocked.has(f)) return `${FOODS[f].raw}: locked`;
      return h ? "Hands full" : `Take ${FOODS[f].raw}`;
    }
    if (t.kind === "bin") return h ? "Throw it away" : "Dustbin";
    if (t.kind === "stove") {
      const s = this.stations[t.i];
      const f = FOODS[s.food];
      if (!this.unlocked.has(s.food)) return `${f.name}: buy it in the evening shop`;
      if (s.state === "burnt") return h ? "Burnt pot (hands full)" : `Clean burnt ${f.name} (₹${CLEAN_COST})`;
      if (s.state === "cooking") return `${f.name} cooking...`;
      if (s.state === "ready") return h ? "Hands full" : `Pick up ${f.name} (${s.portions} left)`;
      if (h?.kind === "raw" && h.food === s.food) return `Cook ${f.name}`;
      return `${f.name} stove: needs ${f.raw}`;
    }
    if (t.kind === "spot") {
      const d = this.spots[t.i];
      if (d) return h ? "Spot taken" : `Pick up ${FOODS[d].name}`;
      return h?.kind === "dish" ? `Put ${FOODS[h.food].name} here` : "Empty counter spot";
    }
    const c = this.customers.find((p) => p.slot === t.i && p.state === "waiting");
    if (!c) return "";
    if (h?.kind === "dish") return c.order.some((f, k) => f === h.food && !c.got[k]) ? `Give ${FOODS[h.food].name}` : "They didn't order that";
    return `Wants ${c.order
      .filter((_, k) => !c.got[k])
      .map((f) => FOODS[f].name)
      .join(" + ")}`;
  }

  // ---- input ----------------------------------------------------------------

  steer(x: number, y: number) {
    this.moveX = x;
    this.moveY = y;
  }

  look(yaw: number, pitch: number) {
    if (this.ghost || this.menu) return;
    // The shell sends a positive yaw for "turn left"; here a larger yaw turns right.
    this.yaw -= yaw;
    this.pitch = Math.max(-1.2, Math.min(1.0, this.pitch + pitch));
  }

  input(action: Action) {
    if (this.status !== "running" || this.ghost) return;
    if (action === "punch" || action === "up") this.use();
    else if (action === "kick") this.drop();
  }

  revive() {
    if (this.lifelines <= 0) return false;
    this.lifelines--;
    // The landlord gives you 45 more seconds to find the money.
    this.dayT = DAY_LENGTH - 45;
    this.crashReason = null;
    this.status = "running";
    this.say("Second chance!", true);
    return true;
  }

  /** USE: whatever makes sense for what you are looking at. */
  use() {
    const t = this.aim;
    if (!t || this.menu) return;
    this.useT = 0.35;
    const h = this.held;
    if (t.kind === "shelf") {
      if (!this.unlocked.has(SHELVES[t.i].food)) return this.nope("Locked: buy it in the evening shop");
      if (h) return this.nope("Hands full: put it down first (Q)");
      this.held = { kind: "raw", food: SHELVES[t.i].food };
      this.sound("lane");
    } else if (t.kind === "bin") {
      if (!h) return;
      this.held = null;
      this.sound("stumble");
      if (h.kind === "dish") this.say(`Threw away ${FOODS[h.food].name}`, false, 1.2);
    } else if (t.kind === "stove") {
      const s = this.stations[t.i];
      if (!this.unlocked.has(s.food)) return this.nope("Locked: buy it in the evening shop");
      if (s.state === "burnt") {
        if (h) return this.nope("Hands full");
        s.state = "idle";
        s.t = 0;
        this.money = Math.max(0, this.money - CLEAN_COST);
        this.say(`Cleaned the pot. -₹${CLEAN_COST}`, false, 1.2);
        this.sound("clank");
      } else if (s.state === "ready") {
        if (h) return this.nope("Hands full");
        this.held = { kind: "dish", food: s.food };
        s.portions--;
        if (s.portions <= 0) {
          s.state = "idle";
          s.t = 0;
        }
        this.sound("clank");
      } else if (s.state === "idle") {
        if (h?.kind === "raw" && h.food === s.food) {
          this.held = null;
          s.state = "cooking";
          s.t = 0;
          this.sound("brake");
        } else this.nope(`This stove needs ${FOODS[s.food].raw}`);
      }
    } else if (t.kind === "spot") {
      const d = this.spots[t.i];
      if (d && !h) {
        this.held = { kind: "dish", food: d };
        this.spots[t.i] = null;
        this.sound("lane");
      } else if (!d && h?.kind === "dish") {
        this.spots[t.i] = h.food;
        this.held = null;
        this.sound("clank");
      } else if (!d && h) this.nope("Only cooked food goes on the counter");
    } else this.give(t.i);
  }

  /** DROP: cooked food goes on the nearest free counter spot; raw ingredients go back on the shelf. */
  drop() {
    const h = this.held;
    if (!h || this.menu) return;
    if (h.kind === "raw") {
      this.held = null;
      this.sound("lane");
      return;
    }
    const gaps = this.spots.map((d, i) => (d ? Infinity : Math.abs(COUNTER_SPOTS_X[i] - this.x)));
    const best = gaps.indexOf(Math.min(...gaps));
    if (gaps[best] === Infinity) return this.nope("Counter is full");
    this.spots[best] = h.food;
    this.held = null;
    this.sound("clank");
  }

  private give(slot: number) {
    const c = this.customers.find((p) => p.slot === slot && p.state === "waiting");
    const h = this.held;
    if (!c) return;
    if (h?.kind !== "dish") return this.nope(h ? "That's still raw!" : "Bring them their food");
    const k = c.order.findIndex((f, i) => f === h.food && !c.got[i]);
    if (k < 0) {
      c.nopeT = 0.4;
      return this.nope("They didn't order that");
    }
    c.got[k] = true;
    this.held = null;
    if (c.got.every(Boolean)) {
      const bill = c.order.reduce((sum, f) => sum + this.price(f), 0);
      const tip = Math.round(bill * 0.4 * (c.patience / c.maxPatience));
      this.money += bill + tip;
      this.earned += bill + tip;
      this.served++;
      c.state = "leaving";
      c.happy = true;
      c.slot = -1;
      this.sound("coin");
      this.say(`+₹${bill}${tip ? `  tip ₹${tip}` : ""}`, true, 1.3);
    } else this.sound("lane");
  }

  private nope(text: string) {
    this.sound("hit");
    this.say(text, false, 1.1);
  }

  private say(text: string, good: boolean, t = 1.6) {
    if (this.ghost) return;
    this.popups.push({ text, t, good });
    if (this.popups.length > 3) this.popups.shift();
  }

  private sound(s: Parameters<NonNullable<ArcadeEvents["onSound"]>>[0]) {
    if (!this.ghost) this.events.onSound?.(s);
  }

  // ---- simulation -------------------------------------------------------------

  update(dt: number) {
    // Frozen while the evening shop is open.
    if (this.status !== "running" || this.menu) return;
    this.time += dt;
    this.dayT += dt;
    this.useT = Math.max(0, this.useT - dt);
    for (const p of this.popups) p.t -= dt;
    this.popups = this.popups.filter((p) => p.t > 0);

    if (this.ghost) this.autopilot(dt);
    this.walk(dt);
    this.aim = this.findAim();

    for (const s of this.stations) {
      s.t += dt;
      const f = FOODS[s.food];
      if (s.state === "cooking" && s.t >= this.cookTime(s.food)) {
        s.state = "ready";
        s.t = 0;
        s.portions = this.batch(s.food);
        this.sound("bell");
      } else if (s.state === "ready" && s.t >= this.holdTime(s.food)) {
        s.state = "burnt";
        s.t = 0;
        s.portions = 0;
        this.sound("crash");
        this.say(`${f.name} burnt!`, false);
      }
    }
    this.updateTrain(dt);
    this.updateCustomers(dt);
    if (this.dayT >= DAY_LENGTH) this.endDay();
  }

  private walk(dt: number) {
    const fwd = -this.moveY;
    const side = this.moveX;
    const len = Math.hypot(fwd, side);
    const k = len > 1 ? 1 / len : 1;
    const speed = 3.3;
    // Forward is (-sin yaw, cos yaw); right of that is (-cos yaw, -sin yaw).
    const s = Math.sin(this.yaw);
    const c = Math.cos(this.yaw);
    this.x += (-s * fwd - c * side) * k * speed * dt;
    this.z += (c * fwd - s * side) * k * speed * dt;
    this.x = Math.max(WALK.x0, Math.min(WALK.x1, this.x));
    this.z = Math.max(WALK.z0, Math.min(WALK.z1, this.z));
    this.moving = len > 0.1 ? speed : 0;
  }

  /** The nearest usable thing under the crosshair, within arm's reach. */
  private findAim(): Target | null {
    const [dx, dy, dz] = this.lookDir;
    const all: Target[] = [
      ...this.stations.map((_, i) => ({ kind: "stove", i }) as Target),
      ...this.spots.map((_, i) => ({ kind: "spot", i }) as Target),
      ...SHELVES.map((_, i) => ({ kind: "shelf", i }) as Target),
      { kind: "bin" },
      ...SLOT_IDS.filter((s) => this.customers.some((c) => c.slot === s && c.state === "waiting")).map((i) => ({ kind: "customer", i }) as Target),
    ];
    let best: Target | null = null;
    let bestT = Infinity;
    let wanted: Target | null = null;
    const h = this.held;
    for (const t of all) {
      const [x, y, z, r] = targetPos(t, this);
      const px = x - this.x;
      const py = y - EYE;
      const pz = z - this.z;
      const along = px * dx + py * dy + pz * dz;
      if (along <= 0) continue;
      const d2 = px * px + py * py + pz * pz - along * along;
      // A little generous: aiming roughly at something is enough.
      if (d2 > (r * 1.25) ** 2) continue;
      const reach = t.kind === "customer" ? REACH + 1.5 : REACH;
      if (along >= reach) continue;
      // Carrying something a customer ordered: they win over the counter in front of them.
      if (t.kind === "customer" && h?.kind === "dish") {
        const c = this.customers.find((p) => p.slot === t.i && p.state === "waiting");
        if (c?.order.some((f, k) => f === h.food && !c.got[k])) wanted = t;
      }
      if (along < bestT) {
        bestT = along;
        best = t;
      }
    }
    return wanted ?? best;
  }

  private updateTrain(dt: number) {
    this.trainT += dt;
    // Other trains come and go on the far tracks all day.
    this.nextPass -= dt;
    if (this.nextPass <= 0) {
      this.nextPass = rand(14, 30);
      const track = pick<2 | 3 | 4>([2, 3, 4]);
      this.passing.push({ track, dir: Math.random() < 0.5 ? 1 : -1, t: 0, speed: rand(20, 32), coaches: 5 + Math.floor(Math.random() * 4), livery: Math.floor(Math.random() * 4), halts: track === 4 && Math.random() < 0.75 });
      this.sound("horn");
    }
    for (const p of this.passing) p.t += dt;
    this.passing = this.passing.filter((p) => Math.abs(passingX(p)) < 270 || p.t < 5 || (p.halts && passingX(p) === 0));
    if (this.train === "away") {
      this.nextTrain -= dt;
      if (this.nextTrain <= 4 && this.nextTrain + dt > 4 && !this.ghost) {
        this.events.onSpeak?.([
          { text: "यात्रीगण कृपया ध्यान दें। चाय नगर एक्सप्रेस प्लेटफॉर्म नंबर एक पर आ रही है।", lang: "hi-IN" },
          { text: "Passengers, please note. The Chai Nagar Express is arriving on platform one.", lang: "en-IN" },
        ]);
      }
      if (this.nextTrain <= 0) {
        this.train = "arriving";
        this.trainT = 0;
        this.sound("horn");
      }
    } else if (this.train === "arriving" && this.trainT >= 4) {
      this.train = "standing";
      this.trainT = 0;
      this.wave = false;
      const n = Math.min(7, 3 + Math.floor(this.day / 2));
      for (let i = 0; i < n; i++) this.addCustomer(true, i * 0.8);
    } else if (this.train === "standing" && !this.wave && this.trainT >= STAND / 2) {
      // More passengers step off for a quick bite halfway through the halt.
      this.wave = true;
      const n = Math.min(5, 2 + Math.floor(this.day / 2));
      for (let i = 0; i < n; i++) this.addCustomer(true, i * 0.8);
    } else if (this.train === "standing" && this.trainT >= STAND) {
      this.train = "leaving";
      this.trainT = 0;
      this.sound("whistle");
    } else if (this.train === "leaving" && this.trainT >= 4) {
      this.train = "away";
      this.trainT = 0;
      this.nextTrain = Math.max(22, 36 - this.day * 3);
    }
  }

  private addCustomer(fromTrain: boolean, delay = 0) {
    const n = Math.random() < 0.12 + this.day * 0.05 ? 2 : 1;
    const order: Food[] = [];
    // Chai is the bestseller; every unlocked dish can be ordered.
    const menu = [...this.unlocked, "chai", "chai", "vadapav"].filter((f) => this.unlocked.has(f as Food)) as Food[];
    for (let i = 0; i < n; i++) order.push(pick<Food>(menu));
    // Each customer waits a set time: 25, 30 or 35 seconds (less from day 4), plus 10 for a second dish.
    const windows = this.day >= 4 ? [20, 25, 30] : [25, 30, 35];
    const base = pick(windows) + (order.length - 1) * 10 + 5 * this.levels.bench;
    this.customers.push({
      id: this.nextId++,
      order,
      got: order.map(() => false),
      patience: base,
      maxPatience: base,
      slot: -1,
      state: "walking",
      x: fromTrain ? rand(-8, 8) : pick([-16, 16]),
      z: fromTrain ? 7 + delay : COUNTER_Z + 1.5,
      happy: false,
      nopeT: 0,
      look: Math.floor(Math.random() * 1000),
      fromTrain,
    });
  }

  private updateCustomers(dt: number) {
    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this.spawnT = Math.max(4, 8 - this.day * 0.7) * rand(0.7, 1.3);
      if (this.customers.filter((c) => c.state !== "leaving").length < SLOTS + 2) this.addCustomer(false);
    }
    for (const c of this.customers) {
      if (c.state !== "walking" || c.slot >= 0) continue;
      const free = SLOT_IDS.filter((s) => !this.customers.some((o) => o.slot === s));
      if (!free.length) break;
      c.slot = free.sort((a, b) => Math.abs(SLOT_X[a] - c.x) - Math.abs(SLOT_X[b] - c.x))[0];
    }
    for (const c of this.customers) {
      c.nopeT = Math.max(0, c.nopeT - dt);
      if (c.state === "walking") {
        const tx = c.slot >= 0 ? SLOT_X[c.slot] : c.x;
        const tz = c.slot >= 0 ? COUNTER_Z : COUNTER_Z + 2.4;
        const dx = tx - c.x;
        const dz = tz - c.z;
        const d = Math.hypot(dx, dz);
        const step = 3.2 * dt;
        if (d <= step) {
          c.x = tx;
          c.z = tz;
          if (c.slot >= 0) {
            c.state = "waiting";
            this.sound("lane");
          }
        } else {
          c.x += (dx / d) * step;
          c.z += (dz / d) * step;
        }
        if (c.slot < 0) c.patience -= dt * 0.4;
      } else if (c.state === "waiting") {
        c.patience -= dt;
        if (c.fromTrain && this.train === "leaving") c.patience = Math.min(c.patience, 2);
      } else {
        c.x += Math.sign(c.x || 1) * 3.4 * dt;
        c.z += 0.6 * dt;
      }
      if (c.state !== "leaving" && c.patience <= 0) {
        // They give up: no penalty but the lost sale.
        c.state = "leaving";
        c.slot = -1;
        c.happy = false;
        if (!this.ghost) {
          this.missed++;
          this.sound("stumble");
          this.say("Customer gave up and left", false);
        }
      }
    }
    this.customers = this.customers.filter((c) => !(c.state === "leaving" && Math.abs(c.x) > 18));
  }

  private endDay() {
    if (this.ghost) {
      this.dayT = 0;
      return;
    }
    const rent = this.rent;
    if (this.money >= rent) {
      this.money -= rent;
      this.sound("level");
      this.openShop(rent);
    } else this.end("rent");
  }

  /** The evening upgrade shop. Closing it starts the next day. */
  private openShop(paid: number) {
    const served = this.served;
    const build = (): GameMenu => ({
      title: `Day ${this.day} done`,
      subtitle: `Rent ₹${paid} paid. Savings ₹${this.money}. Tomorrow's rent: ₹${this.rent + RENT_STEP}. Spend wisely!`,
      items: (Object.keys(UPGRADES) as Upgrade[]).map((id): MenuItem => {
        const u = UPGRADES[id];
        const lvl = this.levels[id];
        const max = u.prices.length;
        const price = u.prices[Math.min(lvl, max - 1)];
        return {
          id,
          title: u.title,
          desc: u.desc,
          price,
          state: lvl >= max ? "owned" : this.money >= price ? "buy" : "poor",
          level: max > 1 ? `Level ${lvl}/${max}` : undefined,
        };
      }),
      buy: (id) => this.buy(id as Upgrade),
      close: () => {
        this.menu = null;
        if (!this.ghost) this.events.onBreak?.();
        this.day++;
        this.dayT = 0;
        this.missed = 0;
        this.say(`Day ${this.day}: rent ₹${this.rent}. Served so far: ${served}`, true, 3);
      },
      closeLabel: "▶ OPEN THE SHOP",
    });
    this.menu = build();
    this.rebuildMenu = () => {
      this.menu = build();
    };
  }

  private rebuildMenu = () => {};

  private buy(id: Upgrade) {
    const u = UPGRADES[id];
    const lvl = this.levels[id];
    if (lvl >= u.prices.length) return;
    const price = u.prices[lvl];
    if (this.money < price) return;
    this.money -= price;
    this.levels[id]++;
    if (id === "samosa" || id === "coffee" || id === "omelette") this.unlocked.add(id);
    this.sound("coin");
    this.rebuildMenu();
  }

  private end(reason: "rent") {
    this.crashReason = reason;
    this.status = "crashed";
    this.events.onCrash?.(reason);
  }

  // ---- automatic play: the title-screen demo, and tests -------------------------------

  /** Walks to the next useful thing, turns to face it and uses it. */
  autopilot(dt: number) {
    this.planT -= dt;
    if (!this.plan || this.planT <= 0) {
      this.plan = this.nextPlan();
      this.planT = 6;
    }
    const t = this.plan;
    if (!t) {
      this.steer(0, 0);
      return;
    }
    const [tx, ty, tz] = targetPos(t, this);
    // Stand in the walkway right in front of it.
    const side = t.kind === "shelf" || t.kind === "bin";
    const sx = Math.max(WALK.x0, Math.min(WALK.x1, side ? Math.sign(tx) * WALK.x1 : tx));
    // Stand a step back from the stoves and counter, as a person would.
    const sz = t.kind === "stove" ? WALK.z0 + 0.55 : side ? Math.max(WALK.z0, Math.min(WALK.z1, tz)) : WALK.z1 - 0.35;
    const dx = sx - this.x;
    const dz = sz - this.z;
    const d = Math.hypot(dx, dz);
    const wantYaw = Math.atan2(-(tx - this.x), tz - this.z);
    let turn = wantYaw - this.yaw;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    this.yaw += Math.max(-dt * 6, Math.min(dt * 6, turn));
    this.pitch += (Math.atan2(ty - EYE, Math.hypot(tx - this.x, tz - this.z)) - this.pitch) * Math.min(1, dt * 6);
    if (d > 0.12) {
      // World direction to forward / side input.
      const s = Math.sin(this.yaw);
      const c = Math.cos(this.yaw);
      const fwd = (dx * -s + dz * c) / d;
      const right = (dx * -c + dz * -s) / d;
      this.steer(right, -fwd);
    } else {
      this.steer(0, 0);
      if (Math.abs(turn) < 0.12 && sameTarget(this.aim, t)) {
        this.use();
        this.plan = null;
      }
    }
  }

  private nextPlan(): Target | null {
    const h = this.held;
    if (h?.kind === "raw") {
      const i = this.stations.findIndex((s) => s.food === h.food && s.state === "idle");
      return i >= 0 ? { kind: "stove", i } : { kind: "bin" };
    }
    if (h?.kind === "dish") {
      const c = this.customers.find((p) => p.state === "waiting" && p.order.some((f, k) => f === h.food && !p.got[k]));
      if (c) return { kind: "customer", i: c.slot };
      const free = this.spots.findIndex((d) => !d);
      return free >= 0 ? { kind: "spot", i: free } : { kind: "bin" };
    }
    // Something on the counter a customer wants: take it to them.
    for (const c of this.customers.filter((p) => p.state === "waiting")) {
      const i = this.spots.findIndex((d) => d && c.order.some((f, k) => f === d && !c.got[k]));
      if (i >= 0) return { kind: "spot", i };
    }
    const ready = this.stations.findIndex((s) => s.state === "ready" || s.state === "burnt");
    if (ready >= 0) return { kind: "stove", i: ready };
    // Cook what waiting customers want first, then keep chai going.
    const wanted = new Set(this.customers.filter((p) => p.state !== "leaving").flatMap((p) => p.order.filter((_, k) => !p.got[k])));
    const idle = this.stations.findIndex((s) => s.state === "idle" && this.unlocked.has(s.food) && (wanted.has(s.food) || s.food === "chai"));
    if (idle >= 0) return { kind: "shelf", i: SHELVES.findIndex((sh) => sh.food === this.stations[idle].food) };
    return null;
  }
}
