/**
 * City Rush layout. Metres; +x is to the right, +z down the road. Traffic keeps left, as in India:
 * your three lanes, then a median on the right, then two oncoming lanes. Your car's centre is at z = 0.
 */

export const LANES = 3;
export const LANE_W = 3.3;
export const laneX = (lane: number) => (lane - (LANES - 1) / 2) * LANE_W;
/** Half width of your carriageway. */
export const ROAD_HALF = (LANES * LANE_W) / 2;
export const MEDIAN_IN = ROAD_HALF;
export const MEDIAN_OUT = ROAD_HALF + 2.2;
export const ONCOMING_X = [MEDIAN_OUT + LANE_W / 2, MEDIAN_OUT + LANE_W * 1.5];
export const FAR_EDGE = MEDIAN_OUT + LANE_W * 2;
export const WALK_W = 3.8;
export const VIEW_DIST = 220;

export const CAR_HALF_W = 0.9;
export const CAR_HALF_LEN = 2.15;
/** Top speed, m/s (about 190 km/h). */
export const TOP_SPEED = 53;

export const START_TIME = 60;
export const CHECKPOINT_EVERY = 1000;
export const NEAR_MISS_GAP = 0.9;

/** The cars in the garage. Size matters for squeezing through traffic and into parking bays. */
export interface CarSpec {
  id: string;
  name: string;
  color: string;
  /** Stripe or roof colour. */
  trim: string;
  w: number;
  len: number;
  /** Top speed, m/s. */
  top: number;
  accel: number;
  /** How fast steering moves you across the road. */
  steer: number;
  body: "hatch" | "sedan" | "suv" | "sports" | "taxi" | "coupe" | "super";
  /** Coins to buy it in the garage (0: yours from the start). */
  price: number;
  desc: string;
}

export const CARS: CarSpec[] = [
  { id: "hatch", name: "Hatchback", color: "#1f6fb2", trim: "#1f6fb2", w: 1.7, len: 3.8, top: 46, accel: 9.5, steer: 0.34, body: "hatch", price: 0, desc: "Small and nimble. Easy to park." },
  { id: "taxi", name: "Kaali-peeli", color: "#141417", trim: "#ffcc00", w: 1.7, len: 4.0, top: 44, accel: 8, steer: 0.33, body: "taxi", price: 300, desc: "The city's black-and-yellow cab." },
  { id: "sedan", name: "Sedan", color: "#c1121f", trim: "#c1121f", w: 1.8, len: 4.5, top: 52, accel: 8.5, steer: 0.3, body: "sedan", price: 600, desc: "Comfortable and quicker on the highway." },
  { id: "suv", name: "SUV", color: "#e9ecef", trim: "#343a40", w: 1.95, len: 4.8, top: 48, accel: 7.5, steer: 0.27, body: "suv", price: 900, desc: "Big and tall. Tight in parking bays." },
  { id: "rally", name: "Rally Hatch", color: "#ff7b00", trim: "#111111", w: 1.75, len: 3.9, top: 50, accel: 11, steer: 0.37, body: "hatch", price: 1400, desc: "Hot hatch: sharp steering, quick off the line." },
  { id: "ev", name: "Electric Sedan", color: "#f1f3f5", trim: "#2a9d8f", w: 1.85, len: 4.6, top: 52, accel: 12, steer: 0.31, body: "sedan", price: 1900, desc: "Executive saloon: silent, instant pull from any speed." },
  { id: "lux", name: "Luxury SUV", color: "#15171a", trim: "#c0c4c8", w: 2.0, len: 4.95, top: 56, accel: 9.5, steer: 0.29, body: "suv", price: 2600, desc: "Fast for its size. Park it with care." },
  { id: "sports", name: "Fastback S", color: "#ffb703", trim: "#111111", w: 1.85, len: 4.4, top: 62, accel: 11, steer: 0.32, body: "sports", price: 3400, desc: "Low and fast. Built for the Speed mission." },
  { id: "gt", name: "GT Coupe", color: "#d00000", trim: "#111111", w: 1.88, len: 4.5, top: 68, accel: 12.5, steer: 0.34, body: "coupe", price: 4800, desc: "Long-bonnet grand tourer: big top speed, sure footed." },
  { id: "hyper", name: "Hypercar", color: "#00b4d8", trim: "#03045e", w: 1.95, len: 4.6, top: 76, accel: 14, steer: 0.36, body: "super", price: 7500, desc: "Mid-engined wedge with a rear wing. The fastest car here." },
];

export const carById = (id: string | undefined) => CARS.find((c) => c.id === id) ?? CARS[0];

export type MissionId = "rush" | "highway" | "speed" | "park";

export const MISSIONS: { id: MissionId; name: string; desc: string }[] = [
  { id: "rush", name: "City Rush", desc: "Busy streets, traffic lights and people crossing. Beat the clock to each checkpoint." },
  { id: "highway", name: "Highway", desc: "Open highway, fast traffic, long stretches between checkpoints." },
  { id: "speed", name: "Speed", desc: "Never drop below the minimum speed. It rises every kilometre." },
  { id: "park", name: "Parking", desc: "Stop inside the green bay without touching anything." },
];

/** Camera angles, cycled with C. */
export const CAMS = ["COCKPIT", "HOOD", "CHASE", "FAR", "TOP"] as const;

/** Per-mission road rules for the driving missions. */
export const RULES = {
  rush: { startTime: START_TIME, every: CHECKPOINT_EVERY, bonus: (n: number) => Math.max(25, 45 - n * 3), busy: 9, fast: 1 },
  highway: { startTime: 80, every: 2000, bonus: (n: number) => Math.max(50, 75 - n * 4), busy: 7, fast: 1.45 },
  speed: { startTime: Infinity, every: 1000, bonus: () => 0, busy: 8, fast: 1.2 },
} as const;

/** Speed mission: the minimum speed for stage n (0-based), km/h. */
export const minSpeedKmh = (stage: number) => Math.min(130, 60 + stage * 10);

/**
 * City Rush junctions: a traffic light, a zebra crossing and a cross street every JUNCTION_EVERY metres. Their
 * centres are at JUNCTION_FIRST + k * JUNCTION_EVERY along the road. Your stop line is STOP_LINE metres before the
 * centre; the oncoming stop line the same distance after it. The zebra is ZEBRA_HALF either side of the centre.
 */
export const JUNCTION_FIRST = 300;
export const JUNCTION_EVERY = 420;
export const STOP_LINE = 4;
export const ZEBRA_HALF = 2;
/** Cross street half width (engine z), where buildings stop. */
export const CROSS_HALF = 6;
export const LIGHT_TIMES = { green: 12, amber: 3, red: 12 } as const;
const CYCLE = LIGHT_TIMES.green + LIGHT_TIMES.amber + LIGHT_TIMES.red;

export type Light = "green" | "amber" | "red";

export const junctionAt = (k: number) => JUNCTION_FIRST + k * JUNCTION_EVERY;

/** The first junction whose stop line is at or ahead of `d` (metres along the road). */
export const nextJunction = (d: number) => Math.max(0, Math.ceil((d + STOP_LINE - JUNCTION_FIRST) / JUNCTION_EVERY));

/** Light k shows at time t, and how long until it changes. Each junction runs on its own offset. */
export function lightAt(k: number, t: number): { light: Light; left: number; inRed: number } {
  const offset = (((k * 0.6180339) % 1) + 1) % 1;
  const p = (t + offset * CYCLE) % CYCLE;
  if (p < LIGHT_TIMES.green) return { light: "green", left: LIGHT_TIMES.green - p, inRed: -1 };
  if (p < LIGHT_TIMES.green + LIGHT_TIMES.amber) return { light: "amber", left: LIGHT_TIMES.green + LIGHT_TIMES.amber - p, inRed: -1 };
  return { light: "red", left: CYCLE - p, inRed: p - LIGHT_TIMES.green - LIGHT_TIMES.amber };
}
