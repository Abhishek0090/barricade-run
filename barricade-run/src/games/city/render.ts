import { FONT } from "../shared/constants";
import type { Ctx, View } from "../shared/scene";

import { FAR_EDGE, junctionAt, LANES, laneX, nextJunction, ROAD_HALF, ZEBRA_HALF } from "./constants";
import { type CityGame, type Dashboard, VEHICLES } from "./engine";
import type { ParkGame, Rect } from "./park";

/** City Rush HUD, and a top-down fallback for devices without WebGL. */

export function makeCityView(w: number, h: number): View {
  return { w, h, cx: w / 2, focal: 0, horizon: 0, camH: 0, back: 1, near: 0, camX: 0, curve: 0, backdrop: null };
}

function text(ctx: Ctx, str: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = "center", italic = false) {
  ctx.font = `${italic ? "italic " : ""}900 ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function panel(ctx: Ctx, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = "rgba(10, 12, 20, 0.55)";
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
}

/** Where the rear-view and wing mirrors sit on screen (CSS pixels, from the top left). Shared with the 3D scene. */
export function mirrorRects(w: number, h: number) {
  const small = Math.min(w, h) < 520;
  const pad = small ? 10 : 16;
  const narrow = w < 640;
  const rw = Math.round(Math.min(w * (narrow ? 0.46 : 0.25), 300));
  const rh = Math.round(rw * 0.27);
  // Under the timer (and, on phones, the speed readout under it).
  const ry = narrow ? pad + (small ? 66 : 80) + 8 + (small ? 52 : 64) + 10 : pad + (small ? 66 : 80) + 10;
  const sw = Math.round(Math.min(w * (narrow ? 0.22 : 0.14), 190));
  const sh = Math.round(sw * 0.62);
  const sy = Math.round(narrow ? h * 0.42 : h * (small ? 0.3 : 0.34));
  return [
    { kind: "rear" as const, x: Math.round(w / 2 - rw / 2), y: ry, w: rw, h: rh },
    { kind: "left" as const, x: pad, y: sy, w: sw, h: sh },
    { kind: "right" as const, x: w - pad - sw, y: sy, w: sw, h: sh },
  ];
}

/** Black housings round the mirrors the 3D scene has drawn. */
function mirrorFrames(ctx: Ctx, v: View) {
  ctx.lineWidth = 5;
  ctx.strokeStyle = "#111318";
  for (const r of mirrorRects(v.w, v.h)) {
    ctx.beginPath();
    ctx.roundRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4, r.kind === "rear" ? 10 : 14);
    ctx.stroke();
  }
}

/** Indicator arrows either side of a dashboard readout centred at (x, y). */
function arrows(ctx: Ctx, d: Dashboard, x: number, y: number, half: number, size: number) {
  for (const side of [-1, 1]) {
    const lit = side < 0 ? d.leftLit : d.rightLit;
    const set = side < 0 ? d.signal === -1 || d.hazard : d.signal === 1 || d.hazard;
    ctx.fillStyle = lit ? "#3cff6e" : set ? "rgba(60,255,110,0.35)" : "rgba(255,255,255,0.18)";
    const tip = x + side * half;
    ctx.beginPath();
    ctx.moveTo(tip, y);
    ctx.lineTo(tip - side * size, y - size * 0.7);
    ctx.lineTo(tip - side * size, y + size * 0.7);
    ctx.closePath();
    ctx.fill();
  }
}

const LAMPS = { red: "#ff3b30", amber: "#ffb000", green: "#2ee37a" } as const;

/** City Rush: the next traffic light, how far it is, and whether the clock is paused while you wait. */
function signalPanel(ctx: Ctx, g: CityGame, x: number, y: number, small: boolean, clock: number) {
  const s = g.signal;
  if (s.at > 220) return;
  const w = small ? 120 : 150;
  const h = small ? 48 : 56;
  panel(ctx, x, y, w, h);
  // A little three-lamp head.
  const hx = x + (small ? 10 : 12);
  const hw = small ? 16 : 18;
  ctx.fillStyle = "#0b0c10";
  ctx.beginPath();
  ctx.roundRect(hx, y + 5, hw, h - 10, 5);
  ctx.fill();
  const r = (h - 14) / 6 - 0.5;
  (["red", "amber", "green"] as const).forEach((l, i) => {
    ctx.fillStyle = l === s.light ? LAMPS[l] : "rgba(255,255,255,0.1)";
    ctx.beginPath();
    ctx.arc(hx + hw / 2, y + 7 + r + i * (2 * r + 1), r, 0, Math.PI * 2);
    ctx.fill();
  });
  const tx = hx + hw + 9;
  const dist = Math.max(0, Math.round(s.at));
  text(ctx, dist < 3 ? "AT THE LINE" : `SIGNAL ${dist} m`, tx, y + h * 0.3, small ? 11 : 13, "#fff", "left");
  const paused = g.waiting && Math.floor(clock * 2) % 2 === 0;
  const label = g.waiting ? (paused ? "CLOCK PAUSED" : `RED • ${Math.ceil(s.left)}s`) : s.light === "red" ? `STOP • ${Math.ceil(s.left)}s` : s.light === "amber" ? "SLOW DOWN" : "GO";
  text(ctx, label, tx, y + h * 0.7, small ? 10 : 12, g.waiting && paused ? "#7dff9a" : LAMPS[s.light], "left");
}

export function drawCityHud(ctx: Ctx, v: View, g: CityGame | ParkGame, clock: number) {
  if (g.mode === "park") {
    drawParkHud(ctx, v, g, clock);
    return;
  }
  if (g.ghost) return;
  if (g.cam === 0 && g.dashboard.mirrors) mirrorFrames(ctx, v);
  const small = Math.min(v.w, v.h) < 520;
  const pad = small ? 10 : 16;
  const cx = v.w / 2;

  // Timer, top centre: red and pulsing when it runs low.
  const tw = small ? 150 : 190;
  // Narrow screens: shift the timer right so it clears the distance panel.
  const narrow = v.w < 640;
  const tcx = narrow ? Math.max(cx, pad + (small ? 120 : 150) + 8 + tw / 2) : cx;
  panel(ctx, tcx - tw / 2, pad, tw, small ? 66 : 80);
  const toCp = Math.max(0, g.nextCheckpoint);
  let prog = 1 - toCp / g.rules.every;
  if (g.mode === "speed") {
    // Speed: the minimum, red when you are under it; the bar is your patience left.
    const under = g.kmh < g.minKmh;
    const pulse = under && Math.floor(clock * 4) % 2 === 0;
    text(ctx, "KEEP ABOVE", tcx, pad + (small ? 12 : 14), small ? 10 : 12, "rgba(255,255,255,0.75)");
    text(ctx, `${g.minKmh} km/h`, tcx, pad + (small ? 36 : 42), small ? 26 : 32, pulse ? "#ff3344" : under ? "#ffb703" : "#fff", "center", true);
    text(ctx, `Next +10 in ${Math.ceil(toCp)} m`, tcx, pad + (small ? 57 : 69), small ? 10 : 12, "#7dff9a");
    prog = g.speedMeter;
  } else {
    const low = g.timeLeft < 10;
    const pulse = low && Math.floor(clock * 4) % 2 === 0;
    text(ctx, g.mode === "highway" ? "HIGHWAY • TIME" : g.waiting ? "TIME • PAUSED" : "TIME", tcx, pad + (small ? 12 : 14), small ? 10 : 12, "rgba(255,255,255,0.75)");
    text(ctx, g.timeLeft.toFixed(1), tcx, pad + (small ? 36 : 42), small ? 30 : 38, pulse ? "#ff3344" : low ? "#ffb703" : "#fff", "center", true);
    text(ctx, `Checkpoint ${Math.ceil(toCp)} m`, tcx, pad + (small ? 57 : 69), small ? 10 : 12, "#7dff9a");
  }

  // Distance and near misses, top left.
  panel(ctx, pad, pad, small ? 120 : 150, small ? 56 : 64);
  text(ctx, `${(g.distance / 1000).toFixed(2)} km`, pad + 12, pad + (small ? 18 : 21), small ? 18 : 22, "#fff", "left", true);
  text(ctx, `Near misses ${g.nearMisses}`, pad + 12, pad + (small ? 40 : 46), small ? 11 : 13, "#ffcc00", "left");
  if (g.junctions) signalPanel(ctx, g, pad, pad + (small ? 56 : 64) + 8, small, clock);

  // Checkpoint progress (Speed: patience left) under the timer.
  ctx.fillStyle = "rgba(255,255,255,0.2)";
  ctx.fillRect(tcx - tw / 2 + 10, pad + (small ? 62 : 75), tw - 20, 3);
  ctx.fillStyle = g.mode === "speed" ? (g.speedMeter < 0.4 ? "#ff3344" : "#ffcc00") : "#7dff9a";
  ctx.fillRect(tcx - tw / 2 + 10, pad + (small ? 62 : 75), (tw - 20) * Math.max(0, Math.min(1, prog)), 3);

  // Speed: a big readout above the pedals' row, centred.
  // Narrow (phone) screens: under the timer, clear of the pedals; otherwise bottom centre.
  const sx = narrow ? tcx : v.w - pad - (small ? 52 : 66);
  const sy = narrow ? pad + (small ? 66 : 80) + 8 + (small ? 26 : 32) : v.h - pad - (small ? 26 : 32);
  panel(ctx, sx - (small ? 52 : 66), sy - (small ? 26 : 32), small ? 104 : 132, small ? 52 : 64);
  text(ctx, `${Math.round(Math.abs(g.kmh))}`, sx, sy - 3, small ? 26 : 34, g.gear < 0 ? "#ff9f1c" : "#fff", "center", true);
  text(ctx, g.gear < 0 ? `REVERSE  •  ${g.camName}` : `km/h  •  ${g.camName}`, sx, sy + (small ? 17 : 21), small ? 9 : 11, g.gear < 0 ? "#ff9f1c" : "rgba(255,255,255,0.7)");
  arrows(ctx, g.dashboard, sx, sy - 3, small ? 44 : 56, small ? 8 : 10);

  // Messages.
  g.popups.forEach((p, i) => {
    ctx.globalAlpha = Math.min(1, p.t * 2);
    text(ctx, p.text, cx + 2, v.h * 0.3 + i * (small ? 26 : 34) + 2, small ? 18 : 26, "rgba(0,0,0,0.5)", "center", true);
    text(ctx, p.text, cx, v.h * 0.3 + i * (small ? 26 : 34), small ? 18 : 26, p.text.startsWith("RED") ? "#ff4d4d" : p.text.startsWith("CHECK") || p.text.startsWith("INDIC") || p.text.startsWith("WAITED") ? "#7dff9a" : "#ffcc00", "center", true);
  });
  ctx.globalAlpha = 1;
  if (g.gear > 0 && g.v < 1 && g.time > 1.5 && g.time < 8) text(ctx, "Hold GAS (W / ↑) to drive", cx, v.h * 0.42, small ? 15 : 20, "#fff");
}

/** Parking HUD: level, timer, gear, speed, what to do, and how close you are to parked. */
function drawParkHud(ctx: Ctx, v: View, g: ParkGame, clock: number) {
  const small = Math.min(v.w, v.h) < 520;
  const pad = small ? 10 : 16;
  const cx = v.w / 2;
  const narrow = v.w < 640;
  if (g.cam === 0 && g.dashboard.mirrors) mirrorFrames(ctx, v);

  panel(ctx, pad, pad, small ? 130 : 170, small ? 56 : 64);
  text(ctx, `LEVEL ${g.level.n}`, pad + 12, pad + (small ? 18 : 21), small ? 18 : 22, "#fff", "left", true);
  text(ctx, `Parked ${g.parked}`, pad + 12, pad + (small ? 40 : 46), small ? 11 : 13, "#7dff9a", "left");

  const tw = small ? 130 : 170;
  const tcx = narrow ? Math.max(cx, pad + (small ? 130 : 170) + 8 + tw / 2) : cx;
  panel(ctx, tcx - tw / 2, pad, tw, small ? 56 : 64);
  const low = g.timeLeft < 8;
  text(ctx, "TIME", tcx, pad + (small ? 12 : 14), small ? 10 : 12, "rgba(255,255,255,0.75)");
  text(ctx, g.timeLeft.toFixed(1), tcx, pad + (small ? 36 : 42), small ? 26 : 32, low && Math.floor(clock * 4) % 2 === 0 ? "#ff3344" : low ? "#ffb703" : "#fff", "center", true);

  // Gear and speed: bottom right on desktop, under the timer on phones.
  const gx = narrow ? tcx : v.w - pad - (small ? 52 : 66);
  const gy = narrow ? pad + (small ? 56 : 64) + 8 + (small ? 26 : 32) : v.h - pad - (small ? 26 : 32);
  panel(ctx, gx - (small ? 52 : 66), gy - (small ? 26 : 32), small ? 104 : 132, small ? 52 : 64);
  text(ctx, g.gear === 1 ? "D" : "R", gx - (small ? 26 : 34), gy, small ? 28 : 36, g.gear === 1 ? "#7dff9a" : "#ff9f1c", "center", true);
  text(ctx, `${Math.round(g.kmh)}`, gx + (small ? 18 : 24), gy - 4, small ? 18 : 22, "#fff", "center", true);
  text(ctx, `km/h • ${g.camName}`, gx + (small ? 12 : 16), gy + (small ? 14 : 18), small ? 8 : 10, "rgba(255,255,255,0.7)");
  arrows(ctx, g.dashboard, gx, gy - 4, small ? 46 : 58, small ? 7 : 9);

  // Status: inside, lined up, hold still.
  const status = !g.inBay ? "Drive into the green bay" : !g.aligned ? "Straighten up" : Math.abs(g.v) > 0.25 ? "Stop inside the bay" : "Hold still...";
  const sy = narrow ? v.h * 0.62 : v.h - pad - (small ? 40 : 52);
  const sw = small ? 220 : 280;
  panel(ctx, cx - sw / 2, sy - (small ? 18 : 22), sw, small ? 36 : 44);
  text(ctx, status, cx, sy - (g.holdT > 0 ? 4 : 0), small ? 13 : 16, g.inBay && g.aligned ? "#7dff9a" : "#fff");
  if (g.holdT > 0) {
    ctx.fillStyle = "rgba(255,255,255,0.2)";
    ctx.fillRect(cx - sw / 2 + 14, sy + (small ? 9 : 11), sw - 28, 4);
    ctx.fillStyle = "#7dff9a";
    ctx.fillRect(cx - sw / 2 + 14, sy + (small ? 9 : 11), (sw - 28) * Math.min(1, g.holdT), 4);
  }

  g.popups.forEach((p, i) => {
    ctx.globalAlpha = Math.min(1, p.t * 2);
    const y = v.h * 0.32 + i * (small ? 24 : 32);
    text(ctx, p.text, cx + 2, y + 2, small ? 16 : 24, "rgba(0,0,0,0.5)", "center", true);
    text(ctx, p.text, cx, y, small ? 16 : 24, p.text.startsWith("PARKED") ? "#7dff9a" : "#ffcc00", "center", true);
  });
  ctx.globalAlpha = 1;
  if (g.time < 6 && !narrow) text(ctx, "W forward • S reverse • C camera", cx, v.h * 0.5, 15, "rgba(255,255,255,0.85)");
}

function rect(ctx: Ctx, r: Rect, sx: (x: number) => number, sy: (z: number) => number, k: number, fill: string, stroke?: string) {
  ctx.save();
  ctx.translate(sx(r.x), sy(r.z));
  ctx.rotate(r.h);
  ctx.fillStyle = fill;
  ctx.fillRect((-r.w / 2) * k, (-r.len / 2) * k, r.w * k, r.len * k);
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.strokeRect((-r.w / 2) * k, (-r.len / 2) * k, r.w * k, r.len * k);
  }
  ctx.restore();
}

/** Fallback without WebGL for parking: the car park from above. */
function renderPark(ctx: Ctx, v: View, g: ParkGame, clock: number) {
  ctx.fillStyle = "#45464b";
  ctx.fillRect(0, 0, v.w, v.h);
  const k = Math.min(v.w / 56, v.h / 76);
  const sx = (x: number) => v.w / 2 + x * k;
  const sy = (z: number) => v.h / 2 - (z - 26) * k;
  for (const b of g.level.bays) rect(ctx, b, sx, sy, k, "rgba(0,0,0,0)", "#f2f2f2");
  rect(ctx, g.level.target, sx, sy, k, "rgba(63,209,122,0.4)", "#3fd17a");
  for (const s of g.level.solids) rect(ctx, s, sx, sy, k, s.color);
  rect(ctx, g.body, sx, sy, k, g.car.color, "#fff");
  drawParkHud(ctx, v, g, clock);
}

/** Fallback without WebGL: the road from above, scrolling, with the traffic. */
export function renderCity(ctx: Ctx, v: View, g: CityGame | ParkGame, clock: number) {
  if (g.mode === "park") {
    renderPark(ctx, v, g, clock);
    return;
  }
  ctx.fillStyle = "#6b6457";
  ctx.fillRect(0, 0, v.w, v.h);
  const k = Math.min(v.w / (FAR_EDGE + ROAD_HALF + 6), 26);
  const ox = v.w / 2 - ((FAR_EDGE - ROAD_HALF) / 2) * k;
  const baseY = v.h * 0.75;
  const sx = (x: number) => ox + x * k;
  const sy = (z: number) => baseY - z * k;
  ctx.fillStyle = "#3a3b40";
  ctx.fillRect(sx(-ROAD_HALF), 0, ROAD_HALF * 2 * k, v.h);
  ctx.fillRect(sx(ROAD_HALF + 2.2), 0, (FAR_EDGE - ROAD_HALF - 2.2) * k, v.h);
  ctx.fillStyle = "#5f8f3e";
  ctx.fillRect(sx(ROAD_HALF), 0, 2.2 * k, v.h);
  ctx.fillStyle = "rgba(255,255,255,0.8)";
  const off = (g.distance * k) % (k * 12);
  for (let l = 1; l < LANES; l++) {
    const x = sx(laneX(l) - 1.65);
    for (let y = -k * 12 + off; y < v.h; y += k * 12) ctx.fillRect(x - 1, y, 2, k * 5);
  }
  if (g.junctions) {
    // Zebra crossings and the people on them.
    for (let j = nextJunction(g.distance - 30); junctionAt(j) - g.distance < v.h / k; j++) {
      const z = junctionAt(j) - g.distance;
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      for (let x = -ROAD_HALF; x < FAR_EDGE; x += 1.05) ctx.fillRect(sx(x + 0.25), sy(z + ZEBRA_HALF), 0.5 * k, ZEBRA_HALF * 2 * k);
    }
    ctx.fillStyle = "#ffd166";
    for (const p of g.peds) {
      ctx.beginPath();
      ctx.arc(sx(p.x), sy(p.d - g.distance), 0.35 * k, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (const c of g.traffic) {
    const s = VEHICLES[c.kind];
    ctx.fillStyle = c.color;
    ctx.fillRect(sx(c.x - s.w / 2), sy(c.z + s.len / 2), s.w * k, s.len * k);
  }
  ctx.fillStyle = "#1f6fb2";
  ctx.fillRect(sx(g.x - 0.9), sy(2.15), 1.8 * k, 4.3 * k);
  drawCityHud(ctx, v, g, clock);
}
