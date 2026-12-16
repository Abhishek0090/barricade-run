import { FREE_LIFELINES } from "../shared/constants";
import type { Action, ArcadeEvents, ArcadeGame } from "../shared/types";

import { CAMS, type CarSpec, carById } from "./constants";
import { Dashboard } from "./engine";
import { selectedCar } from "./progress";

/**
 * City Rush parking mission: drive into a car park and stop inside the green bay, lined up, without touching
 * anything, before the timer runs out. Each level is harder. Axes as in the city: x right, z ahead, y up; a
 * heading h faces (sin h, cos h) and a larger h turns right.
 */

/** Something solid, or a painted bay: a rectangle on the ground turned by h. */
export interface Rect {
  x: number;
  z: number;
  /** Size across (local x) and along (local z). */
  w: number;
  len: number;
  h: number;
}

export interface Solid extends Rect {
  kind: "car" | "cone" | "wall" | "pillar";
  color: string;
}

export interface Level {
  n: number;
  name: string;
  start: { x: number; z: number; h: number };
  solids: Solid[];
  /** Painted bays (some taken by parked cars) and the target. */
  bays: Rect[];
  target: Rect;
  time: number;
}

const PARKED_COLORS = ["#adb5bd", "#c1121f", "#1d3557", "#2a9d8f", "#e9ecef", "#6c757d", "#f4a261", "#264653"];
const HOLD_TIME = 1;
/** Car park walls. */
const LOT = { x0: -26, x1: 26, z0: -10, z1: 62 };

function corners(r: Rect): [number, number][] {
  const s = Math.sin(r.h);
  const c = Math.cos(r.h);
  // Local x axis (right) is (cos h, -sin h); local z axis (ahead) is (sin h, cos h).
  const out: [number, number][] = [];
  for (const [a, b] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    const lx = (a * r.w) / 2;
    const lz = (b * r.len) / 2;
    out.push([r.x + lx * c + lz * s, r.z - lx * s + lz * c]);
  }
  return out;
}

/** Separating-axis test for two turned rectangles. */
export function overlaps(a: Rect, b: Rect) {
  const ca = corners(a);
  const cb = corners(b);
  for (const r of [a, b]) {
    for (const [ax, az] of [
      [Math.cos(r.h), -Math.sin(r.h)],
      [Math.sin(r.h), Math.cos(r.h)],
    ]) {
      let aMin = Infinity;
      let aMax = -Infinity;
      let bMin = Infinity;
      let bMax = -Infinity;
      for (const [x, z] of ca) {
        const p = x * ax + z * az;
        aMin = Math.min(aMin, p);
        aMax = Math.max(aMax, p);
      }
      for (const [x, z] of cb) {
        const p = x * ax + z * az;
        bMin = Math.min(bMin, p);
        bMax = Math.max(bMax, p);
      }
      if (aMax < bMin || bMax < aMin) return false;
    }
  }
  return true;
}

/** True when every corner of `inner` is inside `outer`. */
function inside(inner: Rect, outer: Rect) {
  const s = Math.sin(outer.h);
  const c = Math.cos(outer.h);
  return corners(inner).every(([x, z]) => {
    const dx = x - outer.x;
    const dz = z - outer.z;
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    return Math.abs(lx) <= outer.w / 2 && Math.abs(lz) <= outer.len / 2;
  });
}

function walls(): Solid[] {
  const t = 0.6;
  const w = LOT.x1 - LOT.x0;
  const l = LOT.z1 - LOT.z0;
  const cx = (LOT.x0 + LOT.x1) / 2;
  const cz = (LOT.z0 + LOT.z1) / 2;
  const wall = (x: number, z: number, ww: number, ll: number): Solid => ({ kind: "wall", x, z, w: ww, len: ll, h: 0, color: "#b8b2a7" });
  return [wall(LOT.x0, cz, t, l), wall(LOT.x1, cz, t, l), wall(cx, LOT.z0, w, t), wall(cx, LOT.z1, w, t)];
}

/** Builds level n (1-based) for a car of the given size. Four layouts cycle and the space gets tighter. */
export function buildLevel(n: number, car: CarSpec): Level {
  const tier = Math.floor((n - 1) / 4);
  const spare = Math.max(0.55, 1.5 - tier * 0.25);
  const bayW = car.w + spare;
  const bayLen = car.len + spare + 0.6;
  const solids = walls();
  const bays: Rect[] = [];
  const parked = (r: Rect, i: number) => {
    // A parked car the same size as an average car, not your car.
    solids.push({ kind: "car", x: r.x, z: r.z, w: 1.8, len: 4.3, h: r.h + (i % 2 ? Math.PI : 0), color: PARKED_COLORS[(i + n) % PARKED_COLORS.length] });
  };
  const time = Math.max(28, 50 - n * 2);
  const kind = (n - 1) % 4;
  let target: Rect;
  let name: string;

  if (kind === 0) {
    // Straight in: a row of bays ahead, facing you.
    name = "Drive straight into the bay";
    const z = 24;
    for (let i = -3; i <= 3; i++) {
      const bay = { x: i * (bayW + 0.15), z, w: bayW, len: bayLen, h: 0 };
      bays.push(bay);
      if (i !== 0 && (i + n) % 3 !== 0) parked(bay, i + 3);
    }
    target = bays[3];
  } else if (kind === 1 || kind === 2) {
    // Turn into a bay in a row of bays on one side of the aisle, between parked cars.
    const side = kind === 1 ? 1 : -1;
    name = side > 0 ? "Turn right into the bay" : "Turn left into the bay";
    const x = side * (3.4 + bayLen / 2);
    const pick = 3 + (n % 2);
    for (let i = 0; i < 8; i++) {
      const bay = { x, z: 8 + i * (bayW + 0.15), w: bayW, len: bayLen, h: side * (Math.PI / 2) };
      bays.push(bay);
      if (i !== pick && (tier > 0 || Math.abs(i - pick) === 1 || i % 3 === 0)) parked(bay, i);
    }
    target = bays[pick];
    // Cones down the far side of the aisle from level 6 on.
    if (n >= 6) for (let z = 10; z < 40; z += 6) solids.push({ kind: "cone", x: -side * 3.6, z, w: 0.5, len: 0.5, h: 0, color: "#ff6b1a" });
  } else {
    // Parallel parking along the kerb on the left, between two parked cars.
    name = "Parallel park between the cars";
    // Parallel bays get extra room sideways: swinging in needs it.
    const pw = bayW + 0.4;
    const x = -(1.6 + pw / 2);
    // Big cars turn wider, so the gap scales with the car: 1.65x its length at first, tighter each round.
    const gapLen = car.len * Math.max(1.5, 1.65 - tier * 0.04);
    const zMid = 26;
    target = { x, z: zMid, w: pw, len: gapLen, h: 0 };
    bays.push(target);
    parked({ x, z: zMid - gapLen / 2 - 2.35, w: pw, len: 4.3, h: 0 }, 0);
    parked({ x, z: zMid + gapLen / 2 + 2.35, w: pw, len: 4.3, h: 0 }, 2);
    parked({ x, z: zMid - gapLen / 2 - 7.2, w: pw, len: 4.3, h: 0 }, 4);
    // Kerb and footpath just left of the bays.
    solids.push({ kind: "wall", x: x - pw / 2 - 0.45, z: 26, w: 0.5, len: 50, h: 0, color: "#c9c9c9" });
  }
  // Pillars in the car park from level 3 on.
  if (n >= 3) {
    for (const [px, pz] of [
      [-12, 44],
      [12, 44],
      [-14, 10],
      [14, 10],
    ]) {
      const pillar: Solid = { kind: "pillar", x: px, z: pz, w: 0.8, len: 0.8, h: 0, color: "#9aa0a6" };
      if (!overlaps(pillar, { ...target, w: target.w + 3, len: target.len + 3 })) solids.push(pillar);
    }
  }
  return { n, name, start: { x: 0, z: -4, h: 0 }, solids, bays, target, time };
}

export interface Popup {
  text: string;
  t: number;
}

export class ParkGame implements ArcadeGame {
  readonly mode = "park";
  status: "running" | "crashed" = "running";
  lifelines = FREE_LIFELINES;
  readonly chaseT = 0;
  readonly ghost = false;
  readonly car: CarSpec;
  readonly night: boolean;
  readonly dashboard = new Dashboard();
  time = 0;
  level: Level;
  /** Levels parked. */
  parked = 0;
  points = 0;
  timeLeft: number;
  x = 0;
  z = 0;
  h = 0;
  v = 0;
  /** Front wheel angle, radians. */
  wheelAngle = 0;
  /** Smoothed steering input, -1..1, for the wheel in the cockpit. */
  steering = 0;
  gear: 1 | -1 = 1;
  gas = 0;
  braking = false;
  /** Index into CAMS. Starts behind the car: easier to judge the bay. */
  cam = 2;
  /** 0..1: how long you have held still inside the bay. */
  holdT = 0;
  inBay = false;
  aligned = false;
  popups: Popup[] = [];
  shake = 0;
  invulnT = 0;
  crashReason: "hit" | "parktime" | null = null;
  private keyX = 0;
  private keyY = 0;
  private held = { left: false, right: false, up: false, down: false };

  constructor(
    private events: ArcadeEvents = {},
    setup: Record<string, string> = {},
  ) {
    this.car = setup.car ? carById(setup.car) : selectedCar();
    this.night = setup.night === "1";
    this.dashboard.lights = this.night;
    this.level = buildLevel(1, this.car);
    this.timeLeft = this.level.time;
    this.placeAtStart();
    this.say(`LEVEL 1: ${this.level.name}`, 2.5);
  }

  get score() {
    return this.points;
  }

  /** Results screen: cars parked, then the level reached. */
  get distance() {
    return this.parked;
  }

  get coins() {
    return this.level.n;
  }

  get camName() {
    return CAMS[this.cam];
  }

  /** Garage coins this run has earned. */
  get coinsEarned() {
    return this.parked * 40;
  }

  get kmh() {
    return Math.abs(this.v) * 3.6;
  }

  get engine() {
    return { load: this.gas, rpm: 0.18 + Math.min(1, Math.abs(this.v) / 9) * 0.5 + this.gas * 0.15 };
  }

  /** Your car as a rectangle. */
  get body(): Rect {
    return { x: this.x, z: this.z, w: this.car.w, len: this.car.len, h: this.h };
  }

  steer(x: number, y: number) {
    this.keyX = x;
    this.keyY = y;
  }

  hold(action: Action, down: boolean) {
    if (action === "left" || action === "right" || action === "up" || action === "down") this.held[action] = down;
  }

  input(action: Action) {
    if (this.status !== "running") return;
    if (action === "special") this.cam = (this.cam + 1) % CAMS.length;
    else if (action === "grab") this.events.onSound?.("horn");
    else if (action === "kick") this.shiftGear(this.gear === 1 ? -1 : 1);
  }

  dash(id: string) {
    if (this.status !== "running") return;
    this.dashboard.press(id, () => this.events.onSound?.("tick"));
  }

  dashOn(id: string) {
    return this.dashboard.on(id);
  }

  revive() {
    if (this.lifelines <= 0) return false;
    this.lifelines--;
    this.placeAtStart();
    this.timeLeft = this.level.time;
    this.crashReason = null;
    this.status = "running";
    this.say("TRY AGAIN", 1.2);
    return true;
  }

  private shiftGear(g: 1 | -1) {
    if (g === this.gear) return;
    if (Math.abs(this.v) > 0.6) {
      this.say("Stop first to change gear", 1);
      return;
    }
    this.gear = g;
    this.events.onSound?.("clank");
  }

  private placeAtStart() {
    const s = this.level.start;
    this.x = s.x;
    this.z = s.z;
    this.h = s.h;
    this.v = 0;
    this.wheelAngle = 0;
    this.gear = 1;
    this.holdT = 0;
    this.invulnT = 0.3;
  }

  private say(text: string, t = 1.5) {
    this.popups.push({ text, t });
    if (this.popups.length > 3) this.popups.shift();
  }

  update(dt: number) {
    if (this.status !== "running") return;
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 3);
    this.invulnT = Math.max(0, this.invulnT - dt);
    for (const p of this.popups) p.t -= dt;
    this.popups = this.popups.filter((p) => p.t > 0);
    this.dashboard.update(dt, () => this.events.onSound?.("tick"));

    // Keyboard: W drives forward, S backs up (each picks its gear when you are stopped) or brakes.
    let gasIn = this.held.up;
    let brakeIn = this.held.down;
    if (this.keyY < -0.2) {
      if (this.gear === -1 && Math.abs(this.v) < 0.6) this.shiftGear(1);
      if (this.gear === 1) gasIn = true;
      else brakeIn = true;
    } else if (this.keyY > 0.3) {
      if (this.gear === 1 && Math.abs(this.v) < 0.6) this.shiftGear(-1);
      if (this.gear === -1) gasIn = true;
      else brakeIn = true;
    }
    this.gas = gasIn && !brakeIn ? 1 : 0;
    this.braking = brakeIn;

    const steerIn = ((this.held.right ? 1 : 0) - (this.held.left ? 1 : 0)) || this.keyX;
    this.steering += (steerIn - this.steering) * Math.min(1, dt * 4);
    this.wheelAngle = this.steering * 0.6;

    if (this.braking) this.v -= Math.sign(this.v) * Math.min(Math.abs(this.v), 12 * dt);
    else if (this.gas) this.v += this.gear * 4 * dt;
    else this.v -= Math.sign(this.v) * Math.min(Math.abs(this.v), 1.6 * dt);
    this.v = Math.max(-4, Math.min(9, this.v));

    const wheelbase = this.car.len * 0.62;
    this.h += ((this.v * Math.tan(this.wheelAngle)) / wheelbase) * dt;
    this.x += Math.sin(this.h) * this.v * dt;
    this.z += Math.cos(this.h) * this.v * dt;

    // Touching anything ends the attempt.
    if (this.invulnT <= 0) {
      const me = this.body;
      for (const s of this.level.solids) {
        if (s.kind === "cone" ? Math.hypot(s.x - this.x, s.z - this.z) < this.car.len / 2 + 0.4 && overlaps(me, s) : overlaps(me, s)) {
          this.v = 0;
          this.shake = 1;
          this.events.onSound?.("crash");
          this.end("hit");
          return;
        }
      }
    }

    // Parked: fully inside the bay, lined up either way round, and stopped for a moment.
    const t = this.level.target;
    this.inBay = inside(this.body, t);
    let diff = (this.h - t.h) % Math.PI;
    if (diff > Math.PI / 2) diff -= Math.PI;
    if (diff < -Math.PI / 2) diff += Math.PI;
    this.aligned = Math.abs(diff) < 0.2;
    if (this.inBay && this.aligned && Math.abs(this.v) < 0.25) {
      this.holdT += dt;
      if (this.holdT >= HOLD_TIME) this.complete();
    } else this.holdT = 0;

    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.end("parktime");
    }
  }

  private complete() {
    const bonus = 500 + Math.round(this.timeLeft) * 10;
    this.points += bonus;
    this.parked++;
    this.events.onSound?.("level");
    this.level = buildLevel(this.level.n + 1, this.car);
    this.timeLeft = this.level.time;
    this.placeAtStart();
    this.say(`PARKED!  +${bonus}`, 1.8);
    this.say(`LEVEL ${this.level.n}: ${this.level.name}`, 2.5);
  }

  private end(reason: "hit" | "parktime") {
    this.crashReason = reason;
    this.status = "crashed";
    this.events.onCrash?.(reason);
  }
}
