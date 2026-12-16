import { storedNumber } from "@/lib/stored";

import { CARS, type CarSpec, MISSIONS, type MissionId } from "./constants";

/** City Rush progress kept on the device: coins, cars bought, and the picks on the title screen. */

export const coinsPref = storedNumber("barricade-run:city-coins");
/** Bit i set: CARS[i] is bought. The first car is always yours. */
export const ownedPref = storedNumber("barricade-run:city-owned", 1);
export const carPref = storedNumber("barricade-run:city-car");
export const missionPref = storedNumber("barricade-run:city-mission");
export const nightPref = storedNumber("barricade-run:city-night");

export const owns = (i: number, mask = ownedPref.get()) => i === 0 || (mask & (1 << i)) !== 0;

/** The car you drive: the one picked in the garage, if you own it. */
export function selectedCar(): CarSpec {
  const i = Math.round(carPref.get());
  return CARS[i] && owns(i) ? CARS[i] : CARS[0];
}

export function selectedMission(): MissionId {
  return MISSIONS[Math.round(missionPref.get())]?.id ?? "rush";
}

/** Buys car i if you have the coins. True when bought. */
export function buyCar(i: number) {
  const car = CARS[i];
  if (!car || owns(i) || coinsPref.get() < car.price) return false;
  coinsPref.set(coinsPref.get() - car.price);
  ownedPref.set(ownedPref.get() | (1 << i));
  carPref.set(i);
  return true;
}

/** Adds a run's coins to the purse and returns the new total. */
export function addCoins(n: number) {
  const total = coinsPref.get() + Math.max(0, Math.floor(n));
  coinsPref.set(total);
  return total;
}
