import { FONT } from "../shared/constants";
import type { Ctx, View } from "../shared/scene";

import type { ZoneGame } from "./engine";
import { ISLAND, MAP } from "./world";

/** Drop Zone HUD, and a top-down fallback for devices without WebGL. */

export function makeZoneView(w: number, h: number): View {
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
  ctx.fillStyle = "rgba(10, 12, 20, 0.5)";
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
}

function clock(t: number) {
  const s = Math.max(0, Math.ceil(t));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Island map with the zone and you. The map is drawn north-up with x mirrored, matching first-person left and right. */
function drawMap(ctx: Ctx, g: ZoneGame, x: number, y: number, size: number, everyone: boolean) {
  const k = size / (ISLAND * 2);
  const px = (wx: number) => x + (ISLAND - wx) * k;
  const py = (wz: number) => y + (ISLAND - wz) * k;
  ctx.fillStyle = "#4f7d36";
  ctx.fillRect(x, y, size, size);
  ctx.fillStyle = "rgba(60, 50, 40, 0.65)";
  for (const b of MAP.blocks) {
    if (b.kind === "tree") continue;
    ctx.fillRect(px(b.x + b.hx), py(b.z + b.hz), Math.max(1, b.hx * 2 * k), Math.max(1, b.hz * 2 * k));
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, size, size);
  ctx.clip();
  // Storm outside the circle.
  ctx.fillStyle = "rgba(255, 90, 54, 0.35)";
  ctx.beginPath();
  ctx.rect(x, y, size, size);
  ctx.arc(px(g.zoneX), py(g.zoneZ), g.zoneR * k, 0, Math.PI * 2, true);
  ctx.fill("evenodd");
  if (g.phase < 5) {
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(px(g.nextX), py(g.nextZ), g.nextR * k, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (everyone) {
    for (const f of g.fighters) {
      if (!f.alive || f.player) continue;
      ctx.fillStyle = "#ff4d4d";
      ctx.beginPath();
      ctx.arc(px(f.x), py(f.z), Math.max(2.5, 0.8 * k), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  const p = g.player;
  ctx.save();
  ctx.translate(px(p.x), py(p.z));
  ctx.rotate(Math.PI - p.yaw);
  ctx.fillStyle = "#ffcc00";
  ctx.strokeStyle = "#111";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, -7);
  ctx.lineTo(5, 5);
  ctx.lineTo(-5, 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = "rgba(255,255,255,0.5)";
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, size, size);
}

function bar(ctx: Ctx, x: number, y: number, w: number, h: number, value: number, color: string) {
  ctx.fillStyle = "rgba(255,255,255,0.15)";
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, value)), h);
}

export function drawZoneHud(ctx: Ctx, v: View, g: ZoneGame, t: number) {
  if (g.ghost) return;
  const p = g.player;
  const small = Math.min(v.w, v.h) < 520;
  const pad = small ? 10 : 16;
  const cx = v.w / 2;
  const cy = v.h / 2;

  // Hurt: red edges and an arrow towards the shooter.
  if (g.hurtT > 0) {
    const grad = ctx.createRadialGradient(cx, cy, Math.min(v.w, v.h) * 0.3, cx, cy, Math.max(v.w, v.h) * 0.7);
    grad.addColorStop(0, "rgba(200,0,0,0)");
    grad.addColorStop(1, `rgba(200,0,0,${g.hurtT * 0.7})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, v.w, v.h);
    const rel = g.hurtYaw - p.yaw;
    const r = Math.min(v.w, v.h) * 0.18;
    ctx.save();
    ctx.translate(cx - Math.sin(rel) * r, cy - Math.cos(rel) * r);
    ctx.rotate(-rel);
    ctx.fillStyle = `rgba(255,40,40,${g.hurtT * 1.6})`;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(11, 6);
    ctx.lineTo(-11, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Crosshair: opens up with movement, a dot when aiming.
  if (p.alive) {
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.lineWidth = 2;
    if (g.aim > 0.6) {
      ctx.beginPath();
      ctx.arc(cx, cy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const gap = 6 + (p.moving ? 8 : 0) + g.recoil * 120 + (p.y > 0 ? 10 : 0);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        ctx.beginPath();
        ctx.moveTo(cx + dx * gap, cy + dy * gap);
        ctx.lineTo(cx + dx * (gap + 8), cy + dy * (gap + 8));
        ctx.stroke();
      }
    }
    if (g.hitMarkT > 0) {
      ctx.strokeStyle = g.hitHead ? "#ff3344" : "#fff";
      ctx.lineWidth = 2.5;
      for (const [dx, dy] of [
        [1, 1],
        [-1, 1],
        [1, -1],
        [-1, -1],
      ]) {
        ctx.beginPath();
        ctx.moveTo(cx + dx * 6, cy + dy * 6);
        ctx.lineTo(cx + dx * 13, cy + dy * 13);
        ctx.stroke();
      }
    }
    if (p.reloadT > 0) text(ctx, "RELOADING", cx, cy + 34, small ? 12 : 14, "#fff");
    if (g.healT > 0) {
      text(ctx, "HEALING", cx, cy + 34, small ? 12 : 14, "#7dff9a");
      bar(ctx, cx - 50, cy + 46, 100, 5, 1 - g.healT / 2.5, "#7dff9a");
    }
  }

  // Alive, kills and the zone clock at the top.
  // Narrow screens: beside the map instead of centred, so the two don't overlap.
  const ms = small ? 104 : 150;
  const zc = g.zoneClock;
  const narrow = v.w < 640;
  const tw = narrow ? Math.max(150, v.w - (pad * 2 + ms + 8) - 64) : 280;
  const tx = narrow ? pad + ms + 8 + tw / 2 : cx;
  panel(ctx, tx - tw / 2, pad + 6, tw, small ? 50 : 58);
  text(ctx, `ALIVE ${g.alive}  •  KILLS ${g.kills}`, tx, pad + 6 + (small ? 17 : 20), small ? 14 : 18, "#fff");
  text(
    ctx,
    zc.done ? "Final circle" : zc.shrinking ? `Zone shrinking  ${clock(zc.t)}` : `Next zone in  ${clock(zc.t)}`,
    tx,
    pad + 6 + (small ? 37 : 42),
    small ? 11 : 13,
    zc.shrinking ? "#ff8a6a" : "rgba(255,255,255,0.8)",
  );

  // Map and kill feed, top left.
  drawMap(ctx, g, pad, pad + 6, ms, false);
  g.feed.forEach((line, i) => {
    ctx.globalAlpha = Math.min(1, (6 - line.t) * 1.5);
    text(ctx, line.text, pad, pad + ms + 22 + i * (small ? 15 : 18), small ? 11 : 13, line.mine ? "#ffcc00" : "#fff", "left");
  });
  ctx.globalAlpha = 1;

  // Health, armor, ammo and medkits along the bottom.
  // On narrow screens the bar sits bottom left, clear of the touch buttons on the right.
  const bw = narrow ? Math.max(200, v.w - pad - 170) : small ? 280 : 380;
  const by = v.h - pad - (small ? 52 : 60);
  const bx = narrow ? pad : cx - bw / 2;
  panel(ctx, bx, by, bw, small ? 52 : 60);
  const hpCol = p.hp > 60 ? "#7dff9a" : p.hp > 30 ? "#ffcc00" : "#ff3344";
  const barW = bw * 0.55;
  bar(ctx, bx + 12, by + (small ? 30 : 34), barW, small ? 10 : 12, p.hp / 100, hpCol);
  bar(ctx, bx + 12, by + (small ? 20 : 22), barW, 5, p.armor / 50, "#4d8dff");
  text(ctx, `${Math.ceil(p.hp)}`, bx + 12, by + (small ? 11 : 12), small ? 11 : 13, "#fff", "left");
  text(ctx, `${p.mag}`, bx + bw - (small ? 72 : 92), by + (small ? 26 : 30), small ? 26 : 32, p.mag <= 5 ? "#ff3344" : "#fff", "right", true);
  text(ctx, `/ ${g.reserve}`, bx + bw - (small ? 68 : 86), by + (small ? 30 : 34), small ? 12 : 14, "rgba(255,255,255,0.75)", "left");
  text(ctx, `+${g.medkits}`, bx + bw - 12, by + (small ? 14 : 16), small ? 12 : 14, "#7dff9a", "right");

  if (g.outside && p.alive && Math.floor(t * 3) % 2 === 0) {
    text(ctx, "OUTSIDE THE ZONE - GET IN!", cx, v.h * 0.26, small ? 17 : 24, "#ff5a36", "center", true);
  }
  if (g.bannerT > 0 && g.banner) {
    ctx.globalAlpha = Math.min(1, g.bannerT * 2);
    text(ctx, g.banner, cx + 2, v.h * 0.34 + 2, small ? 22 : 34, "rgba(0,0,0,0.5)", "center", true);
    text(ctx, g.banner, cx, v.h * 0.34, small ? 22 : 34, "#ffcc00", "center", true);
    ctx.globalAlpha = 1;
  }
}

/** Fallback without WebGL: the whole island from above, everyone on it, and the HUD. */
export function renderZone(ctx: Ctx, v: View, g: ZoneGame, t: number) {
  ctx.fillStyle = "#2b6f9e";
  ctx.fillRect(0, 0, v.w, v.h);
  const size = Math.min(v.w, v.h) * 0.92;
  drawMap(ctx, g, (v.w - size) / 2, (v.h - size) / 2, size, true);
  drawZoneHud(ctx, v, g, t);
}
