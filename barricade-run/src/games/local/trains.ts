/**
 * Rail Yatra rolling stock: locomotives, coaches and ready-made rakes. Dimensions, masses, power and top speeds
 * are the real ones for the classes they are modelled on (Wikipedia, read Dec 2026); the 3D models are original.
 */

export type LocoId = "emu" | "wap7" | "wag9" | "wdm3a" | "t18";

export interface LocoSpec {
  id: LocoId;
  /** Class name as painted on the loco. */
  cls: string;
  name: string;
  desc: string;
  kind: "emu" | "electric" | "diesel" | "trainset";
  /** Tonnes. */
  mass: number;
  /** Power at the rail, kW. */
  power: number;
  /** Starting tractive effort, kN. */
  te: number;
  maxKmh: number;
  /** Length over couplers, metres. */
  len: number;
  liveries: { id: string; name: string }[];
}

export const LOCOS: Record<LocoId, LocoSpec> = {
  emu: {
    id: "emu",
    cls: "EMU",
    name: "Mumbai EMU",
    desc: "12-car suburban electric multiple unit. Motors under the coaches, cabs at both ends.",
    kind: "emu",
    mass: 0,
    power: 0,
    te: 0,
    maxKmh: 100,
    len: 240,
    liveries: [{ id: "cr", name: "Central line white & magenta" }],
  },
  wap7: {
    id: "wap7",
    cls: "WAP-7",
    name: "WAP-7 electric",
    desc: "25 kV AC passenger loco, 6,120 hp, Co-Co. The workhorse of India's express trains.",
    kind: "electric",
    mass: 123,
    power: 4560,
    te: 322,
    maxKmh: 140,
    len: 20.6,
    liveries: [
      { id: "red", name: "Red & cream" },
      { id: "blue", name: "Blue & white" },
    ],
  },
  wag9: {
    id: "wag9",
    cls: "WAG-9",
    name: "WAG-9 electric (freight)",
    desc: "25 kV AC freight loco, 6,120 hp, Co-Co: the same body as the WAP-7, geared for pulling power. Tops out at 100 km/h.",
    kind: "electric",
    mass: 123,
    power: 4500,
    te: 460,
    maxKmh: 100,
    len: 20.6,
    liveries: [
      { id: "blue", name: "Blue & cream" },
      { id: "red", name: "Red & cream" },
    ],
  },
  t18: {
    id: "t18",
    cls: "VANDE BHARAT",
    name: "Vande Bharat (Train 18)",
    desc: "16-car self-propelled semi-high-speed set (Train 18) with an aerodynamic nose at both ends, motors spread under the cars, 160 km/h. Built in Chennai (ICF).",
    kind: "trainset",
    mass: 430,
    power: 6400,
    te: 300,
    maxKmh: 160,
    len: 16 * 24,
    liveries: [
      { id: "white", name: "White & blue" },
      { id: "saffron", name: "Saffron & grey" },
    ],
  },
  wdm3a: {
    id: "wdm3a",
    cls: "WDM-3A",
    name: "WDM-3A diesel",
    desc: "Alco 16-cylinder diesel-electric, 3,100 hp, Co-Co. Long hood, short hood, walkways and handrails.",
    kind: "diesel",
    mass: 112.8,
    power: 2000,
    te: 270,
    maxKmh: 120,
    len: 17.1,
    liveries: [
      { id: "red", name: "Red & ivory" },
      { id: "blue", name: "Blue & cream" },
    ],
  },
};

export type CoachId = "eog" | "gs" | "sl" | "3a" | "pc" | "cc" | "bcn";

export interface CoachSpec {
  id: CoachId;
  /** Code on the coach side: S5, B2, C1... */
  code: string;
  name: string;
  ac: boolean;
  /** Seats or berths. */
  seats: number;
}

/** Coach types, in the order they are coupled behind the engine. */
export const COACHES: CoachSpec[] = [
  { id: "eog", code: "EOG", name: "Power car (generator + brake van)", ac: false, seats: 0 },
  { id: "gs", code: "GS", name: "General second class", ac: false, seats: 100 },
  { id: "sl", code: "S", name: "Sleeper", ac: false, seats: 80 },
  { id: "3a", code: "B", name: "AC 3-tier", ac: true, seats: 72 },
  { id: "pc", code: "PC", name: "Pantry car", ac: true, seats: 0 },
  { id: "cc", code: "C", name: "AC chair car", ac: true, seats: 78 },
  { id: "bcn", code: "BCN", name: "Covered wagon (freight)", ac: false, seats: 0 },
];

/** Covered freight wagon (BCNA type): 10.7 m over couplers, about 81 t loaded, 75 km/h. */
export const WAGON = { len: 10.7, mass: 81, maxKmh: 75 };

export const coachLen = (id: CoachId, family: CoachFamily) => (id === "bcn" ? WAGON.len : FAMILY[family].len);
export const coachMass = (id: CoachId, family: CoachFamily) => (id === "bcn" ? WAGON.mass : FAMILY[family].mass);

export const coachById = (id: CoachId) => COACHES.find((c) => c.id === id)!;

export type CoachFamily = "lhb" | "icf";

/** LHB (stainless steel, 23.54 m body, 24 m over couplers) and the older ICF (22.3 m over buffers). */
export const FAMILY = {
  lhb: { name: "LHB stainless steel", len: 24, mass: 40, maxKmh: 130 },
  icf: { name: "ICF classic", len: 22.3, mass: 47, maxKmh: 110 },
} as const;

/** Coach liveries: LHB red-grey (standard) and blue-grey (chair-car expresses); ICF blue. */
export type CoachLivery = "red" | "blue" | "icf";

export interface Rake {
  loco: LocoId;
  locoLivery: string;
  family: CoachFamily;
  livery: CoachLivery;
  coaches: CoachId[];
}

export interface RakePreset {
  id: string;
  name: string;
  desc: string;
  rake: Rake;
}

const many = (id: CoachId, n: number) => Array.from({ length: n }, () => id);

export const PRESETS: RakePreset[] = [
  {
    id: "superfast",
    name: "Superfast express",
    desc: "WAP-7 with 18 LHB coaches: general, sleeper, AC 3-tier and a pantry.",
    rake: { loco: "wap7", locoLivery: "red", family: "lhb", livery: "red", coaches: ["eog", ...many("gs", 2), ...many("sl", 7), "pc", ...many("3a", 6), "eog"] },
  },
  {
    id: "chair",
    name: "Chair car intercity",
    desc: "WAP-7 in blue with 12 blue-grey AC chair cars: a fast day train.",
    rake: { loco: "wap7", locoLivery: "blue", family: "lhb", livery: "blue", coaches: ["eog", ...many("cc", 10), "eog"] },
  },
  {
    id: "t18",
    name: "Vande Bharat",
    desc: "The 16-car semi-high-speed set (Train 18): white and blue, 160 km/h, no engine at all.",
    rake: { loco: "t18", locoLivery: "white", family: "lhb", livery: "red", coaches: [] },
  },
  {
    id: "freight",
    name: "Freight (WAG-9)",
    desc: "WAG-9 with 40 loaded covered wagons, about 3,400 tonnes. Slow, heavy, and hard to stop.",
    rake: { loco: "wag9", locoLivery: "blue", family: "lhb", livery: "red", coaches: Array.from({ length: 40 }, () => "bcn" as const) },
  },
  {
    id: "mail",
    name: "Classic mail (diesel)",
    desc: "WDM-3A diesel with 16 blue ICF coaches, as on the mail trains of the 2000s.",
    rake: { loco: "wdm3a", locoLivery: "blue", family: "icf", livery: "icf", coaches: ["eog", ...many("gs", 3), ...many("sl", 9), ...many("3a", 2), "eog"] },
  },
];

/** Longest rake a platform takes: a 24-coach train is about 600 m. */
export const MAX_COACHES = 22;
/** Freight: up to 50 wagons (about 550 m, the length of a loop line). */
export const MAX_WAGONS = 50;

/** The EMU and the train set carry no separate coaches. */
export const fixedSet = (r: Rake) => r.loco === "emu" || r.loco === "t18";

export const rakeMass = (r: Rake) => (r.loco === "emu" ? 0 : LOCOS[r.loco].mass + (fixedSet(r) ? 0 : r.coaches.reduce((m, id) => m + coachMass(id, r.family), 0)));

export const rakeLen = (r: Rake) => LOCOS[r.loco].len + (fixedSet(r) ? 0 : r.coaches.reduce((m, id) => m + coachLen(id, r.family), 0));

export const isFreight = (r: Rake) => !fixedSet(r) && r.coaches.length > 0 && r.coaches.every((c) => c === "bcn");

/** Top speed of the train: the slowest of the engine, the coaches and the wagons. */
export const rakeMaxKmh = (r: Rake) => {
  if (fixedSet(r)) return LOCOS[r.loco].maxKmh;
  let v = LOCOS[r.loco].maxKmh;
  for (const c of r.coaches) v = Math.min(v, c === "bcn" ? WAGON.maxKmh : FAMILY[r.family].maxKmh);
  return v;
};

/** Coach labels as painted on the sides, numbered per class: S1 S2 ... B1 B2 ... */
export function coachLabels(coaches: CoachId[]) {
  const n = new Map<string, number>();
  return coaches.map((id) => {
    const c = coachById(id);
    if (id === "eog" || id === "pc" || id === "gs" || id === "bcn") return c.code;
    const k = (n.get(c.code) ?? 0) + 1;
    n.set(c.code, k);
    return `${c.code}${k}`;
  });
}

/**
 * Sorts coaches into the usual order behind the engine: power car, general, sleeper, pantry, AC, power car.
 * Any wagons make it a freight train: wagons only.
 */
export function orderCoaches(counts: Partial<Record<CoachId, number>>): CoachId[] {
  if ((counts.bcn ?? 0) > 0) return many("bcn", Math.min(MAX_WAGONS, counts.bcn ?? 0));
  const eog = Math.min(2, counts.eog ?? 0);
  const out: CoachId[] = [];
  if (eog > 0) out.push("eog");
  out.push(...many("gs", counts.gs ?? 0), ...many("sl", counts.sl ?? 0));
  if ((counts.pc ?? 0) > 0) out.push("pc");
  out.push(...many("3a", counts["3a"] ?? 0), ...many("cc", counts.cc ?? 0));
  if (eog > 1) out.push("eog");
  return out.slice(0, MAX_COACHES);
}
