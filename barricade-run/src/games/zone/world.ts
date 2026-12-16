import { hash } from "../shared/random";

/**
 * Drop Zone map: a square island with three small towns, cover and trees. Same axes as Three.js:
 * x and z on the ground, y up. Every solid thing is an axis-aligned box standing on the ground.
 */

/** Half the island's width; the beach and sea lie beyond. */
export const ISLAND = 150;

export type BlockKind = "house" | "crate" | "wall" | "rock" | "tree";

export interface Block {
  kind: BlockKind;
  x: number;
  z: number;
  hx: number;
  hz: number;
  /** Height of the top. */
  h: number;
  /** Look variation, 0..1. */
  seed: number;
}

export type LootKind = "ammo" | "medkit" | "armor";

export interface LootSpot {
  kind: LootKind;
  x: number;
  z: number;
}

const TOWNS: [number, number][] = [
  [-72, -58],
  [64, 46],
  [38, -96],
  [-60, 82],
];

function overlaps(list: Block[], b: Block, gap: number) {
  for (const o of list) {
    if (Math.abs(o.x - b.x) < o.hx + b.hx + gap && Math.abs(o.z - b.z) < o.hz + b.hz + gap) return true;
  }
  return false;
}

function buildMap() {
  const blocks: Block[] = [];
  const loot: LootSpot[] = [];
  let n = 1;
  const r = () => hash(n++ * 7.13);
  const tryAdd = (b: Block, gap: number) => {
    if (Math.abs(b.x) + b.hx > ISLAND - 6 || Math.abs(b.z) + b.hz > ISLAND - 6) return false;
    // Keep the middle of the island open: everyone can cross it.
    if (Math.hypot(b.x, b.z) < 14) return false;
    if (overlaps(blocks, b, gap)) return false;
    blocks.push(b);
    return true;
  };

  for (const [tx, tz] of TOWNS) {
    for (let i = 0; i < 7; i++) {
      const hx = 3.5 + r() * 2.5;
      const hz = 3.5 + r() * 2.5;
      const b: Block = { kind: "house", x: tx + (r() - 0.5) * 50, z: tz + (r() - 0.5) * 50, hx, hz, h: 4 + r() * 3.5, seed: r() };
      if (tryAdd(b, 5)) {
        // Loot by the door of most houses.
        const kinds: LootKind[] = ["ammo", "medkit", "armor", "ammo"];
        loot.push({ kind: kinds[Math.floor(r() * kinds.length)], x: b.x + (b.hx + 1.5) * (r() > 0.5 ? 1 : -1), z: b.z + (r() - 0.5) * b.hz });
      }
    }
    for (let i = 0; i < 6; i++) {
      tryAdd({ kind: "crate", x: tx + (r() - 0.5) * 60, z: tz + (r() - 0.5) * 60, hx: 0.75, hz: 0.75, h: 1.5, seed: r() }, 2);
    }
  }
  for (let i = 0; i < 70; i++) {
    const kind: BlockKind = i % 3 === 0 ? "wall" : i % 3 === 1 ? "crate" : "rock";
    const x = (r() * 2 - 1) * (ISLAND - 10);
    const z = (r() * 2 - 1) * (ISLAND - 10);
    if (kind === "wall") {
      const along = r() > 0.5;
      const len = 3 + r() * 4;
      tryAdd({ kind, x, z, hx: along ? len : 0.3, hz: along ? 0.3 : len, h: 1.8 + r() * 0.8, seed: r() }, 3);
    } else if (kind === "crate") {
      if (tryAdd({ kind, x, z, hx: 0.75, hz: 0.75, h: 1.5, seed: r() }, 2) && r() > 0.5) {
        tryAdd({ kind, x: x + 1.6, z: z + (r() - 0.5), hx: 0.75, hz: 0.75, h: 1.5, seed: r() }, 0);
      }
    } else {
      const s = 1.2 + r() * 1.8;
      tryAdd({ kind, x, z, hx: s, hz: s * (0.7 + r() * 0.5), h: s * 1.1, seed: r() }, 3);
    }
  }
  for (let i = 0; i < 160; i++) {
    tryAdd({ kind: "tree", x: (r() * 2 - 1) * (ISLAND - 8), z: (r() * 2 - 1) * (ISLAND - 8), hx: 0.35, hz: 0.35, h: 7, seed: r() }, 2.5);
  }
  for (let i = 0; i < 26; i++) {
    const x = (r() * 2 - 1) * (ISLAND - 12);
    const z = (r() * 2 - 1) * (ISLAND - 12);
    if (!blocks.some((b) => Math.abs(b.x - x) < b.hx + 1 && Math.abs(b.z - z) < b.hz + 1)) loot.push({ kind: i % 3 === 0 ? "medkit" : i % 3 === 1 ? "ammo" : "armor", x, z });
  }
  return { blocks, loot };
}

export const MAP = buildMap();

/** Pushes a circle out of every block it overlaps. Returns true if it touched any. */
export function collide(p: { x: number; z: number; y: number }, radius: number) {
  let hit = false;
  for (const b of MAP.blocks) {
    if (p.y >= b.h - 0.05) continue;
    const dx = p.x - b.x;
    const dz = p.z - b.z;
    if (Math.abs(dx) > b.hx + radius || Math.abs(dz) > b.hz + radius) continue;
    const cx = Math.max(-b.hx, Math.min(b.hx, dx));
    const cz = Math.max(-b.hz, Math.min(b.hz, dz));
    const ox = dx - cx;
    const oz = dz - cz;
    const d = Math.hypot(ox, oz);
    if (d >= radius) continue;
    hit = true;
    if (d > 1e-4) {
      p.x += (ox / d) * (radius - d);
      p.z += (oz / d) * (radius - d);
    } else {
      // Centre inside the box: leave by the nearest side.
      const px = b.hx - Math.abs(dx);
      const pz = b.hz - Math.abs(dz);
      if (px < pz) p.x = b.x + Math.sign(dx || 1) * (b.hx + radius);
      else p.z = b.z + Math.sign(dz || 1) * (b.hz + radius);
    }
  }
  const edge = ISLAND - 1;
  p.x = Math.max(-edge, Math.min(edge, p.x));
  p.z = Math.max(-edge, Math.min(edge, p.z));
  return hit;
}

/** Distance along a ray (unit direction) to the first block, or Infinity. */
export function rayBlocks(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxT: number) {
  let best = maxT;
  const minX = Math.min(ox, ox + dx * maxT);
  const maxX = Math.max(ox, ox + dx * maxT);
  const minZ = Math.min(oz, oz + dz * maxT);
  const maxZ = Math.max(oz, oz + dz * maxT);
  for (const b of MAP.blocks) {
    if (b.x + b.hx < minX || b.x - b.hx > maxX || b.z + b.hz < minZ || b.z - b.hz > maxZ) continue;
    let t0 = 0;
    let t1 = best;
    const axes: [number, number, number, number][] = [
      [ox, dx, b.x - b.hx, b.x + b.hx],
      [oy, dy, 0, b.h],
      [oz, dz, b.z - b.hz, b.z + b.hz],
    ];
    let miss = false;
    for (const [o, d, lo, hi] of axes) {
      if (Math.abs(d) < 1e-9) {
        if (o < lo || o > hi) {
          miss = true;
          break;
        }
        continue;
      }
      let a = (lo - o) / d;
      let c = (hi - o) / d;
      if (a > c) [a, c] = [c, a];
      t0 = Math.max(t0, a);
      t1 = Math.min(t1, c);
      if (t0 > t1) {
        miss = true;
        break;
      }
    }
    if (!miss && t0 < best) best = t0;
  }
  return best < maxT ? best : Infinity;
}

/** Clear line between two points (eye to eye). */
export function lineOfSight(ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-3) return true;
  return rayBlocks(ax, ay, az, dx / len, dy / len, dz / len, len) === Infinity;
}
