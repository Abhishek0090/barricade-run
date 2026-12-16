import { FREE_LIFELINES, INVULN_TIME } from "../shared/constants";
import { pick, rand } from "../shared/random";
import type { Action, ArcadeEvents, ArcadeGame } from "../shared/types";

import {
  CAMS,
  type CarSpec,
  carById,
  FAR_EDGE,
  junctionAt,
  LANE_W,
  LANES,
  laneX,
  lightAt,
  minSpeedKmh,
  NEAR_MISS_GAP,
  nextJunction,
  ONCOMING_X,
  ROAD_HALF,
  RULES,
  STOP_LINE,
  VIEW_DIST,
  ZEBRA_HALF,
} from "./constants";
import { nightPref, selectedCar } from "./progress";

/**
 * City Rush rules: drive a car through traffic from behind the wheel. Three missions share them: City Rush
 * (checkpoints against the clock), Highway (faster traffic, longer stretches) and Speed (stay above a minimum).
 */

export type DriveMode = "rush" | "highway" | "speed";

/** Dashboard switches shared with parking: indicators, hazard lights, headlights, mirrors. */
export class Dashboard {
  /** -1 left, 1 right, 0 off. */
  signal = 0;
  hazard = false;
  lights = false;
  mirrors = true;
  private blinkT = 0;
  /** True during the lit half of the blink. */
  blink = false;

  press(id: string, sound: () => void) {
    if (id === "indL") this.signal = this.signal === -1 ? 0 : -1;
    else if (id === "indR") this.signal = this.signal === 1 ? 0 : 1;
    else if (id === "hazard") this.hazard = !this.hazard;
    else if (id === "lights") this.lights = !this.lights;
    else if (id === "mirrors") this.mirrors = !this.mirrors;
    else return;
    sound();
    this.blinkT = 0;
    this.blink = true;
  }

  on(id: string) {
    if (id === "indL") return this.signal === -1;
    if (id === "indR") return this.signal === 1;
    if (id === "hazard") return this.hazard;
    if (id === "lights") return this.lights;
    if (id === "mirrors") return this.mirrors;
    return false;
  }

  /** Lamps lit right now (for the car model and the HUD arrows). */
  get leftLit() {
    return this.blink && (this.hazard || this.signal === -1);
  }

  get rightLit() {
    return this.blink && (this.hazard || this.signal === 1);
  }

  /** Runs the flasher relay; calls tick on each click. */
  update(dt: number, tick: () => void) {
    if (!this.hazard && !this.signal) {
      this.blink = false;
      return;
    }
    this.blinkT += dt;
    if (this.blinkT >= 0.38) {
      this.blinkT = 0;
      this.blink = !this.blink;
      tick();
    }
  }
}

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

/** Someone crossing at a zebra. */
export interface Ped {
  /** Across the road. */
  x: number;
  /** Along the road, metres from the start (not relative to your car). */
  d: number;
  /** +1 walking to the right (towards the median), -1 to the left. */
  dir: number;
  speed: number;
  /** Junction index. */
  k: number;
  look: number;
  seed: number;
}

/** Where pedestrians wait: the footpath edge on each side. */
const PED_LEFT = -ROAD_HALF - 1.3;
const PED_RIGHT = FAR_EDGE + 1.3;

export interface Popup {
  text: string;
  t: number;
}

export class CityGame implements ArcadeGame {
  readonly mode: DriveMode;
  status: "running" | "crashed" = "running";
  private ownCar: CarSpec;
  private night0: boolean;
  readonly dashboard = new Dashboard();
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
  timeLeft = 0;
  checkpoints = 0;
  nearMisses = 0;
  /** Lane changes made with the indicator on. */
  signalled = 0;
  /** Speed mission: how much patience is left below the minimum speed (1 full, 0 out). */
  speedMeter = 1;
  private graceT = 8;
  private lane = 1;
  overtakes = 0;
  invulnT = 0;
  shake = 0;
  /** Index into CAMS. */
  cam = 0;
  traffic: Vehicle[] = [];
  popups: Popup[] = [];
  gas = 0;
  braking = false;
  crashReason: "crash" | "time" | "slow" | "ped" | null = null;
  /** City Rush: people on the zebra crossings. */
  peds: Ped[] = [];
  /** Junctions you waited at on red, and lights you jumped. */
  signalStops = 0;
  redJumps = 0;
  /** True while you wait at a red light: the clock is paused. */
  waiting = false;
  private front = 0;
  /** 1 drive, -1 reverse. */
  gear: 1 | -1 = 1;
  /** How long the brake has been held at a standstill (holding it engages reverse). */
  private holdBrakeT = 0;
  private stoppedAt = -1;
  private pedSpawn = new Map<number, number>();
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
    this.mode = ghost ? "rush" : setup.mode === "highway" || setup.mode === "speed" ? setup.mode : "rush";
    this.ownCar = setup.car ? carById(setup.car) : selectedCar();
    this.night0 = setup.night === "1";
    this.halfW = this.ownCar.w / 2;
    this.halfLen = this.ownCar.len / 2;
    this.timeLeft = this.rules.startTime;
    this.dashboard.lights = this.night;
    this.lane = Math.round(this.x / LANE_W + 1);
    // A clear stretch ahead at the start, then traffic.
    for (let z = 70; z < VIEW_DIST; z += rand(16, 30)) this.spawn(z, false);
    for (let z = -20; z < VIEW_DIST; z += rand(25, 45)) this.spawn(z, true);
    if (ghost) {
      this.v = 18;
      this.timeLeft = Infinity;
    } else
      this.say(
        this.mode === "speed" ? `Keep above ${minSpeedKmh(0)} km/h` : this.mode === "highway" ? "Highway: reach the checkpoint in time" : "Reach the checkpoint before time runs out",
        3,
      );
  }

  get rules() {
    return RULES[this.mode];
  }

  /** Your car. The title-screen demo follows the garage pick live. */
  get car(): CarSpec {
    return this.ghost ? selectedCar() : this.ownCar;
  }

  get night() {
    return this.ghost ? nightPref.get() === 1 : this.night0;
  }

  get camName() {
    return CAMS[this.cam];
  }

  /** Speed mission: the minimum speed now, km/h. */
  get minKmh() {
    return minSpeedKmh(this.checkpoints);
  }

  /** Only City Rush has junctions; the highway and the Speed mission run without lights. */
  get junctions() {
    return this.mode === "rush";
  }

  /** The next junction ahead of your bumper: its index, distance to the stop line, and its light. */
  get signal() {
    const k = nextJunction(this.distance + this.halfLen);
    const at = junctionAt(k) - STOP_LINE - this.distance - this.halfLen;
    return { k, at, ...lightAt(k, this.time) };
  }

  get score() {
    return Math.max(0, Math.floor(this.distance) + this.nearMisses * 50 + this.checkpoints * 250 + this.signalled * 30 + this.signalStops * 40 - this.redJumps * 100);
  }

  /** Garage coins this run has earned. */
  get coinsEarned() {
    return Math.floor(this.distance / 50) + this.nearMisses * 5 + this.checkpoints * 25 + this.signalled * 2 + this.signalStops * 3;
  }

  get coins() {
    return this.nearMisses;
  }

  get kmh() {
    return this.v * 3.6;
  }

  get nextCheckpoint() {
    return (this.checkpoints + 1) * this.rules.every - this.distance;
  }

  get engine() {
    const span = this.car.top / 5;
    const v = Math.abs(this.v);
    const gear = Math.min(4, Math.floor(v / span));
    return { load: this.gas, rpm: Math.min(1, 0.2 + (0.8 * (v - gear * span)) / span) };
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
    if (action === "special") this.cam = (this.cam + 1) % CAMS.length;
    else if (action === "grab") this.honk();
    else if (action === "kick") this.shiftGear(this.gear === 1 ? -1 : 1);
  }

  dash(id: string) {
    if (this.status !== "running" || this.ghost) return;
    this.dashboard.press(id, () => this.events.onSound?.("tick"));
  }

  dashOn(id: string) {
    return this.dashboard.on(id);
  }

  revive() {
    if (this.lifelines <= 0) return false;
    this.lifelines--;
    // Clear the road around you and get going again.
    this.traffic = this.traffic.filter((c) => c.oncoming || Math.abs(c.z) > 45);
    this.v = Math.max(this.v, 12);
    this.invulnT = INVULN_TIME;
    this.gear = 1;
    if (this.crashReason === "time") this.timeLeft = 20;
    if (this.crashReason === "ped") this.peds = this.peds.filter((p) => Math.abs(p.d - this.distance) > 30);
    if (this.crashReason === "slow") {
      this.speedMeter = 1;
      this.graceT = 5;
    }
    this.crashReason = null;
    this.status = "running";
    return true;
  }

  /** Drive or reverse; only at a standstill. */
  private shiftGear(g: 1 | -1) {
    if (g === this.gear) return;
    if (Math.abs(this.v) > 0.6) {
      this.say("Stop first to change gear", 1);
      return;
    }
    this.gear = g;
    this.v = 0;
    this.events.onSound?.("clank");
    this.say(g < 0 ? "REVERSE" : "DRIVE", 1);
  }

  private say(text: string, t = 1.4) {
    this.popups.push({ text, t });
    if (this.popups.length > 3) this.popups.shift();
  }

  /** Cars just ahead in your lane move over when you sound the horn. */
  private honk() {
    this.events.onSound?.("horn");
    for (const p of this.peds) if (Math.abs(p.d - this.distance) < 40) p.speed = Math.max(p.speed, 2.6);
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
    if (this.junctions) this.updatePeds(dt);
    this.collide();
    this.dashboard.update(dt, () => {
      if (!this.ghost) this.events.onSound?.("tick");
    });

    if (!this.ghost) {
      this.checkLane();
      if (this.junctions) this.checkSignal();
      if (this.distance >= (this.checkpoints + 1) * this.rules.every) {
        this.checkpoints++;
        this.events.onSound?.("level");
        if (this.mode === "speed") this.say(`SPEED UP: ${this.minKmh} km/h`, 2.2);
        else {
          const bonus = this.rules.bonus(this.checkpoints);
          this.timeLeft += bonus;
          this.say(`CHECKPOINT  +${bonus}s`, 2);
        }
      }
      if (this.mode === "speed") {
        this.graceT = Math.max(0, this.graceT - dt);
        if (this.graceT > 0 || this.kmh >= this.minKmh) this.speedMeter = Math.min(1, this.speedMeter + dt * 0.5);
        else this.speedMeter -= dt / 6;
        if (this.speedMeter <= 0) {
          this.speedMeter = 0;
          this.end("slow");
        }
      } else if (!this.waiting) {
        this.timeLeft -= dt;
        if (this.timeLeft <= 0) {
          this.timeLeft = 0;
          this.end("time");
        }
      }
    }
  }

  /**
   * Traffic lights: crossing your stop line on red costs time and points; stopping for a red and going on green
   * earns a bonus. While you wait at a red light the clock is paused.
   */
  private checkSignal() {
    const front = this.distance + this.halfLen;
    const s = this.signal;
    // Stopped at the line, or in the queue behind it.
    this.waiting = s.light !== "green" && this.v < 0.6 && s.at < 60;
    if (this.waiting) this.stoppedAt = s.k;
    // Crossed a stop line this frame?
    const k = nextJunction(this.front);
    const line = junctionAt(k) - STOP_LINE;
    if (this.front < line && front >= line) {
      const { light } = lightAt(k, this.time);
      if (light === "red") {
        this.redJumps++;
        this.timeLeft = Math.max(1, this.timeLeft - 10);
        this.events.onSound?.("stumble");
        this.say("RED LIGHT JUMPED  -10s", 2);
      } else if (this.stoppedAt === k) {
        this.signalStops++;
        this.say("WAITED FOR GREEN  +40", 1.4);
      }
    }
    this.front = front;
  }

  /** Pedestrians gather on both footpaths and cross on the zebra while the light is red for cars. */
  private updatePeds(dt: number) {
    const first = nextJunction(this.distance - 40);
    for (let k = first; junctionAt(k) < this.distance + 170; k++) {
      const { light, inRed } = lightAt(k, this.time);
      const due = this.pedSpawn.get(k) ?? 0;
      if (light === "red" && inRed < 3 && this.time >= due && this.peds.filter((p) => p.k === k).length < 7) {
        this.pedSpawn.set(k, this.time + rand(0.35, 0.9));
        const dir = Math.random() < 0.55 ? 1 : -1;
        this.peds.push({ x: dir > 0 ? PED_LEFT : PED_RIGHT, d: junctionAt(k) + rand(-ZEBRA_HALF + 0.5, ZEBRA_HALF - 0.5), dir, speed: rand(1.5, 2), k, look: Math.floor(Math.random() * 6), seed: this.seed++ });
      }
    }
    for (const p of this.peds) {
      // Caught on the road by the green light: hurry across.
      if (lightAt(p.k, this.time).light === "green" && p.x > -ROAD_HALF && p.x < FAR_EDGE) p.speed = Math.max(p.speed, 2.6);
      p.x += p.dir * p.speed * dt;
    }
    this.peds = this.peds.filter((p) => p.x > PED_LEFT - 3 && p.x < PED_RIGHT + 3 && p.d - this.distance > -80);
    for (const k of this.pedSpawn.keys()) if (k < first - 1) this.pedSpawn.delete(k);
  }

  /** Is anyone on the road within w of x, between d0 and d1 along the road? Returns the nearest distance. */
  private pedAhead(x: number, w: number, d0: number, d1: number) {
    let near = Infinity;
    for (const p of this.peds) if (Math.abs(p.x - x) < w && p.d > d0 && p.d < d1) near = Math.min(near, p.d);
    return near;
  }

  /** A stop line between d0 and d1 (heading +1 your way, -1 oncoming) that says stop for a car doing v. */
  private redAhead(d0: number, v: number, dir: 1 | -1) {
    if (!this.junctions) return Infinity;
    const k = dir > 0 ? nextJunction(d0) : Math.max(0, Math.floor((d0 - STOP_LINE - junctionAt(0)) / (junctionAt(1) - junctionAt(0))));
    const line = junctionAt(k) - dir * STOP_LINE;
    const gap = (line - d0) * dir;
    if (gap < 0) return Infinity;
    const { light } = lightAt(k, this.time);
    // Amber: stop if there is room to, otherwise carry on through.
    if (light === "red" || (light === "amber" && gap > (v * v) / 12 + 2)) return gap;
    return Infinity;
  }

  /** A lane change made with the indicator on earns points; the indicator then switches itself off. */
  private checkLane() {
    const lane = Math.round(this.x / LANE_W + (LANES - 1) / 2);
    if (lane === this.lane) return;
    const dir = Math.sign(lane - this.lane);
    this.lane = lane;
    if (this.dashboard.signal === dir && !this.dashboard.hazard) {
      this.signalled++;
      this.say("INDICATED  +30", 1.2);
      this.dashboard.signal = 0;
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
      // Reverse works as in Parking: hold S (BRAKE) at a standstill to engage it, then S backs up and W (GAS)
      // brakes; W at a standstill goes back to drive. Not while you wait at a red light.
      const still = Math.abs(this.v) < 0.6;
      this.holdBrakeT = this.braking && still && this.gear > 0 && !this.waiting ? this.holdBrakeT + dt : 0;
      if (this.holdBrakeT > 1) {
        this.holdBrakeT = 0;
        this.shiftGear(-1);
      }
      if (this.gear < 0) {
        if (this.gas && still) this.shiftGear(1);
        else {
          const back = this.braking;
          this.braking = this.gas > 0;
          this.gas = back ? 1 : 0;
        }
      }
    }
    this.steering += (steerIn - this.steering) * Math.min(1, dt * 5);

    if (this.gear < 0) {
      // Reverse: slow, up to about 22 km/h.
      if (this.braking) this.v = Math.min(0, this.v + 17 * dt);
      else if (this.gas) this.v = Math.max(-6, this.v - 5 * dt);
      else this.v = Math.min(0, this.v + 1.5 * dt);
    } else if (this.braking) this.v = Math.max(0, this.v - 17 * dt);
    else if (this.gas) this.v += this.car.accel * Math.max(0, 1 - this.v / this.car.top) * dt;
    else this.v = Math.max(0, this.v - (0.8 + this.v * 0.012) * dt);

    // Steering moves you across the road faster at speed, up to a limit. Backing up, the nose swings the other way.
    const side = this.steering * Math.min(Math.abs(this.v), 24) * this.car.steer;
    this.x += side * dt;
    this.yaw = Math.sign(this.v || 1) * Math.atan2(side, Math.max(Math.abs(this.v), 3));
    this.distance += this.v * dt;
    // No backing up past the start of the road.
    if (this.distance < 0) {
      this.distance = 0;
      this.v = 0;
    }

    // Kerbs: the footpath on the left, the median on the right. Scraping them costs speed.
    const limit = ROAD_HALF - this.halfW - 0.15;
    if (Math.abs(this.x) > limit) {
      this.x = Math.sign(this.x) * limit;
      if (Math.abs(this.v) > 6) {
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
    const front = this.distance + this.halfLen;
    const red = this.redAhead(front, this.v, 1);
    const ped = this.pedAhead(this.x, 2.2, front - 1, front + 25) - front;
    const stop = Math.min(red, ped - 2);
    const mustStop = stop < 8 + (this.v * this.v) / 16;
    return { steer, gas: this.v < 26 && !tight && !mustStop, brake: (!!tight && tight.v < this.v) || (mustStop && this.v > Math.max(0, stop - 1) * 0.6) };
  }

  private spawn(z: number, oncoming: boolean) {
    // Highways: no autos, more trucks and buses.
    const kind = pick<VehicleKind>(
      this.mode === "highway" ? ["car", "car", "car", "taxi", "suv", "suv", "sports", "van", "truck", "truck", "bus"] : ["car", "car", "car", "taxi", "taxi", "auto", "auto", "suv", "sports", "van", "truck", "bus"],
    );
    const lane = oncoming ? Math.floor(Math.random() * 2) : Math.floor(Math.random() * LANES);
    const x = oncoming ? ONCOMING_X[lane] : laneX(lane);
    const len = VEHICLES[kind].len;
    // Leave room: no spawning on top of another vehicle in the same lane.
    if (this.traffic.some((c) => c.oncoming === oncoming && Math.abs(c.x - x) < 2 && Math.abs(c.z - z) < len + 10)) return;
    const big = kind === "bus" || kind === "truck";
    const f = this.rules.fast;
    const want = (oncoming ? rand(14, 22) : big ? rand(10, 15) : kind === "auto" ? rand(9, 13) : kind === "sports" ? rand(20, 27) : rand(13, 22)) * f;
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
        // Oncoming: queue behind each other, stop at their red light and for people crossing.
        let want = c.want;
        for (const o of this.traffic) {
          if (o === c || !o.oncoming || Math.abs(o.x - c.x) > 1.5) continue;
          const gap = c.z - o.z - (len + VEHICLES[o.kind].len) / 2;
          if (gap > 0 && gap < 10 + c.v) want = Math.min(want, o.v - (gap < 5 ? 3 : 0));
        }
        const nose = this.distance + c.z - len / 2;
        const stop = Math.min(this.redAhead(nose, c.v, -1), nose - this.pedAhead(c.x, 2, nose - 14 - c.v, nose + 1) - 1.5);
        if (stop < 12 + c.v) want = Math.min(want, Math.max(0, stop - 1) * 0.7);
        c.v += Math.max(-9 * dt, Math.min(3 * dt, Math.max(0, want) - c.v));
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
      // Red lights and people on the zebra.
      const nose = this.distance + c.z + len / 2;
      const stop = Math.min(this.redAhead(nose, c.v, 1), this.pedAhead(c.x, 2, nose - 1, nose + 14 + c.v) - nose - 1.5);
      if (stop < 12 + c.v) gapV = Math.min(gapV, Math.max(0, stop - 1) * 0.7);
      const wantV = Math.max(0, gapV);
      c.v += Math.max(-9 * dt, Math.min(3 * dt, wantV - c.v));
      // Stuck behind something slow: think about changing lanes.
      if (!c.signal && wantV < c.want - 3 && c.v > 3 && Math.random() < dt * 0.6) this.startChange(c, c.lane + (Math.random() < 0.5 ? -1 : 1));
      else if (!c.signal && c.v > 3 && Math.random() < dt * 0.02) this.startChange(c, c.lane + (Math.random() < 0.5 ? -1 : 1));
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
    const busy = Math.min(16, this.rules.busy + Math.floor(this.distance / 1500));
    if (own < busy) this.spawn(rand(VIEW_DIST - 40, VIEW_DIST + 20), false);
    if (own < busy - 4 && this.v < 10) this.spawn(-55, false);
    if (this.traffic.length - own < 8) this.spawn(rand(VIEW_DIST - 30, VIEW_DIST + 30), true);
  }

  private collide() {
    if (this.invulnT > 0) return;
    for (const p of this.peds) {
      if (Math.abs(p.x - this.x) < this.halfW + 0.25 && Math.abs(p.d - this.distance) < this.halfLen + 0.25) {
        if (this.ghost) {
          this.peds = this.peds.filter((o) => o !== p);
          return;
        }
        this.v = 0;
        this.shake = 1;
        this.events.onSound?.("crash");
        this.end("ped");
        return;
      }
    }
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

  private end(reason: "crash" | "time" | "slow" | "ped") {
    this.crashReason = reason;
    this.status = "crashed";
    this.events.onCrash?.(reason);
  }
}
