import { FREE_LIFELINES, INVULN_TIME } from "../shared/constants";
import { pick, rand } from "../shared/random";
import type { Action, ArcadeEvents, ArcadeGame } from "../shared/types";

import { type CarSpec, carById, CHECKPOINT_EVERY, LANES, laneX, NEAR_MISS_GAP, ONCOMING_X, ROAD_HALF, START_TIME, VIEW_DIST } from "./constants";

/** City Rush rules: drive a car through city traffic from behind the wheel and reach each checkpoint in time. */

export const VEHICLES = {
  car: { w: 1.8, len: 4.2 },
  taxi: { w: 1.8, len: 4.3 },
  auto: { w: 1.4, len: 2.7 },
  suv: { w: 1.95, len: 4.7 },
  sports: { w: 1.85, len: 4.3 },
  van: { w: 2.0, len: 4.9 },
  truck: { w: 2.5, len: 8.5 },
  bus: { w: 2.55, len: 11 },
} as const;
export type VehicleKind = keyof typeof VEHICLES;

const CAR_COLORS = ["#e9ecef", "#adb5bd", "#c1121f", "#1d3557", "#2a9d8f", "#264653", "#6c757d", "#f4a261", "#3a86ff", "#111111"];

export interface Vehicle {
  kind: VehicleKind;
  /** Centre across the road. */
  x: number;
  lane: number;
  /** Centre along the road, relative to your car. */
  z: number;
  v: number;
  /** Speed it likes to cruise at. */
  want: number;
  color: string;
  oncoming: boolean;
  /** Indicator on before a lane change: -1 left, 1 right, 0 none. */
  signal: number;
  signalT: number;
  target: number;
  passed: boolean;
  seed: number;
}

export interface Popup {
  text: string;
  t: number;
}

export class CityGame implements ArcadeGame {
  readonly mode = "rush";
  status: "running" | "crashed" = "running";
  /** Your car. */
  readonly car: CarSpec;
  private halfW: number;
  private halfLen: number;
  lifelines = FREE_LIFELINES;
  readonly chaseT = 0;
  time = 0;
  distance = 0;
  /** Your car. */
  x = laneX(0);
  v = 0;
  steering = 0;
  /** Car's angle to the road, for the camera. */
  yaw = 0;
  timeLeft = START_TIME;
  checkpoints = 0;
  nearMisses = 0;
  overtakes = 0;
  invulnT = 0;
  shake = 0;
  /** 0 = driver's seat, 1 = behind the car. */
  cam = 0;
  traffic: Vehicle[] = [];
  popups: Popup[] = [];
  gas = 0;
  braking = false;
  crashReason: "crash" | "time" | null = null;
  private keyX = 0;
  private keyGas = false;
  private keyBrake = false;
  private held = { left: false, right: false, up: false, down: false };
  private lastScrape = 0;
  private seed = 0;

  constructor(
    private events: ArcadeEvents = {},
    readonly ghost = false,
    setup: Record<string, string> = {},
  ) {
    this.car = carById(setup.car);
    this.halfW = this.car.w / 2;
    this.halfLen = this.car.len / 2;
    // A clear stretch ahead at the start, then traffic.
    for (let z = 70; z < VIEW_DIST; z += rand(16, 30)) this.spawn(z, false);
    for (let z = -20; z < VIEW_DIST; z += rand(25, 45)) this.spawn(z, true);
    if (ghost) {
      this.v = 18;
      this.timeLeft = Infinity;
    } else this.say("Reach the checkpoint before time runs out", 3);
  }

  get score() {
    return Math.floor(this.distance) + this.nearMisses * 50 + this.checkpoints * 250;
  }

  get coins() {
    return this.nearMisses;
  }

  get kmh() {
    return this.v * 3.6;
  }

  get nextCheckpoint() {
    return (this.checkpoints + 1) * CHECKPOINT_EVERY - this.distance;
  }

  get engine() {
    const span = this.car.top / 5;
    const gear = Math.min(4, Math.floor(this.v / span));
    return { load: this.gas, rpm: Math.min(1, 0.2 + (0.8 * (this.v - gear * span)) / span) };
  }

  // ---- input -------------------------------------------------------------

  steer(x: number, y: number) {
    this.keyX = x;
    this.keyGas = y < -0.2;
    this.keyBrake = y > 0.3;
  }

  hold(action: Action, down: boolean) {
    if (action === "left" || action === "right" || action === "up" || action === "down") this.held[action] = down;
  }

  input(action: Action) {
    if (this.status !== "running" || this.ghost) return;
    if (action === "special") this.cam = 1 - this.cam;
    else if (action === "grab") this.honk();
  }

  revive() {
    if (this.lifelines <= 0) return false;
    this.lifelines--;
    // Clear the road around you and get going again.
    this.traffic = this.traffic.filter((c) => c.oncoming || Math.abs(c.z) > 45);
    this.v = Math.max(this.v, 12);
    this.invulnT = INVULN_TIME;
    if (this.crashReason === "time") this.timeLeft = 20;
    this.crashReason = null;
    this.status = "running";
    return true;
  }

  private say(text: string, t = 1.4) {
    this.popups.push({ text, t });
    if (this.popups.length > 3) this.popups.shift();
  }

  /** Cars just ahead in your lane move over when you sound the horn. */
  private honk() {
    this.events.onSound?.("horn");
    for (const c of this.traffic) {
      if (c.oncoming || c.z < 0 || c.z > 40 || Math.abs(c.x - this.x) > 2 || c.signal) continue;
      const dir = c.lane === 0 ? 1 : c.lane === LANES - 1 ? -1 : this.x > c.x ? -1 : 1;
      this.startChange(c, c.lane + dir);
    }
  }

  // ---- simulation --------------------------------------------------------

  update(dt: number) {
    if (this.status !== "running") return;
    this.time += dt;
    this.invulnT = Math.max(0, this.invulnT - dt);
    this.shake = Math.max(0, this.shake - dt * 3);
    for (const p of this.popups) p.t -= dt;
    this.popups = this.popups.filter((p) => p.t > 0);

    this.drive(dt);
    this.updateTraffic(dt);
    this.collide();

    if (!this.ghost) {
      if (this.distance >= (this.checkpoints + 1) * CHECKPOINT_EVERY) {
        this.checkpoints++;
        const bonus = Math.max(25, 45 - this.checkpoints * 3);
        this.timeLeft += bonus;
        this.events.onSound?.("level");
        this.say(`CHECKPOINT  +${bonus}s`, 2);
      }
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) {
        this.timeLeft = 0;
        this.end("time");
      }
    }
  }

  private drive(dt: number) {
    let steerIn: number;
    if (this.ghost) {
      const ai = this.autopilot();
      steerIn = ai.steer;
      this.gas = ai.gas ? 1 : 0;
      this.braking = ai.brake;
    } else {
      const touchX = (this.held.right ? 1 : 0) - (this.held.left ? 1 : 0);
      steerIn = touchX || this.keyX;
      this.gas = this.keyGas || this.held.up ? 1 : 0;
      this.braking = this.keyBrake || this.held.down;
    }
    this.steering += (steerIn - this.steering) * Math.min(1, dt * 5);

    if (this.braking) this.v = Math.max(0, this.v - 17 * dt);
    else if (this.gas) this.v += this.car.accel * Math.max(0, 1 - this.v / this.car.top) * dt;
    else this.v = Math.max(0, this.v - (0.8 + this.v * 0.012) * dt);

    // Steering moves you across the road faster at speed, up to a limit.
    const side = this.steering * Math.min(this.v, 24) * this.car.steer;
    this.x += side * dt;
    this.yaw = Math.atan2(side, Math.max(this.v, 3));
    this.distance += this.v * dt;

    // Kerbs: the footpath on the left, the median on the right. Scraping them costs speed.
    const limit = ROAD_HALF - this.halfW - 0.15;
    if (Math.abs(this.x) > limit) {
      this.x = Math.sign(this.x) * limit;
      if (this.v > 6) {
        this.v -= this.v * 1.2 * dt;
        this.shake = Math.max(this.shake, 0.3);
        if (this.time - this.lastScrape > 0.5 && !this.ghost) {
          this.lastScrape = this.time;
          this.events.onSound?.("stumble");
        }
      }
    }
  }

  /** Title-screen driver: keeps a lane, overtakes slower cars, brakes when boxed in. */
  private autopilot() {
    const myLane = Math.round(this.x / 3.3 + 1);
    const ahead = (lane: number, range: number) =>
      this.traffic.find((c) => !c.oncoming && Math.abs(c.x - laneX(lane)) < 2 && c.z > -6 && c.z < range);
    let lane = Math.max(0, Math.min(LANES - 1, myLane));
    const block = ahead(lane, 35);
    if (block && block.v < this.v + 2) {
      for (const l of [lane - 1, lane + 1]) {
        if (l >= 0 && l < LANES && !ahead(l, 30)) {
          lane = l;
          break;
        }
      }
    }
    const steer = Math.max(-1, Math.min(1, (laneX(lane) - this.x) * 0.5));
    const tight = ahead(Math.round(this.x / 3.3 + 1), 16);
    return { steer, gas: this.v < 26 && !tight, brake: !!tight && tight.v < this.v };
  }

  private spawn(z: number, oncoming: boolean) {
    const kind = pick<VehicleKind>(["car", "car", "car", "taxi", "taxi", "auto", "auto", "suv", "sports", "van", "truck", "bus"]);
    const lane = oncoming ? Math.floor(Math.random() * 2) : Math.floor(Math.random() * LANES);
    const x = oncoming ? ONCOMING_X[lane] : laneX(lane);
    const len = VEHICLES[kind].len;
    // Leave room: no spawning on top of another vehicle in the same lane.
    if (this.traffic.some((c) => c.oncoming === oncoming && Math.abs(c.x - x) < 2 && Math.abs(c.z - z) < len + 10)) return;
    const big = kind === "bus" || kind === "truck";
    const want = oncoming ? rand(14, 22) : big ? rand(10, 15) : kind === "auto" ? rand(9, 13) : kind === "sports" ? rand(20, 27) : rand(13, 22);
    this.traffic.push({
      kind,
      x,
      lane,
      z,
      v: want,
      want,
      color: kind === "taxi" ? "#ffcc00" : kind === "auto" ? "#1f8a3a" : kind === "sports" ? pick(["#ffb703", "#e63946", "#3a86ff"]) : pick(CAR_COLORS),
      oncoming,
      signal: 0,
      signalT: 0,
      target: lane,
      passed: z < 0,
      seed: this.seed++,
    });
  }

  private startChange(c: Vehicle, lane: number) {
    if (lane < 0 || lane >= LANES || c.signal) return;
    const x = laneX(lane);
    const len = VEHICLES[c.kind].len;
    // Only into a gap, and never into you.
    const blocked = this.traffic.some((o) => o !== c && !o.oncoming && Math.abs(o.x - x) < 2.2 && Math.abs(o.z - c.z) < len / 2 + VEHICLES[o.kind].len / 2 + 6);
    if (blocked || (Math.abs(this.x - x) < 2.2 && Math.abs(c.z) < len / 2 + 9)) return;
    c.target = lane;
    c.signal = Math.sign(lane - c.lane);
    c.signalT = 1.2;
  }

  private updateTraffic(dt: number) {
    for (const c of this.traffic) {
      const len = VEHICLES[c.kind].len;
      if (c.oncoming) {
        c.z -= (c.v + this.v) * dt;
        continue;
      }
      // Follow the vehicle ahead (or you) at a safe gap.
      let gapV = c.want;
      for (const o of this.traffic) {
        if (o === c || o.oncoming || Math.abs(o.x - c.x) > 2.2) continue;
        const gap = o.z - c.z - (len + VEHICLES[o.kind].len) / 2;
        if (gap > 0 && gap < 10 + c.v) gapV = Math.min(gapV, o.v - (gap < 6 ? 3 : 0));
      }
      // Traffic behind you slows down rather than running into you.
      const myGap = -c.z - len / 2 - this.halfLen;
      if (Math.abs(this.x - c.x) < 2.3 && myGap > 0 && myGap < 12 + c.v) gapV = Math.min(gapV, this.v - (myGap < 6 ? 3 : 0));
      const wantV = Math.max(0, gapV);
      c.v += Math.max(-9 * dt, Math.min(3 * dt, wantV - c.v));
      // Stuck behind something slow: think about changing lanes.
      if (!c.signal && wantV < c.want - 3 && Math.random() < dt * 0.6) this.startChange(c, c.lane + (Math.random() < 0.5 ? -1 : 1));
      else if (!c.signal && Math.random() < dt * 0.02) this.startChange(c, c.lane + (Math.random() < 0.5 ? -1 : 1));
      if (c.signal) {
        c.signalT -= dt;
        if (c.signalT <= 0) {
          const tx = laneX(c.target);
          c.x += Math.sign(tx - c.x) * Math.min(Math.abs(tx - c.x), 2.2 * dt);
          if (Math.abs(tx - c.x) < 0.02) {
            c.lane = c.target;
            c.signal = 0;
          }
        }
      }
      c.z += (c.v - this.v) * dt;

      // Passed: count it, and a close one is a near miss.
      if (!c.passed && c.z < -(len / 2 + this.halfLen)) {
        c.passed = true;
        if (!this.ghost) {
          this.overtakes++;
          const gap = Math.abs(c.x - this.x) - VEHICLES[c.kind].w / 2 - this.halfW;
          if (gap < NEAR_MISS_GAP && this.v > 14) {
            this.nearMisses++;
            this.timeLeft += 1;
            this.events.onSound?.("coin");
            this.say("NEAR MISS  +50  +1s");
          }
        }
      } else if (c.passed && c.z > 0) c.passed = false;
    }
    this.traffic = this.traffic.filter((c) => c.z > -70 && c.z < VIEW_DIST + 40);

    // Keep the road busy: new cars appear far ahead, and from behind when you are slow.
    const own = this.traffic.filter((c) => !c.oncoming).length;
    const busy = Math.min(16, 9 + Math.floor(this.distance / 1500));
    if (own < busy) this.spawn(rand(VIEW_DIST - 40, VIEW_DIST + 20), false);
    if (own < busy - 4 && this.v < 10) this.spawn(-55, false);
    if (this.traffic.length - own < 8) this.spawn(rand(VIEW_DIST - 30, VIEW_DIST + 30), true);
  }

  private collide() {
    if (this.invulnT > 0) return;
    for (const c of this.traffic) {
      if (c.oncoming) continue;
      const k = VEHICLES[c.kind];
      if (Math.abs(c.x - this.x) < k.w / 2 + this.halfW - 0.05 && Math.abs(c.z) < k.len / 2 + this.halfLen - 0.1) {
        if (this.ghost) {
          // The demo never crashes: the other car vanishes.
          this.traffic = this.traffic.filter((o) => o !== c);
          return;
        }
        this.v = 0;
        this.shake = 1;
        this.events.onSound?.("crash");
        this.end("crash");
        return;
      }
    }
  }

  private end(reason: "crash" | "time") {
    this.crashReason = reason;
    this.status = "crashed";
    this.events.onCrash?.(reason);
  }
}
