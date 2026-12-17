import type { ComponentType } from "react";

import type { storedNumber } from "@/lib/stored";

import type { Ctx, View } from "./scene";

export type Action = "left" | "right" | "up" | "down" | "punch" | "kick" | "grab" | "special";

export type Sound =
  | "coin"
  | "jump"
  | "crouch"
  | "lane"
  | "stumble"
  | "crash"
  | "lifeline"
  | "nitro"
  | "smash"
  | "brake"
  | "clank"
  | "horn"
  | "bell"
  | "chime"
  | "whistle"
  | "level"
  | "hit"
  | "cheer"
  | "shot"
  | "reload"
  | "empty"
  | "hurt"
  | "go"
  /** Indicator relay click. */
  | "tick";

/** One spoken line, e.g. a station announcement. lang is a BCP 47 tag like "hi-IN". */
export interface Speech {
  text: string;
  lang: string;
}

export interface ArcadeEvents {
  onSound?: (sound: Sound) => void;
  onCrash?: (reason: string) => void;
  /** Announcements, read out with the device's speech voices. */
  onSpeak?: (lines: Speech[]) => void;
  /**
   * A natural break the player chose to move on from (a duty or a day is over): on games platforms the shell
   * may show an ad here, with the game paused.
   */
  onBreak?: () => void;
}

/** One thing to buy in a game's in-run shop. */
export interface MenuItem {
  id: string;
  title: string;
  desc: string;
  price: number;
  /** "buy": can buy now; "poor": not enough money; "owned": done (or at its top level). */
  state: "buy" | "poor" | "owned";
  /** Small text such as "Level 1/3". */
  level?: string;
}

/** A shop or choice screen the game opens itself (between days, say). The game is frozen while it is open. */
export interface GameMenu {
  title: string;
  subtitle?: string;
  items: MenuItem[];
  buy(id: string): void;
  close(): void;
  closeLabel: string;
}

/** What the shared game shell needs from every game engine. */
export interface ArcadeGame {
  readonly status: "running" | "crashed";
  readonly score: number;
  readonly coins: number;
  readonly distance: number;
  /** Writable so a rewarded ad can grant one more. */
  lifelines: number;
  /** Seconds left in a police chase; 0 when nobody is chasing. */
  readonly chaseT: number;
  update(dt: number): void;
  input(action: Action): void;
  /** Spend a lifeline after a crash. Returns false when there is none to spend. */
  revive(): boolean;
  /** Analog movement for stick games, each axis -1..1. */
  steer?(x: number, y: number): void;
  /** Zoom the camera by a factor (above 1 = closer). */
  zoomBy?(factor: number): void;
  /** Turn the camera (360° look), in radians. */
  look?(yaw: number, pitch: number): void;
  /** Train rumble loudness, 0..1, polled every frame. */
  readonly rumble?: number;
  /** Car engine for racing games, polled every frame: throttle load and rpm, each 0..1. */
  readonly engine?: { load: number; rpm: number };
  /** An open shop or choice screen; the shell shows it and frees the mouse. */
  readonly menu?: GameMenu | null;
  /** A button or key held down (true) or let go (false), for actions that repeat while held (auto-fire, aim). */
  hold?(action: Action, down: boolean): void;
  /** A dashboard switch (see GameDef.dash) was pressed. */
  dash?(id: string): void;
  /** Whether a dashboard switch is on, for its button. */
  dashOn?(id: string): boolean;
}

/** Engine coordinates to screen pixels, for drawing 2D labels over a 3D scene. */
export type Project = (x: number, y: number, z: number) => { x: number; y: number; visible: boolean };

/** A WebGL scene that draws a game in real 3D. Loaded on demand so other games don't download it. */
export interface Scene3D<G extends ArcadeGame = ArcadeGame> {
  resize(w: number, h: number, pixelRatio: number): void;
  render(game: G, clock: number, dt: number): void;
  project: Project;
  dispose(): void;
}

export interface SetupChoice {
  id: string;
  label: string;
  /** One short line under the choices when it is picked. */
  note?: string;
}

/** One row of choices on a game's title screen; `pref` keeps the picked index. */
export interface SetupGroup {
  key: string;
  label: string;
  choices: SetupChoice[];
  pref: ReturnType<typeof storedNumber>;
}

export interface Meter {
  label: string;
  /** 0..1 */
  value: number;
  segments: number;
  active: boolean;
}

/**
 * Everything the shell needs to run one game: how to create and draw it, and the texts around it.
 * Methods (not arrow properties) so a GameDef<RunnerGame> is assignable to GameDef<ArcadeGame>.
 */
export interface GameDef<G extends ArcadeGame = ArcadeGame> {
  id: string;
  title: string;
  titleAccent: string;
  eyebrow: string;
  tagline: string;
  /** Short line on the hub card. */
  blurb: string;
  /** Main colour of the game's branding. */
  color: string;
  canvasLabel: string;
  chaseText: string;
  crashTitle: string;
  overTitle: string;
  crashText: Record<string, string>;
  notes: string[];
  keys: [keys: string[], text: string][];
  gestures: [gesture: string, text: string][];
  best: ReturnType<typeof storedNumber>;
  /** setup: the player's choices on the title screen (see `setup`), by group key. */
  create(events: ArcadeEvents, ghost: boolean, setup?: Record<string, string>): G;
  /** Choices on the title screen, such as mode and car. Each is remembered on the device. */
  setup?: SetupGroup[];
  makeView(w: number, h: number): View;
  render(ctx: Ctx, view: View, game: G, clock: number): void;
  meter?(game: G): Meter | null;
  /** "swipe" (default): lane games. "stick": free movement with keys or a drag joystick (Slam Night). "tap": the game handles taps itself (see `tap`). */
  control?: "swipe" | "stick" | "tap";
  /** Tap games: a tap or click at (x, y) in CSS pixels of the game view. */
  tap?(game: G, x: number, y: number, view: View): void;
  /** Extra keyboard keys while playing (KeyboardEvent.code). Return true when the key was used. */
  onKey?(game: G, code: string): boolean;
  /** Labels for the two numbers on the game-over screen (defaults: Distance, Coins). */
  resultLabels?: [string, string];
  /** Results that depend on the run (for games with several modes). Overrides resultLabels and resultUnit. */
  resultText?(game: G): { labels: [string, string]; unit: string };
  /** Unit after the first result number (default " m"). */
  resultUnit?: string;
  /** "minimal": the game draws its own HUD; the shell shows only the pause button. */
  hud?: "full" | "minimal";
  /** Real 3D renderer. When it loads, `render` is only used as a fallback and `overlay3d` draws the HUD on top. */
  scene3d?(canvas: HTMLCanvasElement): Promise<Scene3D<G>>;
  overlay3d?(ctx: Ctx, view: View, game: G, clock: number, project: Project): void;
  /** 360° camera: mouse drag, the right side of a touch screen, or Q / E turn the view. */
  look3d?: boolean;
  /** Camera zoom: mouse wheel, pinch, or the + / - keys call game.zoomBy. */
  zoomable?: boolean;
  /** "drive": on-screen steering arrows bottom left, pedals bottom right (driving sims). Default: a 2x2 pad. */
  pad?: "drive";
  /** First-person mouse aim: clicking the game locks the pointer, mouse moves call game.look, left button holds "punch", right button holds "special". */
  pointerLock?: boolean;
  /** false: no lifelines; the run ends at the first onCrash (races, matches). Default true. */
  revives?: boolean;
  /** On-screen action buttons (touch screens) and their keyboard keys (KeyboardEvent.code). */
  /** touch: false makes a keyboard-only binding with no on-screen button. */
  buttons?: { action: Action; label: string; keys: string[]; touch?: boolean }[];
  /** Dashboard switches (indicators, lights...): a row of small toggle buttons while playing, plus their keys. */
  dash?: DashSwitch[];
  /** Title-screen panel drawn in place of the setup chips (a garage, mission cards...). */
  titleUi?: ComponentType;
  /** Called once when a run ends; the returned line is shown on the results screen (coins earned...). */
  onFinish?(game: G): string | null;
}

export interface DashSwitch {
  id: string;
  label: string;
  /** Tooltip and accessible name. */
  title: string;
  keys: string[];
  /** Blinks while on (indicators, hazard). */
  blink?: boolean;
}
