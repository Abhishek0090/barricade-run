import { useSyncExternalStore } from "react";

import { cloudGet, cloudSet, onSaveLoaded, usesCloudSave } from "@/platform/host";

/**
 * A number that components can subscribe to. Kept in localStorage on the website and in the
 * YouTube Playables save inside YouTube. Server render sees `fallback`.
 */
export function storedNumber(key: string, fallback = 0) {
  const listeners = new Set<() => void>();

  const get = () => {
    if (usesCloudSave()) return cloudGet(key) ?? fallback;
    try {
      const raw = window.localStorage.getItem(key);
      return raw === null ? fallback : Number(raw) || 0;
    } catch {
      return fallback;
    }
  };

  const set = (value: number) => {
    if (usesCloudSave()) cloudSet(key, value);
    else {
      try {
        window.localStorage.setItem(key, String(value));
      } catch {
        // Private mode or storage full: keep playing without saving.
      }
    }
    listeners.forEach((l) => l());
  };

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    window.addEventListener("storage", listener);
    const offLoad = onSaveLoaded(listener);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", listener);
      offLoad();
    };
  };

  const useValue = () => useSyncExternalStore(subscribe, get, () => fallback);

  return { get, set, useValue };
}

/** Barricade Run keeps its original key so best scores from older versions survive. */
export const bestScore = storedNumber("barricade-run:best");
export const driveBest = storedNumber("barricade-run:drive-best");
export const railBest = storedNumber("barricade-run:rail-best");
export const localBest = storedNumber("barricade-run:local-best");
export const dangalBest = storedNumber("barricade-run:dangal-best");
export const cityBest = storedNumber("barricade-run:city-best");
export const chaiBest = storedNumber("barricade-run:chai-best");
export const zoneBest = storedNumber("barricade-run:zone-best");
export const mutedPref = storedNumber("barricade-run:muted");
