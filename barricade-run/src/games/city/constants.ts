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

/** The cars you can pick. Size matters for squeezing through traffic and into parking bays. */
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
  body: "hatch" | "sedan" | "suv" | "sports" | "taxi";
}

export const CARS: CarSpec[] = [
  { id: "hatch", name: "Hatchback", color: "#1f6fb2", trim: "#1f6fb2", w: 1.7, len: 3.8, top: 46, accel: 9.5, steer: 0.34, body: "hatch" },
  { id: "sedan", name: "Sedan", color: "#c1121f", trim: "#c1121f", w: 1.8, len: 4.5, top: 52, accel: 8.5, steer: 0.3, body: "sedan" },
  { id: "suv", name: "SUV", color: "#e9ecef", trim: "#343a40", w: 1.95, len: 4.8, top: 48, accel: 7.5, steer: 0.27, body: "suv" },
  { id: "sports", name: "Sports", color: "#ffb703", trim: "#111111", w: 1.85, len: 4.4, top: 62, accel: 11, steer: 0.32, body: "sports" },
  { id: "taxi", name: "Kaali-peeli", color: "#141417", trim: "#ffcc00", w: 1.7, len: 4.0, top: 44, accel: 8, steer: 0.33, body: "taxi" },
];

export const carById = (id: string | undefined) => CARS.find((c) => c.id === id) ?? CARS[0];
