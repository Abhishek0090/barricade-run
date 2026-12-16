import { FONT } from "../shared/constants";
import type { Ctx, View } from "../shared/scene";

import type { Project } from "../shared/types";

import { BACK_Z, type ChaiGame, COUNTER_Z, type Food, FOODS, STOVE_X } from "./engine";

/** Station Chaiwala HUD, first person: crosshair and prompt, what you hold, orders over heads, stove badges, money and rent. */

export function makeChaiView(w: number, h: number): View {
  return { w, h, cx: w / 2, focal: 0, horizon: 0, camH: 0, back: 1, near: 0, camX: 0, curve: 0, backdrop: null };
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

function text(ctx: Ctx, str: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = "center", italic = false) {
  ctx.font = `${italic ? "italic " : ""}900 ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function round(ctx: Ctx, b: Box, r: number, fill: string, stroke?: string, lw = 2) {
  ctx.beginPath();
  ctx.roundRect(b.x, b.y, b.w, b.h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

/** A small drawing of each dish, centred on (x, y), about s pixels across. */
export function drawFood(ctx: Ctx, food: Food, x: number, y: number, s: number) {
  ctx.save();
  ctx.translate(x, y);
  const k = s / 40;
  ctx.scale(k, k);
  ctx.lineWidth = 2;
  if (food === "chai") {
    // Cutting chai in a small glass.
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.beginPath();
    ctx.moveTo(-11, -14);
    ctx.lineTo(11, -14);
    ctx.lineTo(8, 15);
    ctx.lineTo(-8, 15);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#b5651d";
    ctx.beginPath();
    ctx.moveTo(-10, -6);
    ctx.lineTo(10, -6);
    ctx.lineTo(8, 14);
    ctx.lineTo(-8, 14);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    ctx.beginPath();
    ctx.moveTo(-3, -18);
    ctx.quadraticCurveTo(-7, -23, -2, -27);
    ctx.moveTo(4, -18);
    ctx.quadraticCurveTo(0, -23, 5, -27);
    ctx.stroke();
  } else if (food === "vadapav") {
    ctx.fillStyle = "#e0a55b";
    ctx.beginPath();
    ctx.ellipse(0, -5, 17, 10, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = "#3f8f3a";
    ctx.fillRect(-16, -5, 32, 3);
    ctx.fillStyle = "#c97a1e";
    ctx.beginPath();
    ctx.ellipse(0, 1, 15, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#e8b06a";
    ctx.beginPath();
    ctx.ellipse(0, 9, 17, 6, 0, 0, Math.PI);
    ctx.fill();
    ctx.fillRect(-17, 5, 34, 4);
  } else if (food === "maggi") {
    ctx.fillStyle = "#d62828";
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = "#f4d35e";
    ctx.beginPath();
    ctx.ellipse(0, 0, 17, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#e0b13a";
    for (let i = -12; i <= 12; i += 6) {
      ctx.beginPath();
      ctx.moveTo(i - 3, -3);
      ctx.quadraticCurveTo(i, 3, i + 3, -3);
      ctx.stroke();
    }
  } else if (food === "poha") {
    ctx.fillStyle = "#f1f1f1";
    ctx.beginPath();
    ctx.ellipse(0, 4, 19, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f2c230";
    ctx.beginPath();
    ctx.ellipse(0, 0, 14, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2f9e44";
    for (const [px, py] of [
      [-6, -2],
      [4, 1],
      [8, -3],
      [-2, 3],
    ])
      ctx.fillRect(px, py, 3, 2);
    ctx.fillStyle = "#7a4a1e";
    ctx.fillRect(0, -3, 2, 2);
    ctx.fillRect(-9, 2, 2, 2);
  } else if (food === "samosa") {
    ctx.fillStyle = "#f1f1f1";
    ctx.beginPath();
    ctx.ellipse(0, 8, 19, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const [dx, s2] of [
      [-6, 1],
      [7, 0.9],
    ] as const) {
      ctx.fillStyle = "#d9963a";
      ctx.beginPath();
      ctx.moveTo(dx, -12 * s2);
      ctx.lineTo(dx + 11 * s2, 7);
      ctx.lineTo(dx - 11 * s2, 7);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#b0702a";
      ctx.stroke();
    }
  } else if (food === "coffee") {
    // South Indian filter coffee: steel tumbler in a dabara.
    ctx.fillStyle = "#c9ccd1";
    ctx.beginPath();
    ctx.ellipse(0, 11, 16, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#dfe2e6";
    ctx.fillRect(-9, -12, 18, 22);
    ctx.fillStyle = "#c8a27a";
    ctx.beginPath();
    ctx.ellipse(0, -12, 9, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    ctx.beginPath();
    ctx.moveTo(-2, -17);
    ctx.quadraticCurveTo(-6, -22, -1, -26);
    ctx.stroke();
  } else if (food === "omelette") {
    ctx.fillStyle = "#e8c48a";
    ctx.fillRect(-16, -8, 32, 18);
    ctx.fillStyle = "#c48a4a";
    ctx.fillRect(-16, -8, 32, 3);
    ctx.fillStyle = "#f6d55c";
    ctx.beginPath();
    ctx.ellipse(0, 2, 14, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2f9e44";
    ctx.fillRect(-5, 0, 2, 2);
    ctx.fillRect(4, 2, 2, 2);
    ctx.fillStyle = "#c1121f";
    ctx.fillRect(0, -1, 2, 2);
  } else {
    // Idli and a vada on a steel plate.
    ctx.fillStyle = "#c9ccd1";
    ctx.beginPath();
    ctx.ellipse(0, 5, 20, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fbf8ef";
    ctx.beginPath();
    ctx.ellipse(-7, 0, 8, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#b8742a";
    ctx.beginPath();
    ctx.ellipse(8, 1, 8, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#c9ccd1";
    ctx.beginPath();
    ctx.ellipse(8, 0, 2.5, 1.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawChaiHud(ctx: Ctx, v: View, g: ChaiGame, clock: number, project: Project) {
  const small = Math.min(v.w, v.h) < 520;
  const pad = small ? 10 : 14;
  const cx = v.w / 2;
  const cy = v.h / 2;

  // Badges over the stoves: what each is doing.
  g.stations.forEach((st, i) => {
    const p = project(STOVE_X[i], 2.05, BACK_Z);
    if (!p.visible) return;
    if (!g.unlocked.has(st.food)) {
      // Locked stoves show a padlock until bought.
      text(ctx, "🔒", p.x, p.y, small ? 14 : 18, "#fff");
      return;
    }
    const r = small ? 15 : 19;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fillStyle = st.state === "ready" ? "rgba(47,191,91,0.92)" : st.state === "burnt" ? "rgba(40,40,40,0.92)" : st.state === "cooking" ? "rgba(255,140,40,0.9)" : "rgba(20,12,6,0.6)";
    ctx.fill();
    if (st.state === "cooking") {
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, st.t / g.cookTime(st.food)));
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    if (st.state === "ready") {
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, 1 - st.t / g.holdTime(st.food)));
      ctx.strokeStyle = st.t / g.holdTime(st.food) > 0.65 ? "#ff4d4d" : "#fff";
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.globalAlpha = st.state === "idle" ? 0.55 : 1;
    drawFood(ctx, st.food, p.x, p.y, r * 1.3);
    ctx.globalAlpha = 1;
    if (st.state === "ready") text(ctx, `×${st.portions}`, p.x + r + 4, p.y - r + 2, small ? 11 : 13, "#fff", "left");
    if (st.state === "burnt") text(ctx, "BURNT", p.x, p.y + r + 9, small ? 9 : 11, "#ff8a8a");
  });

  // Orders floating over the customers' heads.
  for (const c of g.customers) {
    if (c.state !== "waiting") continue;
    const p = project(c.x, 2.2, COUNTER_Z);
    if (!p.visible) continue;
    const n = c.order.length;
    const icon = small ? 26 : 32;
    const w = Math.max(small ? 66 : 80, n * (icon + 6) + 16);
    const h = small ? 52 : 62;
    const shake = c.nopeT > 0 ? Math.sin(clock * 60) * 4 : 0;
    const box = { x: p.x - w / 2 + shake, y: p.y - h, w, h };
    round(ctx, box, 10, "rgba(255, 250, 240, 0.94)", "rgba(0,0,0,0.25)");
    c.order.forEach((f, k) => {
      const ix = box.x + box.w / 2 + (k - (n - 1) / 2) * (icon + 6);
      ctx.globalAlpha = c.got[k] ? 0.35 : 1;
      drawFood(ctx, f, ix, box.y + h * 0.38, icon);
      ctx.globalAlpha = 1;
      if (c.got[k]) text(ctx, "✔", ix, box.y + h * 0.38, small ? 16 : 20, "#2fbf5b");
    });
    const secs = Math.max(0, Math.ceil(c.patience));
    text(ctx, `${secs}s`, box.x + box.w - 6, box.y + 9, small ? 10 : 11, secs <= 5 ? "#e63946" : "#5a4632", "right");
    const pr = Math.max(0, c.patience / c.maxPatience);
    ctx.fillStyle = "rgba(0,0,0,0.12)";
    ctx.fillRect(box.x + 8, box.y + h - 10, box.w - 16, 4);
    ctx.fillStyle = pr > 0.5 ? "#2fbf5b" : pr > 0.25 ? "#ffb703" : "#e63946";
    ctx.fillRect(box.x + 8, box.y + h - 10, (box.w - 16) * pr, 4);
  }

  if (g.ghost) return;

  // Crosshair, and what USE will do.
  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, g.aim ? 7 : 3, 0, Math.PI * 2);
  ctx.stroke();
  const prompt = g.prompt;
  if (prompt) {
    ctx.font = `900 ${small ? 13 : 15}px ${FONT}`;
    const w = ctx.measureText(prompt).width + 70;
    round(ctx, { x: cx - w / 2, y: cy + 22, w, h: small ? 28 : 32 }, 16, "rgba(20, 12, 6, 0.72)");
    text(ctx, g.aim ? "E" : "Q", cx - w / 2 + 18, cy + 22 + (small ? 14 : 16), small ? 12 : 14, "#ffd166");
    text(ctx, prompt, cx + 10, cy + 22 + (small ? 14 : 16), small ? 13 : 15, "#fff");
  }

  // What you are holding.
  if (g.held) {
    const f = FOODS[g.held.food];
    const label = g.held.kind === "raw" ? `${f.raw} (raw)` : f.name;
    const hw = small ? 170 : 220;
    const box = { x: pad, y: v.h - pad - (small ? 48 : 56), w: hw, h: small ? 48 : 56 };
    round(ctx, box, 12, "rgba(20, 12, 6, 0.72)");
    drawFood(ctx, g.held.food, box.x + 28, box.y + box.h / 2, small ? 30 : 36);
    text(ctx, "HOLDING", box.x + 54, box.y + (small ? 15 : 17), small ? 9 : 10, "rgba(255,255,255,0.6)", "left");
    text(ctx, label, box.x + 54, box.y + box.h - (small ? 15 : 18), small ? 12 : 14, g.held.kind === "raw" ? "#ffd166" : "#7dff9a", "left");
  }

  // Money and time on the first line; the day, rent and savings bar on the second.
  const tw = Math.min(v.w - pad * 2 - 60, 520);
  const top: Box = { x: pad, y: pad, w: tw, h: small ? 58 : 64 };
  round(ctx, top, 12, "rgba(20, 12, 6, 0.72)");
  const row1 = top.y + (small ? 18 : 20);
  text(ctx, `₹${g.money}`, top.x + 14, row1, small ? 19 : 23, "#ffd166", "left", true);
  const t = Math.ceil(g.timeLeft);
  text(ctx, `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`, top.x + top.w - 14, row1, small ? 17 : 21, t < 20 ? "#ff6b6b" : "#fff", "right", true);
  const prog = Math.min(1, g.money / g.rent);
  const row2 = top.y + top.h - (small ? 20 : 22);
  text(ctx, `Day ${g.day} • Rent ₹${g.rent} ${prog >= 1 ? "✔" : `• need ₹${g.rent - g.money}`}`, top.x + 14, row2, small ? 10 : 12, "#fff", "left");
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  ctx.fillRect(top.x + 14, top.y + top.h - 9, top.w - 28, 5);
  ctx.fillStyle = prog >= 1 ? "#7dff9a" : "#ffb703";
  ctx.fillRect(top.x + 14, top.y + top.h - 9, (top.w - 28) * prog, 5);

  g.popups.forEach((p, i) => {
    ctx.globalAlpha = Math.min(1, p.t * 2);
    const y = top.y + top.h + (small ? 22 : 28) + i * (small ? 22 : 26);
    text(ctx, p.text, cx + 2, y + 2, small ? 14 : 18, "rgba(0,0,0,0.5)", "center", true);
    text(ctx, p.text, cx, y, small ? 14 : 18, p.good ? "#ffd166" : "#ff6b6b", "center", true);
  });
  ctx.globalAlpha = 1;
  if (g.train === "standing") text(ctx, "🚆 TRAIN AT THE PLATFORM - RUSH!", cx, top.y + top.h + (small ? 96 : 110), small ? 12 : 15, "#ffd166", "center", true);
}

/** Fallback without WebGL: the stall from above, with the HUD. */
export function renderChai(ctx: Ctx, v: View, g: ChaiGame, clock: number) {
  ctx.fillStyle = "#c9c2b4";
  ctx.fillRect(0, 0, v.w, v.h);
  const k = Math.min(v.w / 12, v.h / 9);
  const sx = (x: number) => v.w / 2 + x * k;
  const sy = (z: number) => v.h * 0.45 + z * k;
  ctx.fillStyle = "#8a5a2b";
  ctx.fillRect(sx(-4.2), sy(BACK_Z - 0.5), 8.4 * k, 1.1 * k);
  ctx.fillRect(sx(-4.3), sy(1.25 - 0.35), 8.6 * k, 0.7 * k);
  ctx.fillStyle = "#ffcc00";
  ctx.beginPath();
  ctx.arc(sx(g.x), sy(g.z), 0.3 * k, 0, Math.PI * 2);
  ctx.fill();
  const flat: Project = (x, _y, z) => ({ x: sx(x), y: sy(z), visible: true });
  drawChaiHud(ctx, v, g, clock, flat);
}

