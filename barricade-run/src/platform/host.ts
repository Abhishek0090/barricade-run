/**
 * The page the game runs in: the normal website, a YouTube Playables bundle, or a CrazyGames build.
 * The game shell talks only to this file; each platform's SDK rules live here.
 *
 * YouTube Playables (developers.google.com/youtube/gaming/playables):
 * - progress is saved only through ytgame.game.saveData, after loadData has finished;
 * - pause and resume come from ytgame.system.onPause / onResume, never the Page Visibility API;
 * - audio follows ytgame.system.isAudioEnabled / onAudioEnabledChange;
 * - firstFrameReady once something is on screen, gameReady once the title screen is interactive;
 * - the best score is reported with ytgame.engagement.sendScore.
 *
 * CrazyGames HTML5 SDK v3 (docs.crazygames.com/sdk/html5-v3):
 * - await SDK.init() before anything else; loadingStart / loadingStop around loading;
 * - gameplayStart when the player is actually playing, gameplayStop on menus, pauses and game over;
 * - progress through the data module (SDK.data, localStorage-shaped), not local saves;
 * - ads through SDK.ad.requestAd("midgame" | "rewarded", { adStarted, adFinished, adError });
 * - happytime() on a moment of joy (a new best score).
 *
 * On the website every function here is a no-op or falls back to the browser.
 */

interface YtGame {
  IN_PLAYABLES_ENV?: boolean;
  game: {
    firstFrameReady(): void;
    gameReady(): void;
    loadData(): Promise<string>;
    saveData(data: string): Promise<void>;
  };
  system: {
    isAudioEnabled(): boolean;
    onAudioEnabledChange(cb: (enabled: boolean) => void): () => void;
    onPause(cb: () => void): () => void;
    onResume(cb: () => void): () => void;
  };
  engagement: {
    sendScore(score: { value: number }): Promise<void>;
  };
  /** Present when monetization is on in the Playables Developer Portal. */
  ads?: {
    requestInterstitialAd(): Promise<void>;
    requestRewardedAd(rewardId: string): Promise<boolean>;
  };
}

interface CgAdCallbacks {
  adStarted?: () => void;
  adFinished?: () => void;
  adError?: (error: unknown) => void;
}

interface CgSdk {
  init(): Promise<void>;
  /** "crazygames" on the site, "local" when testing on localhost, "disabled" elsewhere. */
  environment?: string;
  game: {
    loadingStart?(): void;
    loadingStop?(): void;
    gameplayStart(): void;
    gameplayStop(): void;
    happytime?(): void;
  };
  ad: {
    requestAd(type: "midgame" | "rewarded", callbacks: CgAdCallbacks): void;
  };
  data?: {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
  };
}

declare global {
  var ytgame: YtGame | undefined;
  var CrazyGames: { SDK?: CgSdk } | undefined;
  /** Set by the bundle entries (scripts/build-playables.mjs) before anything else runs. */
  var __PLAYABLES_BUILD__: boolean | undefined;
  var __CRAZYGAMES_BUILD__: boolean | undefined;
}

/** True in the Playables bundle, even when testing it locally where the SDK is a no-op. */
export const PLAYABLES_BUILD = typeof globalThis !== "undefined" && globalThis.__PLAYABLES_BUILD__ === true;
/** True in the CrazyGames bundle. */
export const CRAZYGAMES_BUILD = typeof globalThis !== "undefined" && globalThis.__CRAZYGAMES_BUILD__ === true;
/** Built for a games platform: no links out, no install prompt. */
export const PLATFORM_BUILD = PLAYABLES_BUILD || CRAZYGAMES_BUILD;

/** The YouTube SDK, only when actually running inside YouTube. */
function yt(): YtGame | null {
  if (typeof globalThis === "undefined") return null;
  const g = globalThis.ytgame;
  return g && g.IN_PLAYABLES_ENV ? g : null;
}

/** The CrazyGames SDK, once initialised and not disabled. */
let cgReady = false;
function cg(): CgSdk | null {
  if (!CRAZYGAMES_BUILD || !cgReady) return null;
  const sdk = globalThis.CrazyGames?.SDK;
  return sdk && sdk.environment !== "disabled" ? sdk : null;
}

// ---- save data ------------------------------------------------------------------------------------
// YouTube: one JSON object of key -> number, loaded once at start and written as a whole.
// CrazyGames: the data module, read and written per key.

const cloud = new Map<string, number>();
let loaded = !yt() && !CRAZYGAMES_BUILD;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
const loadListeners = new Set<() => void>();

/** Starts the platform SDK and loads the save. Resolves at once on the website. */
export const saveLoaded: Promise<void> = (async () => {
  const sdk = yt();
  if (sdk) {
    try {
      const raw = await sdk.game.loadData();
      if (raw) {
        const data = JSON.parse(raw) as Record<string, unknown>;
        for (const [k, v] of Object.entries(data)) if (typeof v === "number" && Number.isFinite(v)) cloud.set(k, v);
      }
    } catch {
      // A failed or corrupt load starts a fresh save rather than crashing.
    }
  } else if (CRAZYGAMES_BUILD) {
    const c = globalThis.CrazyGames?.SDK;
    if (c) {
      try {
        // Never let a slow or blocked SDK keep the game from starting.
        await Promise.race([c.init(), new Promise((r) => setTimeout(r, 5000))]);
        cgReady = true;
        cg()?.game.loadingStart?.();
      } catch {
        // SDK failed to start: play without platform features.
      }
    }
  }
  loaded = true;
  loadListeners.forEach((l) => l());
})();

/** Whether stored numbers live in the platform save instead of localStorage. */
export const usesCloudSave = () => yt() !== null || !!cg()?.data;

export function cloudGet(key: string): number | undefined {
  const data = cg()?.data;
  if (data) {
    const raw = data.getItem(key);
    return raw === null ? undefined : Number(raw) || 0;
  }
  return cloud.get(key);
}

export function cloudSet(key: string, value: number) {
  const data = cg()?.data;
  if (data) {
    data.setItem(key, String(value));
    return;
  }
  cloud.set(key, value);
  scheduleSave();
}

export function onSaveLoaded(cb: () => void) {
  loadListeners.add(cb);
  return () => loadListeners.delete(cb);
}

function scheduleSave() {
  if (!loaded || saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    void flushSave();
  }, 300);
}

/** Writes the YouTube save now. saveData before loadData has finished would be rejected, so it waits. */
export async function flushSave() {
  const sdk = yt();
  if (!sdk || !loaded) return;
  try {
    await sdk.game.saveData(JSON.stringify(Object.fromEntries(cloud)));
  } catch {
    // Saving is best effort; the game keeps running.
  }
}

// ---- lifecycle -----------------------------------------------------------------------------------

let firstFrameSent = false;
let readySent = false;
let playing = false;

/** Call once the first frame (or a loading screen) is drawn. */
export function firstFrameReady() {
  if (firstFrameSent) return;
  firstFrameSent = true;
  yt()?.game.firstFrameReady();
}

/** Call once the title screen is interactive. Always after firstFrameReady. */
export function gameReady() {
  if (readySent) return;
  firstFrameReady();
  readySent = true;
  yt()?.game.gameReady();
  cg()?.game.loadingStop?.();
}

/** The player is (true) or is no longer (false) actively playing: menus, pauses and game over are false. */
export function setGameplay(active: boolean) {
  if (active === playing) return;
  playing = active;
  const c = cg();
  if (!c) return;
  if (active) c.game.gameplayStart();
  else c.game.gameplayStop();
}

/** Host pause / resume. On the website (and CrazyGames) the tab being hidden counts as a pause. */
export function onHostPause(onPause: () => void, onResume: () => void): () => void {
  const sdk = yt();
  if (sdk) {
    const a = sdk.system.onPause(() => {
      onPause();
      void flushSave();
    });
    const b = sdk.system.onResume(onResume);
    return () => {
      a();
      b();
    };
  }
  if (PLAYABLES_BUILD) return () => {};
  const onVis = () => (document.hidden ? onPause() : onResume());
  document.addEventListener("visibilitychange", onVis);
  return () => document.removeEventListener("visibilitychange", onVis);
}

// ---- audio ---------------------------------------------------------------------------------------

/** YouTube's mute / audio setting. Always true elsewhere. */
export function hostAudioEnabled() {
  const sdk = yt();
  return sdk ? sdk.system.isAudioEnabled() : true;
}

export function onHostAudioChange(cb: (enabled: boolean) => void): () => void {
  const sdk = yt();
  return sdk ? sdk.system.onAudioEnabledChange(cb) : () => {};
}

// ---- score ---------------------------------------------------------------------------------------

/** A new best score: YouTube's score display, CrazyGames' happytime. */
export function reportBest(score: number) {
  cg()?.game.happytime?.();
  const sdk = yt();
  if (!sdk) return;
  void sdk.engagement.sendScore({ value: Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Math.floor(score))) }).catch(() => {});
}

// ---- ads -------------------------------------------------------------------------------------------
//
// Rules on both platforms: a rewarded ad only after a clear player choice, never blocking progress
// (there is always a way to continue without it); interstitials only between screens, never during
// play. The shell silences the game while an ad runs. The website shows no ads.

/** Interstitials at most this often, and never on the first game over of a session. */
const INTERSTITIAL_GAP_MS = 90_000;
let lastInterstitial = 0;
let gameOvers = 0;

/** Whether this platform can show ads at all. */
export function rewardedAdsAvailable() {
  return !!yt()?.ads || !!cg();
}

function cgAd(type: "midgame" | "rewarded"): Promise<boolean> {
  const c = cg();
  if (!c) return Promise.resolve(false);
  return new Promise((resolve) => {
    try {
      c.ad.requestAd(type, {
        adFinished: () => resolve(true),
        adError: () => resolve(false),
      });
    } catch {
      resolve(false);
    }
  });
}

/** Shows a rewarded ad. Resolves true only if the player watched it to the end. */
export async function showRewardedAd(rewardId: string): Promise<boolean> {
  const ads = yt()?.ads;
  if (ads) {
    try {
      return await ads.requestRewardedAd(rewardId);
    } catch {
      return false;
    }
  }
  return cgAd("rewarded");
}

/** Call on game over. Shows an interstitial now and then; resolves when it is done (or skipped). */
export async function maybeShowInterstitial(): Promise<void> {
  gameOvers++;
  if (!rewardedAdsAvailable() || gameOvers < 2 || Date.now() - lastInterstitial < INTERSTITIAL_GAP_MS) return;
  lastInterstitial = Date.now();
  const ads = yt()?.ads;
  if (ads) {
    try {
      await ads.requestInterstitialAd();
    } catch {
      // No fill or not enabled: carry on.
    }
    return;
  }
  await cgAd("midgame");
}
