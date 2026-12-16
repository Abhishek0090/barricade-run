import { FREE_LIFELINES, INVULN_TIME } from "../shared/constants";
import { hash } from "../shared/random";
import type { Action, ArcadeEvents, ArcadeGame } from "../shared/types";

import { collide, ISLAND, lineOfSight, type LootKind, MAP, rayBlocks } from "./world";

/** Drop Zone rules: a first-person last-one-standing match against 15 bots inside a shrinking zone. */

export const EYE = 1.6;
const RADIUS = 0.4;
const MAG = 30;
const FIRE_GAP = 0.1;
const RELOAD_TIME = 1.8;
const HEAL_TIME = 2.5;
const BODY_DAMAGE = 24;
const HEAD_DAMAGE = 60;
const BOT_DAMAGE = 6;
/** Seconds after landing before the bots notice you. */
const GRACE = 6;
const RANGE = 120;
const BOT_RANGE = 65;
const RUN = 5.6;
const AIM_SPEED = 2.8;
const GRAVITY = 15;
const BOT_COUNT = 15;
const MAX_ARMOR = 50;

const NAMES = ["Viper", "Ghost", "Blaze", "Cobra", "Nova", "Raptor", "Shadow", "Tiger", "Falcon", "Storm", "Rogue", "Bolt", "Echo", "Jackal", "Titan"];

/** Zone circles: wait, then shrink to radius r; damage per second outside. */
const PHASES = [
  { wait: 30, shrink: 25, r: 110, dmg: 2 },
  { wait: 25, shrink: 20, r: 70, dmg: 4 },
  { wait: 20, shrink: 18, r: 40, dmg: 7 },
  { wait: 16, shrink: 15, r: 20, dmg: 10 },
  { wait: 12, shrink: 12, r: 6, dmg: 16 },
];

export interface Fighter {
  id: number;
  name: string;
  player: boolean;
  x: number;
  y: number;
  z: number;
  vy: number;
  /** Facing: forward is (sin yaw, cos yaw); a larger yaw turns left. */
  yaw: number;
  pitch: number;
  hp: number;
  armor: number;
  alive: boolean;
  /** Seconds since death, for the fall and fade. */
  deadT: number;
  /** Walking speed this frame, for the run animation. */
  moving: number;
  phase: number;
  mag: number;
  reloadT: number;
  fireT: number;
  /** Seconds since the last shot, for muzzle flashes. */
  shotT: number;
  kills: number;
  invulnT: number;
  // Bot brain.
  target: Fighter | null;
  thinkT: number;
  reactT: number;
  burst: number;
  goalX: number;
  goalZ: number;
  strafe: number;
  skill: number;
  stuckT: number;
  lastX: number;
  lastZ: number;
}

export interface Tracer {
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  life: number;
  player: boolean;
}

export interface Loot {
  kind: LootKind;
  x: number;
  z: number;
  taken: boolean;
}

export interface FeedLine {
  text: string;
  t: number;
  mine: boolean;
}

function fighter(id: number, name: string, player: boolean, x: number, z: number, skill: number): Fighter {
  return {
    id,
    name,
    player,
    x,
    y: 0,
    z,
    vy: 0,
    yaw: Math.atan2(-x, -z),
    pitch: 0,
    hp: 100,
    armor: 0,
    alive: true,
    deadT: 0,
    moving: 0,
    phase: 0,
    mag: MAG,
    reloadT: 0,
    fireT: 0,
    shotT: 9,
    kills: 0,
    invulnT: 0,
    target: null,
    thinkT: 0,
    reactT: 0,
    burst: 0,
    goalX: 0,
    goalZ: 0,
    strafe: 1,
    skill,
    stuckT: 0,
    lastX: x,
    lastZ: z,
  };
}

export class ZoneGame implements ArcadeGame {
  status: "running" | "crashed" = "running";
  lifelines = FREE_LIFELINES;
  readonly chaseT = 0;
  time = 0;
  fighters: Fighter[] = [];
  player: Fighter;
  loot: Loot[] = MAP.loot.map((l) => ({ ...l, taken: false }));
  tracers: Tracer[] = [];
  feed: FeedLine[] = [];
  reserve = 90;
  medkits = 1;
  healT = 0;
  aiming = false;
  /** 0..1 blend into aim-down-sights, for the camera and the gun. */
  aim = 0;
  /** Upward kick of the gun, recovers over time. */
  recoil = 0;
  /** Seconds left on the hit marker; headshot shows a red one. */
  hitMarkT = 0;
  hitHead = false;
  /** Red flash when hurt, and where the shot came from (yaw). */
  hurtT = 0;
  hurtYaw = 0;
  /** Place when the match ended for the player (1 = winner). */
  place = 0;
  banner = "";
  bannerT = 0;
  // Zone.
  phase = 0;
  phaseT = 0;
  zoneX = 0;
  zoneZ = 0;
  zoneR = 200;
  fromX = 0;
  fromZ = 0;
  fromR = 200;
  nextX = 0;
  nextZ = 0;
  nextR = PHASES[0].r;
  private firing = false;
  private moveX = 0;
  private moveY = 0;
  private rng = 1;

  constructor(
    private events: ArcadeEvents = {},
    readonly ghost = false,
  ) {
    this.rng = ghost ? 7 : Math.floor(Math.random() * 1000);
    const spot = () => this.freeSpot(0, 0, ISLAND - 15);
    const p = spot();
    this.player = fighter(0, "You", true, p.x, p.z, 1);
    this.player.invulnT = 3;
    this.fighters.push(this.player);
    for (let i = 0; i < BOT_COUNT; i++) {
      const s = spot();
      const b = fighter(i + 1, NAMES[i], false, s.x, s.z, 0.6 + this.rand() * 0.5);
      b.thinkT = this.rand() * 0.3;
      this.newGoal(b);
      this.fighters.push(b);
    }
    this.pickNextZone();
    if (ghost) this.player.skill = 1.1;
  }

  private rand() {
    return hash(this.rng++ * 3.17 + 0.5);
  }

  /** A random open spot inside a circle. */
  private freeSpot(cx: number, cz: number, r: number) {
    for (let i = 0; i < 60; i++) {
      const a = this.rand() * Math.PI * 2;
      const d = Math.sqrt(this.rand()) * r;
      const p = { x: cx + Math.cos(a) * d, z: cz + Math.sin(a) * d, y: 0 };
      if (Math.abs(p.x) > ISLAND - 4 || Math.abs(p.z) > ISLAND - 4) continue;
      if (!collide({ ...p }, RADIUS + 0.6)) return p;
    }
    return { x: cx, z: cz, y: 0 };
  }

  get alive() {
    return this.fighters.filter((f) => f.alive).length;
  }

  get kills() {
    return this.player.kills;
  }

  get score() {
    const placeBonus = this.place === 1 ? 2500 : this.place > 0 && this.place <= 5 ? 600 : 0;
    return this.player.kills * 100 + Math.floor(this.time) * 2 + placeBonus;
  }

  /** Results screen: kills first, then place. */
  get distance() {
    return this.player.kills;
  }

  get coins() {
    return this.place || this.alive;
  }

  get outside() {
    return Math.hypot(this.player.x - this.zoneX, this.player.z - this.zoneZ) > this.zoneR;
  }

  /** Seconds to the next zone change, and whether it is shrinking now. */
  get zoneClock() {
    const ph = PHASES[Math.min(this.phase, PHASES.length - 1)];
    if (this.phase >= PHASES.length) return { t: 0, shrinking: false, done: true };
    return this.phaseT < ph.wait ? { t: ph.wait - this.phaseT, shrinking: false, done: false } : { t: ph.wait + ph.shrink - this.phaseT, shrinking: true, done: false };
  }

  // ---- input -------------------------------------------------------------

  steer(x: number, y: number) {
    this.moveX = x;
    this.moveY = y;
  }

  look(yaw: number, pitch: number) {
    if (this.ghost || !this.player.alive) return;
    const k = this.aiming ? 0.55 : 1;
    this.player.yaw += yaw * k;
    this.player.pitch = Math.max(-1.3, Math.min(1.3, this.player.pitch + pitch * k));
  }

  input(action: Action) {
    if (this.status !== "running" || this.ghost) return;
    const p = this.player;
    if (action === "up" && p.y <= 0.001) {
      p.vy = 5.2;
      this.events.onSound?.("jump");
    } else if (action === "kick") this.startReload(p);
    else if (action === "grab") this.startHeal();
  }

  hold(action: Action, down: boolean) {
    if (action === "punch") this.firing = down;
    else if (action === "special") this.aiming = down;
  }

  revive() {
    if (this.lifelines <= 0) return false;
    this.lifelines--;
    const p = this.player;
    const s = this.freeSpot(this.zoneX, this.zoneZ, Math.max(4, Math.min(this.zoneR, this.nextR) - 3));
    Object.assign(p, { x: s.x, z: s.z, y: 0, vy: 0, hp: 100, alive: true, deadT: 0, invulnT: INVULN_TIME + 1, mag: MAG, reloadT: 0 });
    this.reserve = Math.max(this.reserve, 60);
    this.status = "running";
    this.say("REDEPLOYED", 1.5);
    return true;
  }

  private say(text: string, t = 1.8) {
    this.banner = text;
    this.bannerT = t;
  }

  private startReload(f: Fighter) {
    if (f.reloadT > 0 || f.mag >= MAG) return;
    if (f.player && this.reserve <= 0) return;
    f.reloadT = RELOAD_TIME;
    if (f.player) this.events.onSound?.("reload");
  }

  private startHeal() {
    if (this.medkits <= 0 || this.healT > 0 || this.player.hp >= 100) return;
    this.healT = HEAL_TIME;
    this.events.onSound?.("lifeline");
  }

  // ---- simulation --------------------------------------------------------

  update(dt: number) {
    if (this.status !== "running") return;
    this.time += dt;
    this.bannerT = Math.max(0, this.bannerT - dt);
    this.hitMarkT = Math.max(0, this.hitMarkT - dt);
    this.hurtT = Math.max(0, this.hurtT - dt);
    this.recoil = Math.max(0, this.recoil - dt * 0.25);
    this.aim += ((this.aiming && this.player.alive ? 1 : 0) - this.aim) * Math.min(1, dt * 12);
    for (const t of this.tracers) t.life -= dt;
    this.tracers = this.tracers.filter((t) => t.life > 0);
    for (const line of this.feed) line.t += dt;
    this.feed = this.feed.filter((l) => l.t < 6);

    this.updateZone(dt);
    for (const f of this.fighters) {
      if (!f.alive) {
        f.deadT += dt;
        continue;
      }
      f.shotT += dt;
      f.fireT = Math.max(0, f.fireT - dt);
      f.invulnT = Math.max(0, f.invulnT - dt);
      if (f.reloadT > 0) {
        f.reloadT -= dt;
        if (f.reloadT <= 0) this.finishReload(f);
      }
      if (f.player && !this.ghost) this.updatePlayer(f, dt);
      else this.updateBot(f, dt);
      // Gravity and the ground.
      f.vy -= GRAVITY * dt;
      f.y = Math.max(0, f.y + f.vy * dt);
      if (f.y === 0) f.vy = 0;
      collide(f, RADIUS);
      // Outside the zone hurts.
      if (Math.hypot(f.x - this.zoneX, f.z - this.zoneZ) > this.zoneR) {
        const dmg = PHASES[Math.min(this.phase, PHASES.length - 1)].dmg;
        this.damage(f, dmg * dt, null, false, true);
      }
    }
    this.checkEnd();
  }

  private updateZone(dt: number) {
    if (this.phase >= PHASES.length) return;
    this.phaseT += dt;
    const ph = PHASES[this.phase];
    if (this.phaseT < ph.wait) return;
    const k = Math.min(1, (this.phaseT - ph.wait) / ph.shrink);
    if (k > 0 && k < 0.02 && dt > 0 && !this.ghost && this.bannerT <= 0) this.say("ZONE SHRINKING", 2);
    this.zoneX = this.fromX + (this.nextX - this.fromX) * k;
    this.zoneZ = this.fromZ + (this.nextZ - this.fromZ) * k;
    this.zoneR = this.fromR + (this.nextR - this.fromR) * k;
    if (k >= 1) {
      this.phase++;
      this.phaseT = 0;
      if (this.phase < PHASES.length) this.pickNextZone();
    }
  }

  private pickNextZone() {
    this.fromX = this.zoneX;
    this.fromZ = this.zoneZ;
    this.fromR = this.zoneR;
    const r = PHASES[this.phase].r;
    const room = Math.max(0, Math.min(this.zoneR, 150) - r);
    const a = this.rand() * Math.PI * 2;
    const d = this.rand() * room * 0.8;
    const lim = ISLAND - r * 0.6;
    this.nextX = Math.max(-lim, Math.min(lim, this.zoneX + Math.cos(a) * d));
    this.nextZ = Math.max(-lim, Math.min(lim, this.zoneZ + Math.sin(a) * d));
    this.nextR = r;
    for (const f of this.fighters) if (!f.player) this.newGoal(f);
  }

  private updatePlayer(p: Fighter, dt: number) {
    if (this.healT > 0) {
      this.healT -= dt;
      if (this.healT <= 0) {
        this.medkits--;
        p.hp = 100;
        this.events.onSound?.("level");
      }
    }
    const speed = (this.aim > 0.5 ? AIM_SPEED : RUN) * (this.healT > 0 ? 0.4 : 1);
    const fwd = -this.moveY;
    const side = this.moveX;
    const len = Math.hypot(fwd, side);
    const k = len > 1 ? 1 / len : 1;
    const s = Math.sin(p.yaw);
    const c = Math.cos(p.yaw);
    // Right of the facing direction is (-cos yaw, sin yaw).
    p.x += (s * fwd - c * side) * k * speed * dt;
    p.z += (c * fwd + s * side) * k * speed * dt;
    p.moving = len > 0.1 ? speed : 0;
    p.phase += p.moving * dt * 2.2;
    if (this.firing) this.tryFire(p);
    if (p.mag === 0 && p.reloadT <= 0 && this.reserve > 0) this.startReload(p);
    this.pickUp(p);
  }

  private pickUp(p: Fighter) {
    for (const l of this.loot) {
      if (l.taken || Math.abs(l.x - p.x) > 1.4 || Math.abs(l.z - p.z) > 1.4) continue;
      if (l.kind === "armor" && p.armor >= MAX_ARMOR) continue;
      if (l.kind === "medkit" && this.medkits >= 3) continue;
      l.taken = true;
      if (l.kind === "ammo") this.reserve += 60;
      else if (l.kind === "medkit") this.medkits++;
      else p.armor = MAX_ARMOR;
      this.events.onSound?.("coin");
      this.say(l.kind === "ammo" ? "+60 AMMO" : l.kind === "medkit" ? "+1 MEDKIT" : "ARMOR ON", 1);
    }
  }

  private finishReload(f: Fighter) {
    if (!f.player) {
      f.mag = MAG;
      return;
    }
    const need = MAG - f.mag;
    const got = Math.min(need, this.reserve);
    this.reserve -= got;
    f.mag += got;
  }

  /** The player's rifle: hitscan with spread from movement, hip fire and recoil. */
  private tryFire(p: Fighter) {
    if (p.fireT > 0 || p.reloadT > 0 || this.healT > 0) return;
    if (p.mag <= 0) {
      p.fireT = 0.3;
      this.events.onSound?.("empty");
      return;
    }
    p.mag--;
    p.fireT = FIRE_GAP;
    p.shotT = 0;
    this.events.onSound?.("shot");
    const spread = (0.006 + (1 - this.aim) * 0.022 + (p.moving ? 0.012 : 0) + (p.y > 0 ? 0.03 : 0)) * (0.5 + Math.min(1, this.recoil * 6));
    const yaw = p.yaw + (this.rand() - 0.5) * spread * 2;
    const pitch = p.pitch + this.recoil * 0.4 + (this.rand() - 0.5) * spread * 2;
    this.recoil = Math.min(0.12, this.recoil + 0.012);
    p.pitch = Math.min(1.3, p.pitch + 0.006);
    this.shoot(p, yaw, pitch);
  }

  /** Fires one round from a fighter's eye along yaw / pitch, hitting the nearest block or body. */
  private shoot(from: Fighter, yaw: number, pitch: number) {
    const dx = Math.sin(yaw) * Math.cos(pitch);
    const dy = Math.sin(pitch);
    const dz = Math.cos(yaw) * Math.cos(pitch);
    const ox = from.x;
    const oy = from.y + EYE;
    const oz = from.z;
    let t = rayBlocks(ox, oy, oz, dx, dy, dz, RANGE);
    if (t === Infinity) t = dy < 0 ? Math.min(RANGE, -oy / dy) : RANGE;
    let victim: Fighter | null = null;
    let head = false;
    for (const f of this.fighters) {
      if (f === from || !f.alive) continue;
      const hit = hitBody(f, ox, oy, oz, dx, dy, dz, t);
      if (hit) {
        t = hit.t;
        victim = f;
        head = hit.head;
      }
    }
    // Tracer starts a little ahead and below the eye, at the muzzle.
    const mx = ox + dx * 0.8 - Math.cos(yaw) * (from.player ? 0.18 : 0);
    const mz = oz + dz * 0.8 + Math.sin(yaw) * (from.player ? 0.18 : 0);
    this.tracers.push({ ax: mx, ay: oy - 0.15, az: mz, bx: ox + dx * t, by: oy + dy * t, bz: oz + dz * t, life: 0.07, player: from.player });
    if (victim) {
      const botDamage = BOT_DAMAGE * (head ? 1.5 : 1) * (victim.player ? 1 : 0.35);
      this.damage(victim, from.player ? (head ? HEAD_DAMAGE : BODY_DAMAGE) : botDamage, from, head, false);
      if (from.player && !this.ghost) {
        this.hitMarkT = 0.18;
        this.hitHead = head;
        this.events.onSound?.(head ? "smash" : "hit");
      }
    }
  }

  private damage(f: Fighter, amount: number, by: Fighter | null, head: boolean, zone: boolean) {
    if (!f.alive || f.invulnT > 0) return;
    if (f.player && this.ghost) return;
    let dmg = amount;
    if (!zone && f.armor > 0) {
      const soak = Math.min(f.armor, dmg * 0.5);
      f.armor -= soak;
      dmg -= soak;
    }
    f.hp -= dmg;
    if (f.player && !zone) {
      this.hurtT = 0.5;
      if (by) this.hurtYaw = Math.atan2(by.x - f.x, by.z - f.z);
      this.events.onSound?.("hurt");
    }
    // Bots shot at turn to the shooter.
    if (!f.player && by && f.target !== by) {
      f.target = by;
      f.reactT = 0.3 + (1 - f.skill) * 0.5;
    }
    if (f.hp > 0) return;
    f.hp = 0;
    f.alive = false;
    f.deadT = 0;
    if (by) by.kills++;
    const text = zone ? `${f.name} was lost in the zone` : `${by?.name ?? "?"} ${head ? "headshot" : "eliminated"} ${f.name}`;
    this.feed.push({ text, t: 0, mine: !!by?.player || f.player });
    if (this.feed.length > 5) this.feed.shift();
    if (by?.player && !this.ghost) {
      this.say(`ELIMINATED ${f.name.toUpperCase()}`, 1.6);
      this.events.onSound?.("cheer");
    }
    // Their loot drops where they fell.
    if (!f.player) this.loot.push({ kind: this.rand() > 0.5 ? "ammo" : "medkit", x: f.x, z: f.z, taken: false });
    if (f.player) {
      this.firing = false;
      this.aiming = false;
      this.healT = 0;
    }
  }

  private checkEnd() {
    if (this.ghost) {
      // The title-screen demo starts a fresh match when one ends.
      if (this.alive <= 1) this.resetDemo();
      return;
    }
    const p = this.player;
    if (!p.alive) {
      this.place = this.alive + 1;
      this.status = "crashed";
      this.events.onCrash?.("eliminated");
      return;
    }
    if (this.alive === 1) {
      this.place = 1;
      this.lifelines = 0;
      this.status = "crashed";
      this.events.onSound?.("level");
      this.events.onCrash?.("winner");
    }
  }

  private resetDemo() {
    const fresh = new ZoneGame({}, true);
    Object.assign(this, { ...fresh, events: this.events });
  }

  // ---- bots --------------------------------------------------------------

  private newGoal(b: Fighter) {
    const s = this.freeSpot(this.nextX, this.nextZ, Math.max(4, this.nextR * 0.8));
    b.goalX = s.x;
    b.goalZ = s.z;
  }

  private updateBot(b: Fighter, dt: number) {
    b.thinkT -= dt;
    if (b.thinkT <= 0) {
      b.thinkT = 0.35;
      this.chooseTarget(b);
      // Stuck against something: pick somewhere else.
      if (Math.hypot(b.x - b.lastX, b.z - b.lastZ) < 0.3 && !b.target) {
        b.stuckT += 0.35;
        if (b.stuckT > 1.4) {
          this.newGoal(b);
          b.stuckT = 0;
        }
      } else b.stuckT = 0;
      b.lastX = b.x;
      b.lastZ = b.z;
      if (b.target) b.strafe = this.rand() > 0.85 ? -b.strafe : b.strafe;
    }

    let mx = 0;
    let mz = 0;
    const t = b.target;
    const inZone = Math.hypot(b.x - this.zoneX, b.z - this.zoneZ) < this.zoneR - 2;
    if (t && t.alive) {
      const dx = t.x - b.x;
      const dz = t.z - b.z;
      const dist = Math.hypot(dx, dz);
      const want = Math.atan2(dx, dz);
      b.yaw = turnTo(b.yaw, want, dt * 5 * b.skill);
      b.pitch = Math.atan2(t.y - b.y, dist);
      // Circle-strafe at a comfortable distance; close in if far.
      const sx = Math.cos(want) * b.strafe;
      const sz = -Math.sin(want) * b.strafe;
      const close = dist > 30 ? 0.7 : dist < 10 ? -0.5 : 0;
      mx = sx * 0.8 + (dx / dist) * close;
      mz = sz * 0.8 + (dz / dist) * close;
      if (!inZone) {
        mx = (this.zoneX - b.x) / 10;
        mz = (this.zoneZ - b.z) / 10;
      }
      b.reactT -= dt;
      if (b.reactT <= 0) this.botFire(b, t, dist);
    } else {
      const dx = b.goalX - b.x;
      const dz = b.goalZ - b.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 2) {
        if (this.rand() < dt * 0.6) this.newGoal(b);
      } else {
        mx = dx / dist;
        mz = dz / dist;
        b.yaw = turnTo(b.yaw, Math.atan2(dx, dz), dt * 4);
      }
      b.pitch *= 0.9;
    }
    const len = Math.hypot(mx, mz);
    const speed = (t ? 4 : 4.8) * Math.min(1, len);
    if (len > 0.05) {
      b.x += (mx / len) * speed * dt;
      b.z += (mz / len) * speed * dt;
    }
    b.moving = len > 0.05 ? speed : 0;
    b.phase += b.moving * dt * 2.2;
  }

  /** Nearest enemy in sight and in range; the player counts as a little nearer so the bots come for you. */
  private chooseTarget(b: Fighter) {
    let best: Fighter | null = null;
    let bestD = BOT_RANGE;
    for (const f of this.fighters) {
      if (f === b || !f.alive) continue;
      if (f.player && this.time < GRACE) continue;
      let d = Math.hypot(f.x - b.x, f.z - b.z);
      // Bots go for the player from further away than for each other, so the match lasts.
      d *= f.player ? 0.75 : 2.2;
      if (d >= bestD) continue;
      if (!lineOfSight(b.x, b.y + EYE, b.z, f.x, f.y + EYE - 0.2, f.z)) continue;
      best = f;
      bestD = d;
    }
    if (best !== b.target) {
      b.target = best;
      b.reactT = 0.45 + (1 - b.skill) * 0.9 + this.rand() * 0.3;
      b.burst = 0;
    }
  }

  /** Bots fire short bursts; each round hits by chance (range, the target moving, skill). */
  private botFire(b: Fighter, t: Fighter, dist: number) {
    if (b.fireT > 0 || b.reloadT > 0) return;
    if (b.mag <= 0) {
      b.reloadT = RELOAD_TIME + 0.4;
      return;
    }
    if (b.burst >= 4) {
      b.burst = 0;
      b.fireT = 0.7 + this.rand() * 0.8;
      return;
    }
    b.burst++;
    b.mag--;
    b.fireT = 0.13;
    b.shotT = 0;
    if (!this.ghost && dist < 45) this.events.onSound?.("shot");
    const chance = Math.max(0.05, 0.28 * b.skill * (1 - dist / 90) * (t.moving > 0 ? 0.7 : 1) * (t.y > 0 ? 0.6 : 1));
    const aimYaw = Math.atan2(t.x - b.x, t.z - b.z);
    const aimPitch = Math.atan2(t.y + 1.2 - (b.y + EYE), dist);
    if (this.rand() < chance) this.shoot(b, aimYaw, aimPitch);
    else this.shoot(b, aimYaw + (this.rand() - 0.5) * 0.12, aimPitch + (this.rand() - 0.3) * 0.08);
  }
}

function turnTo(from: number, to: number, step: number) {
  let d = to - from;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return from + Math.max(-step, Math.min(step, d));
}

/** Ray against a standing fighter: a sphere for the head and an upright cylinder for the body. */
function hitBody(f: Fighter, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxT: number) {
  let best: { t: number; head: boolean } | null = null;
  // Head.
  const hx = f.x - ox;
  const hy = f.y + 1.68 - oy;
  const hz = f.z - oz;
  const along = hx * dx + hy * dy + hz * dz;
  if (along > 0 && along < maxT) {
    const d2 = hx * hx + hy * hy + hz * hz - along * along;
    if (d2 < 0.22 * 0.22) best = { t: along - Math.sqrt(0.22 * 0.22 - d2), head: true };
  }
  // Body: cylinder radius 0.36 from the feet to the neck, in the ground plane.
  const r = 0.36;
  const px = ox - f.x;
  const pz = oz - f.z;
  const a = dx * dx + dz * dz;
  if (a > 1e-9) {
    const bq = 2 * (px * dx + pz * dz);
    const c = px * px + pz * pz - r * r;
    const disc = bq * bq - 4 * a * c;
    if (disc >= 0) {
      const t = (-bq - Math.sqrt(disc)) / (2 * a);
      const y = oy + dy * t;
      if (t > 0 && t < (best?.t ?? maxT) && y > f.y && y < f.y + 1.48) best = { t, head: false };
    }
  }
  return best;
}
