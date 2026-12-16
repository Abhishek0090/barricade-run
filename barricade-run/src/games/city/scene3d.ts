import * as THREE from "three";

import { cachedTexture, centreText, disposeTree, mat, mesh, type RigLook } from "../shared/rig3d";
import type { Scene3D } from "../shared/types";
import { buildRig, building3d, createWorld, lamp3d, Pool, type Rig, Repeater, ScrollStrip, setPose, toWorld } from "../shared/world3d";

import {
  type CarSpec,
  CROSS_HALF,
  FAR_EDGE,
  JUNCTION_EVERY,
  JUNCTION_FIRST,
  junctionAt,
  LANES,
  type Light,
  lightAt,
  MEDIAN_IN,
  MEDIAN_OUT,
  ROAD_HALF,
  STOP_LINE,
  VIEW_DIST,
  WALK_W,
  ZEBRA_HALF,
} from "./constants";
import { type CityGame, type Ped, type Vehicle, type VehicleKind, VEHICLES } from "./engine";
import type { Level, ParkGame, Rect } from "./park";
import { mirrorRects } from "./render";

/**
 * City Rush in 3D: a city avenue or an open highway, by day or by night, seen from five cameras. In the
 * driver's seat the rear-view and wing mirrors are extra renders of the scene into small viewports.
 */

/** Traffic headlights (brighter at night), their night glow, and street-lamp halos (night only). */
const HEAD = new THREE.MeshStandardMaterial({ color: 0xfff8e0, emissive: new THREE.Color(0xfff8e0), emissiveIntensity: 1.2, roughness: 0.2 });
const GLOW = new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
const HALO = new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false });

const WALK_L = -ROAD_HALF - WALK_W;
const WALK_R = FAR_EDGE + WALK_W;

type Body = VehicleKind | "hatch" | "sedan" | "coupe" | "super";

/**
 * Body shapes, from the side: heights in metres, positions along the car as a fraction of its length (+ is the
 * nose). base: underside; tail / nose: top of the back and front faces; belt: the waist line under the windows;
 * roof: roof height; rg / rr / rf / wb: rear-glass base, roof rear, roof front, windscreen base; axle: wheel
 * position from the centre; r: wheel radius.
 */
const SHAPES = {
  sedan: { base: 0.3, tail: 0.92, belt: 0.98, nose: 0.78, roof: 1.44, rg: -0.34, rr: -0.17, rf: 0.08, wb: 0.22, axle: 0.32, r: 0.33 },
  hatch: { base: 0.3, tail: 0.95, belt: 1.0, nose: 0.8, roof: 1.5, rg: -0.47, rr: -0.4, rf: 0.06, wb: 0.2, axle: 0.33, r: 0.32 },
  suv: { base: 0.42, tail: 1.12, belt: 1.18, nose: 1.02, roof: 1.86, rg: -0.47, rr: -0.42, rf: 0.1, wb: 0.24, axle: 0.32, r: 0.4 },
  sports: { base: 0.24, tail: 0.82, belt: 0.84, nose: 0.62, roof: 1.26, rg: -0.44, rr: -0.12, rf: 0.05, wb: 0.22, axle: 0.33, r: 0.35 },
  coupe: { base: 0.26, tail: 0.86, belt: 0.88, nose: 0.68, roof: 1.3, rg: -0.38, rr: -0.24, rf: -0.04, wb: 0.1, axle: 0.34, r: 0.36 },
  super: { base: 0.16, tail: 0.9, belt: 0.8, nose: 0.48, roof: 1.13, rg: -0.38, rr: -0.16, rf: 0.0, wb: 0.32, axle: 0.33, r: 0.36 },
} as const;
type Shape = keyof typeof SHAPES;

const RIM = mat("#c9ccd1", 0.25, 0.85);
const TYRE = mat("#141417", 0.85);
const TRIM_DARK = mat("#16171b", 0.5, 0.3);

/** A side profile extruded across the car, with rounded edges. Nose at -z, rear at +z, centred across x. */
function profile(points: [number, number][], width: number, bevel: number) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.05, width - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, steps: 1, curveSegments: 4 });
  geo.translate(0, 0, -(width - bevel * 2) / 2);
  geo.rotateY(Math.PI / 2);
  return geo;
}

/** A car of one of the body shapes: shaped body, glass cabin, two-tone roof, alloy wheels, slim lights. */
function carBody(shapeName: Shape, color: string, w: number, len: number, trim: string | undefined, own: boolean, extras: { taxi?: boolean; rack?: boolean }) {
  const s = SHAPES[shapeName];
  const g = new THREE.Group();
  const paint = mat(color, 0.28, 0.45);
  const glass = new THREE.MeshStandardMaterial({ color: 0x141c26, roughness: 0.08, metalness: 0.6 });
  const L = len;
  const h = L / 2;
  /** The rounded edges reach this far past the profile: lights and plates sit on that surface. */
  const face = h + 0.075;
  // Body below the windows.
  const lower = new THREE.Mesh(
    profile(
      [
        [-h, s.base + 0.04],
        [-h, s.tail - 0.06],
        [-h + 0.03 * L, s.tail],
        [s.rg * L, s.belt],
        [s.wb * L, s.belt],
        [h - 0.06 * L, s.nose],
        [h, s.nose - 0.1],
        [h, s.base + 0.1],
        [h - 0.04 * L, s.base],
        [-h + 0.04 * L, s.base],
      ],
      w,
      0.07,
    ),
    paint,
  );
  lower.castShadow = true;
  g.add(lower);
  // Glass cabin, then the roof on top of it (in the trim colour for two-tone cars).
  const cabin = new THREE.Mesh(
    profile(
      [
        [s.rg * L, s.belt - 0.02],
        [s.rr * L, s.roof],
        [s.rf * L, s.roof],
        [s.wb * L, s.belt - 0.02],
      ],
      w * 0.84,
      0.04,
    ),
    glass,
  );
  cabin.castShadow = true;
  g.add(cabin);
  const roofLen = (s.rf - s.rr) * L + 0.1;
  mesh(new THREE.BoxGeometry(w * 0.8, 0.05, roofLen), trim ? mat(trim, 0.3, 0.4) : paint, g, 0, s.roof + 0.01, -((s.rr + s.rf) / 2) * L);
  // Chrome-dark waist line and wing mirrors.
  mesh(new THREE.BoxGeometry(w + 0.012, 0.035, (s.wb - s.rg) * L), TRIM_DARK, g, 0, s.belt - 0.03, -((s.wb + s.rg) / 2) * L);
  for (const side of [-1, 1]) mesh(new THREE.BoxGeometry(0.1, 0.09, 0.16), paint, g, side * (w / 2 + 0.05), s.belt + 0.07, -s.wb * L + 0.12);
  // Air intake (big on the low cars) and a dark diffuser at the back.
  const low = shapeName === "super" || shapeName === "sports" || shapeName === "coupe";
  mesh(new THREE.BoxGeometry(w * (low ? 0.72 : 0.46), low ? 0.16 : 0.13, 0.05), TRIM_DARK, g, 0, s.base + (low ? 0.17 : 0.24), -face - 0.01);
  mesh(new THREE.BoxGeometry(w * 0.86, 0.12, 0.06), TRIM_DARK, g, 0, s.base + 0.09, face + 0.01);
  if (shapeName === "super") {
    // Side intakes behind the doors and a rear wing on posts.
    for (const side of [-1, 1]) mesh(new THREE.BoxGeometry(0.04, 0.2, 0.5), TRIM_DARK, g, side * (w / 2 + 0.005), s.belt - 0.22, 0.12 * L);
    for (const x of [-0.45, 0.45]) mesh(new THREE.BoxGeometry(0.06, 0.24, 0.1), TRIM_DARK, g, x, s.tail + 0.1, h - 0.22);
    mesh(new THREE.BoxGeometry(w * 0.95, 0.04, 0.34), trim ? mat(trim, 0.4) : TRIM_DARK, g, 0, s.tail + 0.23, h - 0.2);
  } else if (shapeName === "sports") {
    mesh(new THREE.BoxGeometry(w * 0.86, 0.05, 0.22), trim ? mat(trim, 0.4) : TRIM_DARK, g, 0, s.tail + 0.04, h - 0.14);
  }
  if (extras.rack) for (const x of [-w * 0.32, w * 0.32]) mesh(new THREE.BoxGeometry(0.05, 0.05, roofLen * 0.9), TRIM_DARK, g, x, s.roof + 0.08, -((s.rr + s.rf) / 2) * L);
  if (extras.taxi) {
    const sign = cachedTexture("city-taxi-sign", 64, 24, (c) => {
      c.fillStyle = "#fff6c4";
      c.fillRect(0, 0, 64, 24);
      centreText(c, "TAXI", 32, 13, 18, "#111", 60);
    });
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.18, 0.24), new THREE.MeshStandardMaterial({ map: sign, emissive: new THREE.Color(0x887722), emissiveIntensity: 0.4 }));
    t.position.set(0, s.roof + 0.12, -((s.rr + s.rf) / 2) * L);
    g.add(t);
  }
  // Alloy wheels: tyre, rim and hub.
  for (const side of [-1, 1]) {
    for (const z of [-s.axle * L, s.axle * L]) {
      const tyre = mesh(new THREE.CylinderGeometry(s.r, s.r, 0.26, 18), TYRE, g, side * (w / 2 - 0.1), s.r, z);
      tyre.rotation.z = Math.PI / 2;
      const rim = mesh(new THREE.CylinderGeometry(s.r * 0.64, s.r * 0.64, 0.27, 10), RIM, g, side * (w / 2 - 0.1), s.r, z);
      rim.rotation.z = Math.PI / 2;
      const hub = mesh(new THREE.CylinderGeometry(s.r * 0.18, s.r * 0.18, 0.28, 8), TRIM_DARK, g, side * (w / 2 - 0.1), s.r, z);
      hub.rotation.z = Math.PI / 2;
    }
  }
  // Slim LED lights. Your own headlights switch on and off; traffic shares one material.
  const tail = new THREE.MeshStandardMaterial({ color: 0x700d14, emissive: new THREE.Color(0xff2233), emissiveIntensity: 0.7 });
  const head = own ? HEAD.clone() : HEAD;
  const headY = s.nose - 0.15;
  const tailY = s.tail - 0.13;
  for (const side of [-1, 1]) {
    mesh(new THREE.BoxGeometry(0.42, 0.09, 0.04), tail, g, side * (w / 2 - 0.3), tailY, face + 0.01).name = "tail";
    mesh(new THREE.BoxGeometry(0.4, 0.08, 0.04), head, g, side * (w / 2 - 0.3), headY, -face - 0.01).name = "head";
    const indMat = new THREE.MeshStandardMaterial({ color: 0x5a3a00, emissive: new THREE.Color(0xffa000), emissiveIntensity: 0 });
    const name = side < 0 ? "indL" : "indR";
    mesh(new THREE.BoxGeometry(0.16, 0.07, 0.05), indMat, g, side * (w / 2 - 0.12), tailY - 0.13, face + 0.01).name = name;
    mesh(new THREE.BoxGeometry(0.14, 0.06, 0.05), indMat, g, side * (w / 2 - 0.12), headY - 0.12, -face - 0.01).name = name;
    if (!own) {
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), GLOW);
      glow.position.set(side * (w / 2 - 0.3), headY, -face - 0.25);
      g.add(glow);
    }
  }
  const plate = cachedTexture("city-plate", 120, 32, (c) => {
    c.fillStyle = "#f7f3e3";
    c.fillRect(0, 0, 120, 32);
    centreText(c, "MH 01 RX", 60, 17, 20, "#111", 112);
  });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.13), new THREE.MeshStandardMaterial({ map: plate }));
  p.position.set(0, s.base + 0.3, face + 0.04);
  g.add(p);
  return g;
}

/**
 * A vehicle with its rear at local +z (towards the camera) and its nose at -z. Origin at the centre on the ground.
 * `size` overrides the traffic size (your own car); `trim` is a roof or stripe colour.
 */
function vehicle3d(kind: Body, color: string, size?: { w: number; len: number }, trim?: string, own = false) {
  const { w, len } = size ?? (kind in VEHICLES ? VEHICLES[kind as VehicleKind] : VEHICLES.car);
  // Cars get shaped bodies; buses, trucks, vans and autos stay simple boxes.
  if (kind !== "bus" && kind !== "truck" && kind !== "van" && kind !== "auto") {
    const shape: Shape = kind === "car" || kind === "taxi" ? "sedan" : kind;
    return carBody(shape, color, w, len, trim, own, { taxi: kind === "taxi", rack: kind === "suv" && !own });
  }
  const g = new THREE.Group();
  const paint = mat(color, 0.3, 0.35);
  const glass = new THREE.MeshStandardMaterial({ color: 0x1a2533, roughness: 0.1, metalness: 0.5 });
  const dark = mat("#141417", 0.7);
  const tall = kind === "bus" || kind === "truck" || kind === "van";
  if (kind === "bus") {
    mesh(new THREE.BoxGeometry(w, 2.7, len), paint, g, 0, 1.75, 0);
    mesh(new THREE.BoxGeometry(w + 0.02, 0.9, len - 1), glass, g, 0, 2.3, 0);
    mesh(new THREE.BoxGeometry(w * 0.8, 0.8, 0.05), glass, g, 0, 2.3, len / 2 + 0.01);
  } else if (kind === "truck") {
    mesh(new THREE.BoxGeometry(w, 2.9, len - 2.4), mat("#d9d4c7", 0.8), g, 0, 2.0, 1.1);
    mesh(new THREE.BoxGeometry(w, 2.1, 2.2), paint, g, 0, 1.6, -len / 2 + 1.1);
    mesh(new THREE.BoxGeometry(w * 0.9, 0.8, 0.05), glass, g, 0, 2.1, -len / 2 - 0.01);
  } else if (kind === "van") {
    mesh(new THREE.BoxGeometry(w, 1.9, len), paint, g, 0, 1.35, 0);
    mesh(new THREE.BoxGeometry(w + 0.02, 0.6, len * 0.55), glass, g, 0, 1.8, -0.4);
    mesh(new THREE.BoxGeometry(w * 0.8, 0.6, 0.05), glass, g, 0, 1.75, len / 2 + 0.01);
  } else if (kind === "auto") {
    // Auto-rickshaw: green tub, yellow canvas top, one wheel at the front.
    mesh(new THREE.BoxGeometry(w, 0.6, len), paint, g, 0, 0.55, 0.1);
    mesh(new THREE.BoxGeometry(w * 1.02, 0.85, len - 0.6), [mat("#141414"), mat("#141414"), mat("#f2c200", 0.5), mat("#141414"), glass, mat("#141414")], g, 0, 1.3, 0.2);
    const dark0 = mat("#141417", 0.7);
    for (const [x, z] of [
      [-w / 2 + 0.1, len / 2 - 0.5],
      [w / 2 - 0.1, len / 2 - 0.5],
      [0, -len / 2 + 0.4],
    ]) {
      const wh = mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.18, 12), dark0, g, x, 0.26, z);
      wh.rotation.z = Math.PI / 2;
    }
    const tl = new THREE.MeshStandardMaterial({ color: 0x700d14, emissive: new THREE.Color(0xff2233), emissiveIntensity: 0.7 });
    for (const side of [-1, 1]) mesh(new THREE.BoxGeometry(0.16, 0.1, 0.04), tl, g, side * (w / 2 - 0.15), 0.6, len / 2 + 0.16).name = "tail";
    return g;
  }
  const r = tall ? 0.46 : 0.34;
  for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) {
    for (const z of [len / 2 - 0.9 - (tall ? 0.4 : 0), -len / 2 + 0.9 + (tall ? 0.4 : 0)]) {
      const wh = mesh(new THREE.CylinderGeometry(r, r, 0.26, 14), dark, g, x, r, z);
      wh.rotation.z = Math.PI / 2;
    }
  }
  // Tail lights and indicators at the back, headlights at the front.
  const tail = new THREE.MeshStandardMaterial({ color: 0x700d14, emissive: new THREE.Color(0xff2233), emissiveIntensity: 0.7 });
  const lightY = kind === "bus" || kind === "truck" ? 0.9 : 0.72;
  // Your own headlights switch on and off; traffic shares one material.
  const head = own ? HEAD.clone() : HEAD;
  for (const side of [-1, 1]) {
    mesh(new THREE.BoxGeometry(0.3, 0.14, 0.04), tail, g, side * (w / 2 - 0.25), lightY, len / 2 + 0.01).name = "tail";
    const indMat = new THREE.MeshStandardMaterial({ color: 0x5a3a00, emissive: new THREE.Color(0xffa000), emissiveIntensity: 0 });
    const name = side < 0 ? "indL" : "indR";
    mesh(new THREE.BoxGeometry(0.16, 0.12, 0.05), indMat, g, side * (w / 2 - 0.08), lightY + 0.16, len / 2 + 0.01).name = name;
    mesh(new THREE.BoxGeometry(0.12, 0.1, 0.05), indMat, g, side * (w / 2 - 0.06), lightY, -len / 2 - 0.01).name = name;
    mesh(new THREE.BoxGeometry(0.3, 0.14, 0.04), head, g, side * (w / 2 - 0.25), lightY, -len / 2 - 0.01).name = "head";
    if (!own) {
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), GLOW);
      glow.position.set(side * (w / 2 - 0.25), lightY, -len / 2 - 0.25);
      g.add(glow);
    }
  }
  mesh(new THREE.BoxGeometry(w + 0.04, 0.16, 0.1), dark, g, 0, 0.36, len / 2);
  const plate = cachedTexture("city-plate", 120, 32, (c) => {
    c.fillStyle = "#f7f3e3";
    c.fillRect(0, 0, 120, 32);
    centreText(c, "MH 01 RX", 60, 17, 20, "#111", 112);
  });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.13), new THREE.MeshStandardMaterial({ map: plate }));
  p.position.set(0, 0.5, len / 2 + 0.06);
  g.add(p);
  return g;
}

function tree3d() {
  const g = new THREE.Group();
  mesh(new THREE.CylinderGeometry(0.14, 0.2, 2.6, 7), mat("#5b3a24", 0.9), g, 0, 1.3, 0);
  mesh(new THREE.SphereGeometry(1.5, 10, 8), mat("#3f7d3a", 0.85), g, 0, 3.4, 0).scale.set(1, 0.85, 1);
  return g;
}

/** Driver's view: bonnet, dashboard with dials, steering wheel. Fixed to the camera; right-hand drive. */
function cockpit() {
  const g = new THREE.Group();
  const trim = new THREE.MeshStandardMaterial({ color: 0x1b1c20, roughness: 0.8 });
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    g.add(o);
    return o;
  };
  // The bonnet runs from the windscreen; it is off-centre because the driver sits on the right.
  const bonnet = add(new THREE.BoxGeometry(1.85, 0.1, 2.0), new THREE.MeshStandardMaterial({ color: 0x1f6fb2, roughness: 0.3, metalness: 0.4 }), -0.38, -0.66, -1.9);
  bonnet.rotation.x = -0.07;
  bonnet.name = "bonnet";
  add(new THREE.BoxGeometry(2.4, 0.34, 0.7), trim, -0.38, -0.52, -0.85);
  const dials = cachedTexture("city-dials", 256, 96, (c) => {
    c.fillStyle = "#101114";
    c.fillRect(0, 0, 256, 96);
    for (const [cx, label] of [
      [64, "km/h"],
      [192, "rpm"],
    ] as const) {
      c.strokeStyle = "#e9ecef";
      c.lineWidth = 3;
      c.beginPath();
      c.arc(cx, 52, 38, Math.PI * 0.8, Math.PI * 2.2);
      c.stroke();
      for (let i = 0; i <= 10; i++) {
        const a = Math.PI * 0.8 + (i / 10) * Math.PI * 1.4;
        c.beginPath();
        c.moveTo(cx + Math.cos(a) * 30, 52 + Math.sin(a) * 30);
        c.lineTo(cx + Math.cos(a) * 37, 52 + Math.sin(a) * 37);
        c.stroke();
      }
      centreText(c, label, cx, 80, 12, "#adb5bd", 60);
    }
  });
  const panel = add(new THREE.PlaneGeometry(0.34, 0.13), new THREE.MeshBasicMaterial({ map: dials }), 0, -0.3, -0.64);
  panel.rotation.x = -0.3;
  // Needles on the two dials.
  for (const [x, name] of [
    [-0.085, "needleSpeed"],
    [0.085, "needleRpm"],
  ] as const) {
    const pivot = new THREE.Group();
    pivot.position.set(x, -0.294, -0.632);
    pivot.rotation.x = -0.3;
    const n = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.045, 0.003), new THREE.MeshBasicMaterial({ color: 0xff5533 }));
    n.position.y = 0.021;
    pivot.add(n);
    pivot.name = name;
    g.add(pivot);
  }
  for (const x of [-1.5, 1.05]) {
    const pillar = add(new THREE.BoxGeometry(0.045, 1.1, 0.045), trim, x, 0.05, -0.95);
    pillar.rotation.x = -0.55;
  }
  const wheel = new THREE.Group();
  wheel.position.set(0, -0.34, -0.5);
  wheel.rotation.x = -0.4;
  wheel.scale.setScalar(0.85);
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.024, 8, 28), new THREE.MeshStandardMaterial({ color: 0x0d0d10, roughness: 0.5 })));
  for (const a of [Math.PI / 2, (Math.PI * 7) / 6, (Math.PI * 11) / 6]) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.024, 0.02), trim);
    spoke.position.set(Math.cos(a) * 0.085, Math.sin(a) * 0.085, 0);
    spoke.rotation.z = a;
    wheel.add(spoke);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 16), trim);
  hub.rotation.x = Math.PI / 2;
  wheel.add(hub);
  wheel.name = "wheel";
  g.add(wheel);
  return g;
}

/** Street lamp: its glow halo shares one material that only shows at night. */
function dayLamp(arm: number, height: number) {
  const l = lamp3d(arm, "#fff3c4", height);
  l.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.material && (m.material as THREE.Material).blending === THREE.AdditiveBlending) {
      (m.material as THREE.Material).dispose();
      m.material = HALO;
      m.scale.setScalar(0.55);
    }
  });
  return l;
}

/** Highway hoarding on two posts. */
const BOARDS = [
  ["DRIVE SAFE", "Speed thrills but kills", "#c1121f"],
  ["CHAI 10", "Next dhaba 2 km", "#e76f51"],
  ["USE INDICATORS", "Signal before you turn", "#2a9d8f"],
  ["HIGHWAY KING", "Truck tyres since 1982", "#1d3557"],
  ["WEAR SEATBELT", "It saves lives", "#6a4c93"],
] as const;
function board3d(k: number) {
  const [title, sub, color] = BOARDS[((k % BOARDS.length) + BOARDS.length) % BOARDS.length];
  const g = new THREE.Group();
  const post = mat("#5c5f66", 0.6, 0.4);
  for (const x of [-2.2, 2.2]) mesh(new THREE.BoxGeometry(0.2, 5, 0.2), post, g, x, 2.5, 0);
  const tex = cachedTexture(`city-board-${title}`, 256, 128, (c) => {
    c.fillStyle = color;
    c.fillRect(0, 0, 256, 128);
    c.fillStyle = "#fff";
    c.fillRect(6, 6, 244, 116);
    c.fillStyle = color;
    c.fillRect(12, 12, 232, 104);
    centreText(c, title, 128, 52, 34, "#fff", 224, true);
    centreText(c, sub, 128, 92, 18, "#ffe8a3", 224);
  });
  const b = mesh(new THREE.BoxGeometry(6.4, 3.2, 0.2), [post, post, post, post, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }), post], g, 0, 6.4, 0);
  b.castShadow = false;
  return g;
}

// ---- junctions: traffic lights, zebra crossings, cross streets, people ------------------------

const ROAD = mat("#3a3b40", 0.95);
const POLE = mat("#2b2e33", 0.45, 0.6);
const HOUSING = mat("#15161a", 0.6, 0.2);
const LAMP_COLOR: Record<Light, number> = { red: 0xff1a12, amber: 0xffa400, green: 0x1dff6a };
const LAMP_OFF: Record<Light, number> = { red: 0x2a0907, amber: 0x2a1d05, green: 0x062a12 };

/** Zebra stripes on a transparent plane, w metres across the road. */
function zebra(w: number, x: number, parent: THREE.Object3D) {
  const bars = Math.round(w / 1.05);
  const tex = cachedTexture(`city-zebra-${bars}`, bars * 32, 16, (c) => {
    c.fillStyle = "rgba(245,245,240,0.92)";
    for (let i = 0; i < bars; i++) c.fillRect(i * 32 + 8, 0, 16, 16);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, ZEBRA_HALF * 2), new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.8 }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, 0.015, 0);
  m.receiveShadow = true;
  parent.add(m);
}

/** A three-lamp signal head facing +z (towards your car) or -z (oncoming). */
function signalHead(parent: THREE.Object3D, x: number, y: number, z: number, facing: 1 | -1, lamps: Record<Light, THREE.MeshBasicMaterial>) {
  const h = new THREE.Group();
  h.position.set(x, y, z);
  h.rotation.y = facing > 0 ? 0 : Math.PI;
  mesh(new THREE.BoxGeometry(0.4, 1.12, 0.28), HOUSING, h, 0, 0, 0);
  (["red", "amber", "green"] as const).forEach((l, i) => {
    const lamp = mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.04, 16), lamps[l], h, 0, 0.35 - i * 0.35, 0.15);
    lamp.rotation.x = Math.PI / 2;
    lamp.castShadow = false;
    // Visor over each lamp.
    const visor = mesh(new THREE.BoxGeometry(0.3, 0.025, 0.16), HOUSING, h, 0, 0.5 - i * 0.35, 0.22);
    visor.castShadow = false;
  });
  parent.add(h);
}

/**
 * One junction, centred on the zebra: crossings on both carriageways, stop lines, the cross street either side,
 * and signals for both directions (a mast arm over your lanes and a post at your stop line).
 */
function junction3d(k: number) {
  const g = new THREE.Group();
  // Unlit lamps in their full colour (tone mapping would wash a lit red out to orange); they also read at night.
  const lamp = (l: Light) => new THREE.MeshBasicMaterial({ color: LAMP_OFF[l], toneMapped: false });
  const lamps = { red: lamp("red"), amber: lamp("amber"), green: lamp("green") };
  g.userData.lamps = lamps;
  zebra(ROAD_HALF * 2, 0, g);
  zebra(FAR_EDGE - MEDIAN_OUT, (MEDIAN_OUT + FAR_EDGE) / 2, g);
  const paint = mat("#f2f2ee", 0.7);
  mesh(new THREE.BoxGeometry(ROAD_HALF * 2 - 0.3, 0.01, 0.4), paint, g, 0, 0.015, STOP_LINE).receiveShadow = true;
  mesh(new THREE.BoxGeometry(FAR_EDGE - MEDIAN_OUT - 0.3, 0.01, 0.4), paint, g, (MEDIAN_OUT + FAR_EDGE) / 2, 0.015, -STOP_LINE).receiveShadow = true;
  // Cross streets, laid over the footpaths, out to where the buildings were.
  for (const [x0, x1] of [
    [-ROAD_HALF - WALK_W - 40, -ROAD_HALF],
    [FAR_EDGE, FAR_EDGE + WALK_W + 40],
  ]) {
    const r = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, CROSS_HALF * 2 - 2), ROAD);
    r.rotation.x = -Math.PI / 2;
    r.position.set((x0 + x1) / 2, 0.17, 0);
    r.receiveShadow = true;
    g.add(r);
  }
  // A gap in the median at the crossing, and buildings lining the cross streets so they read as streets.
  const gapPlane = new THREE.Mesh(new THREE.PlaneGeometry(MEDIAN_OUT - MEDIAN_IN, CROSS_HALF * 2 - 2), ROAD);
  gapPlane.rotation.x = -Math.PI / 2;
  gapPlane.position.set((MEDIAN_IN + MEDIAN_OUT) / 2, 0.19, 0);
  g.add(gapPlane);
  let n = k * 13;
  for (const xs of [
    [-27, -40, -53],
    [FAR_EDGE + WALK_W + 9.5, FAR_EDGE + WALK_W + 22.5, FAR_EDGE + WALK_W + 35.5],
  ]) {
    for (const x of xs) {
      for (const facing of [1, -1] as const) {
        // building3d(…, -1) has its front face at x = 0 across z -12..0; turn it to face the cross street.
        const wrap = new THREE.Group();
        const b = building3d(n++, -1);
        b.position.z = 6;
        wrap.add(b);
        wrap.rotation.y = (-facing * Math.PI) / 2;
        wrap.position.set(x, 0, -facing * (CROSS_HALF + 0.5));
        g.add(wrap);
      }
    }
  }
  // Your side: a mast arm from the left footpath over your lanes, past the crossing, and a post at the stop line.
  const mx = -ROAD_HALF - 0.7;
  mesh(new THREE.CylinderGeometry(0.11, 0.14, 6.4, 10), POLE, g, mx, 3.2, -ZEBRA_HALF - 2.2);
  mesh(new THREE.BoxGeometry(ROAD_HALF + 4.3, 0.14, 0.14), POLE, g, mx + (ROAD_HALF + 4.3) / 2, 6.2, -ZEBRA_HALF - 2.2);
  for (const x of [-1.6, 1.7]) signalHead(g, x, 5.45, -ZEBRA_HALF - 2.2, 1, lamps);
  signalHead(g, mx, 3.3, -ZEBRA_HALF - 2.05, 1, lamps);
  mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.4, 10), POLE, g, mx, 1.85, STOP_LINE + 0.8);
  signalHead(g, mx, 3.4, STOP_LINE + 0.95, 1, lamps);
  // Oncoming side: a mast from the median over their lanes, and a post on the far footpath.
  const ox = MEDIAN_OUT - 0.6;
  mesh(new THREE.CylinderGeometry(0.11, 0.14, 6.4, 10), POLE, g, ox, 3.35, ZEBRA_HALF + 2.2);
  mesh(new THREE.BoxGeometry(FAR_EDGE - ox - 1, 0.14, 0.14), POLE, g, ox + (FAR_EDGE - ox - 1) / 2, 6.35, ZEBRA_HALF + 2.2);
  signalHead(g, (MEDIAN_OUT + FAR_EDGE) / 2 + 1, 5.6, ZEBRA_HALF + 2.2, -1, lamps);
  signalHead(g, ox, 3.45, ZEBRA_HALF + 2.05, -1, lamps);
  mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.4, 10), POLE, g, FAR_EDGE + 0.7, 1.85, -STOP_LINE - 0.8);
  signalHead(g, FAR_EDGE + 0.7, 3.4, -STOP_LINE - 0.95, -1, lamps);
  return g;
}

/** People on the crossings: a few looks, from office shirts to a sari-like drape. */
const PED_LOOKS: RigLook[] = [
  { skin: "#c68b59", top: "#f1f1f1", trunks: "#2b2d42", shins: "#2b2d42", sleeves: true, boots: "#1a1a1a", hair: "short", hairColor: "#111", mustache: true, belly: false, glasses: true, jacket: false, extra: "none", size: 1 },
  { skin: "#8d5a3b", top: "#e63946", trunks: "#e63946", shins: "#e63946", sleeves: false, boots: "#6b4226", hair: "ponytail", hairColor: "#16110e", mustache: false, belly: false, glasses: false, jacket: false, extra: "none", size: 0.94 },
  { skin: "#d9a066", top: "#2a9d8f", trunks: "#3d405b", shins: "#3d405b", sleeves: true, boots: "#f7f7f7", hair: "short", hairColor: "#2b1d0e", mustache: false, belly: false, glasses: false, jacket: false, extra: "none", size: 0.97, backpack: "#264653" },
  { skin: "#a86b45", top: "#f4a261", trunks: "#f4a261", shins: "#f4a261", sleeves: true, boots: "#5c3a21", hair: "ponytail", hairColor: "#111", mustache: false, belly: false, glasses: false, jacket: false, extra: "none", size: 0.92 },
  { skin: "#b97a4f", top: "#8d99ae", trunks: "#1d3557", shins: "#1d3557", sleeves: true, boots: "#1a1a1a", hair: "bald", hairColor: "#bbb", mustache: true, belly: true, glasses: true, jacket: false, extra: "none", size: 1 },
  { skin: "#c98f62", top: "#ffd166", trunks: "#073b4c", shins: "#073b4c", sleeves: false, boots: "#1a1a1a", hair: "cap", hairColor: "#118ab2", mustache: false, belly: false, glasses: false, jacket: false, extra: "none", size: 0.82 },
];

function ped3d(look: number) {
  const rig = buildRig(PED_LOOKS[look % PED_LOOKS.length]);
  rig.outer.userData.rig = rig;
  rig.outer.traverse((o) => (o.castShadow = o instanceof THREE.Mesh));
  return rig.outer;
}

function walkPose(rig: Rig, phase: number) {
  const s = Math.sin(phase);
  setPose(rig, { lean: 0.06, armF: [-s * 0.5, 0.35], armB: [s * 0.5, 0.35], legF: [s * 0.45, 0.1 + Math.max(0, -s) * 0.7], legB: [-s * 0.45, 0.1 + Math.max(0, s) * 0.7], drop: Math.abs(Math.cos(phase)) * 0.03 });
}

/** Does engine-space stretch [z0, z1] (relative to your car at distance d) overlap a cross street? */
function onCrossStreet(d: number, z0: number, z1: number, margin = 0) {
  const k = Math.round((d + (z0 + z1) / 2 - JUNCTION_FIRST) / JUNCTION_EVERY);
  if (k < 0) return false;
  const j = junctionAt(k) - d;
  return z0 < j + CROSS_HALF + margin && z1 > j - CROSS_HALF - margin;
}

/** Engine-space point at (side, up, ahead) from a car at (x, z) turned by h, as a Three.js position. */
function carPoint(x: number, z: number, h: number, lx: number, ly: number, lz: number, out: THREE.Vector3) {
  const c = Math.cos(h);
  const s = Math.sin(h);
  return toWorld(x + lx * c + lz * s, ly, z - lx * s + lz * c, out);
}

/** Your car, for the outside cameras. */
function playerCar(spec: CarSpec) {
  return vehicle3d(spec.body, spec.color, { w: spec.w, len: spec.len }, spec.trim !== spec.color ? spec.trim : undefined, true);
}

/** White painted outline of a bay. */
function bayLines(r: Rect, parent: THREE.Object3D, material: THREE.Material) {
  const g = new THREE.Group();
  g.position.set(r.x, 0.02, -r.z);
  g.rotation.y = -r.h;
  const t = 0.12;
  for (const x of [-r.w / 2, r.w / 2]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(t, 0.02, r.len), material);
    m.position.x = x;
    g.add(m);
  }
  const back = new THREE.Mesh(new THREE.BoxGeometry(r.w + t, 0.02, t), material);
  back.position.z = -r.len / 2;
  g.add(back);
  parent.add(g);
  return g;
}

/** The car park for one level: tarmac, bays, the green target, parked cars, cones, walls and pillars. */
function buildLot(level: Level, parent: THREE.Group) {
  const line = mat("#f2f2f2", 0.6);
  for (const b of level.bays) bayLines(b, parent, line);
  const t = level.target;
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(t.w, t.len), new THREE.MeshBasicMaterial({ color: 0x3fd17a, transparent: true, opacity: 0.35, depthWrite: false }));
  glow.rotation.x = -Math.PI / 2;
  glow.rotation.z = -t.h;
  glow.position.set(t.x, 0.03, -t.z);
  glow.name = "target";
  parent.add(glow);
  const edge = bayLines(t, parent, mat("#3fd17a", 0.4, 0, 1.2));
  edge.position.y = 0.04;
  // A floating arrow over the target bay.
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.1, 4), new THREE.MeshBasicMaterial({ color: 0x3fd17a }));
  arrow.rotation.x = Math.PI;
  arrow.position.set(t.x, 3, -t.z);
  arrow.name = "arrow";
  parent.add(arrow);
  level.solids.forEach((s, i) => {
    let o: THREE.Object3D;
    if (s.kind === "car") o = vehicle3d(i % 3 === 0 ? "suv" : i % 3 === 1 ? "car" : "hatch", s.color, { w: s.w, len: s.len });
    else if (s.kind === "cone") {
      o = new THREE.Group();
      mesh(new THREE.ConeGeometry(0.24, 0.75, 14), mat("#ff6b1a", 0.5), o, 0, 0.38, 0);
      mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.1, 14), mat("#f5f5f5", 0.5), o, 0, 0.42, 0);
    } else {
      const height = s.kind === "pillar" ? 4 : s.color === "#c9c9c9" ? 0.2 : 1.1;
      o = new THREE.Group();
      const stripe = s.kind === "pillar" ? mat("#f2c200", 0.6) : mat(s.color, 0.85);
      mesh(new THREE.BoxGeometry(s.w, height, s.len), [mat(s.color, 0.85), mat(s.color, 0.85), mat(s.color, 0.85), mat(s.color, 0.85), stripe, stripe], o, 0, height / 2, 0);
    }
    o.position.set(s.x, 0, -s.z);
    o.rotation.y = -s.h;
    parent.add(o);
  });
}

function clearGroup(g: THREE.Group) {
  for (const child of [...g.children]) {
    g.remove(child);
    child.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
  }
}

export async function createCityScene(canvas: HTMLCanvasElement): Promise<Scene3D<CityGame | ParkGame>> {
  const W = createWorld(canvas, {
    sky: { top: "#3f78c0", mid: "#9cc4e6", low: "#efe4cf", far: "#8d96a8", near: "#6d7587", day: true },
    fog: 0xc9d6e2,
    fogNear: 80,
    fogFar: VIEW_DIST + 20,
    hemiSky: 0xdfeaff,
    hemiGround: 0x5a5148,
    hemi: 1.1,
    sun: 0xfff0d8,
    sunIntensity: 2.2,
    sunPos: [-14, 26, 10],
    exposure: 1.05,
    env: 0.4,
  });
  const { scene, camera, renderer } = W;
  const SEG = 12;
  /** Scenery runs this far behind your car (engine z), for the mirrors. */
  const BEHIND = -70;
  // Two sets of scenery in one scene: the road (Rush, Highway, Speed) and the car park (Parking). Only one is shown.
  // On the road, the town (buildings, footpath lamps) and the highway (hoardings, crash barriers) take turns.
  const city = new THREE.Group();
  const town = new THREE.Group();
  const hwy = new THREE.Group();
  const lotRoot = new THREE.Group();
  const lot = new THREE.Group();
  scene.add(city, lotRoot);
  city.add(town, hwy);
  lotRoot.add(lot);

  const strips = [
    // Your three lanes: dashed lane lines, a solid white line by the footpath, yellow by the median.
    new ScrollStrip(city, -ROAD_HALF, ROAD_HALF, 0, BEHIND, VIEW_DIST + 10, SEG, "city-road", (c, w, h) => {
      c.fillStyle = "#3a3b40";
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 600; i++) {
        c.fillStyle = i % 2 ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.06)";
        c.fillRect(((i * 37) % w) | 0, ((i * 91) % h) | 0, 2, 2);
      }
      c.fillStyle = "rgba(255,255,255,0.9)";
      for (let l = 1; l < LANES; l++) c.fillRect((l / LANES) * w - 3, 0, 6, h * 0.45);
      c.fillRect(6, 0, 5, h);
      c.fillStyle = "#f2c200";
      c.fillRect(w - 11, 0, 5, h);
    }),
    // Oncoming carriageway beyond the median.
    new ScrollStrip(city, MEDIAN_OUT, FAR_EDGE, 0, BEHIND, VIEW_DIST + 10, SEG, "city-road-far", (c, w, h) => {
      c.fillStyle = "#3a3b40";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "rgba(255,255,255,0.85)";
      c.fillRect(w / 2 - 3, 0, 6, h * 0.45);
      c.fillStyle = "#f2c200";
      c.fillRect(6, 0, 5, h);
    }),
  ];
  // Raised median with grass, and footpaths on both sides.
  const kerbTex = (grass: boolean) => (c: CanvasRenderingContext2D, w: number, h: number) => {
    c.fillStyle = grass ? "#5f8f3e" : "#b9b2a5";
    c.fillRect(0, 0, w, h);
    if (!grass) {
      c.strokeStyle = "rgba(0,0,0,0.12)";
      for (let y = 0; y < h; y += h / 4) c.strokeRect(0, y, w, h / 4);
    }
    c.fillStyle = "#dcdcdc";
    c.fillRect(0, 0, w * 0.08, h);
    c.fillRect(w * 0.92, 0, w * 0.08, h);
  };
  strips.push(new ScrollStrip(city, MEDIAN_IN, MEDIAN_OUT, 0.18, BEHIND, VIEW_DIST + 10, SEG, "city-median", kerbTex(true), 64, 64));
  strips.push(new ScrollStrip(city, WALK_L, -ROAD_HALF, 0.15, BEHIND, VIEW_DIST + 10, 4, "city-walk", kerbTex(false), 64, 64));
  strips.push(new ScrollStrip(city, FAR_EDGE, WALK_R, 0.15, BEHIND, VIEW_DIST + 10, 4, "city-walk", kerbTex(false), 64, 64));
  // Kerb faces so the footpaths and median read as raised.
  for (const x of [-ROAD_HALF, MEDIAN_IN, MEDIAN_OUT, FAR_EDGE]) {
    const k = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, VIEW_DIST - BEHIND + 10), mat("#c9c9c9", 0.8));
    k.position.set(x, 0.09, -(VIEW_DIST + BEHIND) / 2);
    k.receiveShadow = true;
    city.add(k);
  }
  const groundMat = new THREE.MeshStandardMaterial({ color: 0x6b6457, roughness: 1 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 500), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.03, -200);
  city.add(ground);

  // Buildings: their window texture also lights them up a little at night.
  const facades: THREE.MeshStandardMaterial[] = [];
  let night = false;
  const litBuilding = (k: number, side: -1 | 1) => {
    const b = building3d(k, side);
    b.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m && !Array.isArray(m) && m.map && !facades.includes(m)) {
        m.emissiveMap = m.map;
        m.emissive = new THREE.Color(0xffd9a0);
        m.emissiveIntensity = night ? 0.45 : 0;
        facades.push(m);
      }
    });
    return b;
  };
  const buildings = ([-1, 1] as const).map((side) => new Repeater(town, 13, side < 0 ? 0 : 6, (k) => litBuilding(k, side)));
  const lamps = new Repeater(city, 36, 0, () => {
    const g = new THREE.Group();
    g.add(dayLamp(-2.6, 8), dayLamp(2.6, 8));
    return g;
  });
  const walkLamps = new Repeater(town, 40, 18, () => dayLamp(2.4, 7));
  const trees = ([-1, 1] as const).map(() => new Repeater(city, 16, 8, tree3d));
  // Highway: hoardings on the left, more trees further out, steel crash barriers along the median.
  const boards = new Repeater(hwy, 90, 40, board3d);
  const farTrees = ([-1, 1] as const).map(() => new Repeater(hwy, 11, 3, tree3d));
  const steel = mat("#b9c0c8", 0.35, 0.7);
  for (const x of [MEDIAN_IN + 0.3, MEDIAN_OUT - 0.3]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, VIEW_DIST - BEHIND + 10), steel);
    rail.position.set(x, 0.75, -(VIEW_DIST + BEHIND) / 2);
    hwy.add(rail);
  }
  const pool = new Pool<Vehicle>(city, (kind, v) => vehicle3d(kind as VehicleKind, v.color));
  // City Rush junctions and the people crossing at them.
  const jn = new THREE.Group();
  city.add(jn);
  const junctions = new Repeater(jn, JUNCTION_EVERY, JUNCTION_FIRST, (k) => {
    const j = junction3d(k);
    // Cross-street buildings light up at night like the others.
    j.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m && !Array.isArray(m) && m.map && !m.transparent && !facades.includes(m)) {
        m.emissiveMap = m.map;
        m.emissive = new THREE.Color(0xffd9a0);
        m.emissiveIntensity = night ? 0.45 : 0;
        facades.push(m);
      }
    });
    return j;
  });
  const peds = new Pool<Ped>(jn, (kind) => ped3d(Number(kind)));

  // Car park surroundings that stay the same every level: tarmac and buildings round the walls.
  const tarmac = new THREE.Mesh(new THREE.PlaneGeometry(70, 90), mat("#45464b", 0.95));
  tarmac.rotation.x = -Math.PI / 2;
  tarmac.position.set(0, 0, -26);
  tarmac.receiveShadow = true;
  lotRoot.add(tarmac);
  for (let k = 0; k < 6; k++) {
    for (const side of [-1, 1] as const) {
      const b = litBuilding(k * 7 + (side > 0 ? 3 : 0), side);
      b.position.set(side * 27.5, 0, 6 - k * 13);
      lotRoot.add(b);
    }
  }

  // Day and night: sky, fog, sun / moon, the painted skyline, and your headlights' beam.
  const hemi = scene.children.find((o): o is THREE.HemisphereLight => o instanceof THREE.HemisphereLight)!;
  const sun = scene.children.find((o): o is THREE.DirectionalLight => o instanceof THREE.DirectionalLight)!;
  const backdrop = scene.children.find((o): o is THREE.Mesh => o instanceof THREE.Mesh && o.renderOrder === -1);
  const daySky = scene.background;
  const nightSky = cachedTexture("city-night-sky", 4, 256, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, "#03050c");
    g.addColorStop(0.6, "#0d1430");
    g.addColorStop(1, "#2b2a44");
    c.fillStyle = g;
    c.fillRect(0, 0, 4, 256);
  });
  nightSky.colorSpace = THREE.SRGBColorSpace;
  const fog = scene.fog as THREE.Fog;
  const beam = new THREE.SpotLight(0xfff1d6, 0, 75, 0.5, 0.55, 1);
  beam.castShadow = false;
  scene.add(beam, beam.target);
  let look = "";
  const applyLook = (isNight: boolean, highway: boolean) => {
    const key = `${isNight}|${highway}`;
    if (key === look) return;
    look = key;
    night = isNight;
    scene.background = isNight ? nightSky : daySky;
    fog.color.set(isNight ? 0x0a0f1f : highway ? 0xd2dde6 : 0xc9d6e2);
    fog.near = isNight ? 30 : 80;
    hemi.intensity = isNight ? 0.22 : 1.1;
    scene.environmentIntensity = isNight ? 0.06 : 0.4;
    renderer.toneMappingExposure = isNight ? 0.95 : 1.05;
    hemi.color.set(isNight ? 0x4a5a8a : 0xdfeaff);
    sun.intensity = isNight ? 0.28 : 2.2;
    sun.color.set(isNight ? 0x9aaadd : 0xfff0d8);
    if (backdrop) (backdrop.material as THREE.MeshBasicMaterial).color.set(isNight ? 0x252b45 : 0xffffff);
    HEAD.emissiveIntensity = isNight ? 3 : 1.2;
    GLOW.visible = isNight;
    HALO.visible = isNight;
    for (const m of facades) m.emissiveIntensity = isNight ? 0.45 : 0;
    groundMat.color.set(highway ? 0x6f8a45 : 0x6b6457);
    town.visible = !highway;
    hwy.visible = highway;
  };

  let me: THREE.Group | null = null;
  let meFor = "";
  let lotFor: Level | null = null;
  const pit = cockpit();
  camera.add(pit);
  scene.add(camera);
  camera.near = 0.04;
  const tmp = new THREE.Vector3();
  const tmp2 = new THREE.Vector3();
  let baseFov = 62;
  /** Garage pictures (scripts take them with #showroom in the address): the chase camera looks at the car from the front. */
  const showroom = typeof location !== "undefined" && location.hash === "#showroom";
  // One camera for the mirrors; it is moved for each of the three.
  const mirrorCam = new THREE.PerspectiveCamera(30, 3, 0.2, 140);

  const updateCockpit = (steering: number, kmh: number, rpm: number) => {
    const wheel = pit.getObjectByName("wheel");
    if (wheel) wheel.rotation.z = -steering * 2.2;
    const needleSpeed = pit.getObjectByName("needleSpeed");
    if (needleSpeed) needleSpeed.rotation.z = Math.PI * 0.7 - Math.min(1, Math.abs(kmh) / 200) * Math.PI * 1.4;
    const needleRpm = pit.getObjectByName("needleRpm");
    if (needleRpm) needleRpm.rotation.z = Math.PI * 0.7 - rpm * Math.PI * 1.4;
  };

  /** Hood, far chase and top cameras, the same in every mission. */
  const outsideCam = (cam: number, x: number, z: number, h: number, spec: CarSpec) => {
    if (cam === 1) {
      // Just ahead of the windscreen, above the bonnet.
      const sh = SHAPES[spec.body === "taxi" ? "sedan" : spec.body];
      const eyeY = sh.belt + 0.45;
      camera.position.copy(carPoint(x, z, h, 0, eyeY, sh.wb * spec.len - 0.25, tmp));
      camera.lookAt(carPoint(x, z, h, 0, eyeY - 0.9, 30, tmp2));
    } else if (cam === 3) {
      camera.position.copy(carPoint(x, z, h, 0, 8, -15, tmp));
      camera.lookAt(carPoint(x, z, h, 0, 0.5, 16, tmp2));
    } else {
      camera.position.copy(carPoint(x, z, h, 0, 30, -5, tmp));
      camera.lookAt(carPoint(x, z, h, 0, 0, 11, tmp2));
    }
  };

  /** Rear-view and wing mirrors: the scene reflected left-right and seen backwards, drawn into small viewports. */
  const drawMirrors = (x: number, z: number, h: number, spec: CarSpec) => {
    const rects = mirrorRects(W.view.w, W.view.h);
    const H = W.view.h;
    const shadows = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    pit.visible = false;
    // Reflecting the whole scene (and the camera) flips the picture as a mirror does; Three.js keeps faces right.
    scene.scale.x = -1;
    renderer.setScissorTest(true);
    for (const r of rects) {
      const side = r.kind === "left" ? -1 : r.kind === "right" ? 1 : 0;
      const off = side * (spec.w / 2 + 0.12);
      const eye = carPoint(x, z, h, off, side ? 1.0 : 1.25, side ? 0.9 : -0.3, tmp);
      const at = carPoint(x, z, h, off + side * 2.4, side ? 0.75 : 1.0, -40, tmp2);
      mirrorCam.position.set(-eye.x, eye.y, eye.z);
      mirrorCam.fov = side ? 34 : 26;
      mirrorCam.aspect = r.w / r.h;
      mirrorCam.updateProjectionMatrix();
      mirrorCam.lookAt(-at.x, at.y, at.z);
      renderer.setViewport(r.x, H - r.y - r.h, r.w, r.h);
      renderer.setScissor(r.x, H - r.y - r.h, r.w, r.h);
      renderer.render(scene, mirrorCam);
    }
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, W.view.w, W.view.h);
    scene.scale.x = 1;
    scene.updateMatrixWorld();
    pit.visible = true;
    renderer.shadowMap.autoUpdate = shadows;
  };

  return {
    resize(w, h, pixelRatio) {
      W.resize(w, h, pixelRatio);
      baseFov = w < h ? 74 : 62;
      camera.fov = baseFov;
      camera.updateProjectionMatrix();
    },
    project: W.project,
    render(g, clock) {
      // Screenshot scripts (#showroom) reach the game to set up a shot.
      if (showroom) (window as unknown as { cityGame?: unknown }).cityGame = g;
      // Your car's model and the bonnet colour follow the car you picked.
      if (meFor !== g.car.id) {
        if (me) scene.remove(me);
        me = playerCar(g.car);
        scene.add(me);
        meFor = g.car.id;
        const bonnet = pit.getObjectByName("bonnet") as THREE.Mesh | undefined;
        if (bonnet) (bonnet.material as THREE.MeshStandardMaterial).color.set(g.car.body === "taxi" ? g.car.trim : g.car.color);
      }
      const park = g.mode === "park";
      applyLook(g.night, g.mode === "highway");
      const d = g.dashboard;
      const car = me!;
      car.traverse((m) => {
        const mm = (m as THREE.Mesh).material as THREE.MeshStandardMaterial;
        if (m.name === "tail") mm.emissiveIntensity = g.braking ? 3 : d.lights ? 1.4 : 0.7;
        else if (m.name === "indL") mm.emissiveIntensity = d.leftLit ? 3 : 0;
        else if (m.name === "indR") mm.emissiveIntensity = d.rightLit ? 3 : 0;
        else if (m.name === "head") mm.emissiveIntensity = d.lights ? 3 : 0.15;
      });
      const shake = g.shake * 0.04;
      city.visible = !park;
      lotRoot.visible = park;
      // Where your car is and which way it points (engine space), for cameras, mirrors and headlights.
      const px = g.x;
      const pz = park ? g.z : 0;
      const ph = park ? g.h : g.yaw;
      beam.intensity = d.lights ? (g.night ? 60 : 8) : 0;
      beam.position.copy(carPoint(px, pz, ph, 0, 0.9, g.car.len / 2, tmp));
      beam.target.position.copy(carPoint(px, pz, ph, 0, 0, 22, tmp2));
      pit.visible = g.cam === 0;

      if (g.mode === "park") {
        if (lotFor !== g.level) {
          clearGroup(lot);
          buildLot(g.level, lot);
          lotFor = g.level;
        }
        const arrow = lot.getObjectByName("arrow");
        if (arrow) {
          arrow.position.y = 3 + Math.sin(clock * 3) * 0.3;
          arrow.rotation.y = clock;
        }
        const target = lot.getObjectByName("target") as THREE.Mesh | undefined;
        if (target) (target.material as THREE.MeshBasicMaterial).opacity = g.inBay ? (g.aligned ? 0.6 : 0.45) : 0.3 + Math.sin(clock * 4) * 0.08;

        car.visible = g.cam !== 0;
        car.position.set(g.x, 0, -g.z);
        car.rotation.y = -g.h;
        const fx = Math.sin(g.h);
        const fz = Math.cos(g.h);
        if (g.cam === 0) {
          // Driver's seat on the right of the car.
          const rx = Math.cos(g.h);
          const rz = -Math.sin(g.h);
          camera.position.set(g.x + rx * 0.38 - fx * 0.1, 1.12 + Math.sin(clock * 47) * shake, -(g.z + rz * 0.38 - fz * 0.1));
          camera.rotation.set(-0.06, -g.h, 0, "YXZ");
          updateCockpit(g.steering, g.kmh, g.engine.rpm);
        } else if (g.cam === 2) {
          camera.position.copy(toWorld(g.x - fx * 8.5, 5.2, g.z - fz * 8.5, tmp));
          camera.lookAt(toWorld(g.x + fx * 4, 0.5, g.z + fz * 4, tmp2));
        } else if (g.cam === 4) {
          // From above, looking a little ahead of the car so the bay is in view.
          camera.position.copy(toWorld(g.x - fx * 4, 26, g.z - fz * 4, tmp));
          camera.lookAt(toWorld(g.x + fx * 7, 0, g.z + fz * 7, tmp2));
        } else outsideCam(g.cam, g.x, g.z, g.h, g.car);
      } else {
        const dist = g.distance;
        for (const s of strips) s.scroll(dist);
        // Junctions (City Rush only) open cross streets: no buildings, trees or lamps on those corners.
        const jOn = g.junctions;
        jn.visible = jOn;
        const gap = (z0: number, z1: number, m = 0) => jOn && onCrossStreet(dist, z0, z1, m);
        if (jOn) {
          junctions.update(dist, BEHIND, VIEW_DIST, () => "j", (o, z, k) => {
            o.position.set(0, 0, -z);
            const { light } = lightAt(k, g.time);
            const lamps = o.userData.lamps as Record<Light, THREE.MeshBasicMaterial>;
            for (const l of ["red", "amber", "green"] as const) lamps[l].color.setHex(l === light ? LAMP_COLOR[l] : LAMP_OFF[l]);
          });
          for (const p of g.peds) {
            const z = p.d - dist;
            if (z < BEHIND || z > 180) continue;
            const o = peds.get(p, String(p.look));
            const raised = p.x < -ROAD_HALF || p.x > FAR_EDGE ? 0.15 : p.x > MEDIAN_IN && p.x < MEDIAN_OUT ? 0.18 : 0;
            o.position.set(p.x, raised, -z);
            const rig = o.userData.rig as Rig;
            rig.inner.rotation.y = p.dir > 0 ? 0 : Math.PI;
            walkPose(rig, clock * p.speed * 4.2 + p.seed);
          }
        }
        peds.sweep();
        if (town.visible) {
          buildings.forEach((rep, i) =>
            rep.update(dist, BEHIND, VIEW_DIST, () => "b", (o, z) => {
              o.position.set(i ? WALK_R + 0.5 : WALK_L - 0.5, 0, -z);
              o.visible = !gap(z, z + 12);
            }),
          );
          walkLamps.update(dist, BEHIND, VIEW_DIST, () => "l", (o, z) => {
            o.position.set(WALK_L + 0.6, 0.15, -z);
            o.visible = !gap(z, z, 1);
          });
        } else {
          boards.update(dist, BEHIND, VIEW_DIST, () => "h", (o, z) => o.position.set(WALK_L - 6, 0, -z));
          farTrees.forEach((rep, i) => rep.update(dist, BEHIND, VIEW_DIST * 0.9, () => "t", (o, z, k) => o.position.set(i ? WALK_R + 6 + (k % 3) * 5 : WALK_L - 9 - (k % 3) * 5, 0, -z)));
        }
        lamps.update(dist, BEHIND, VIEW_DIST, () => "l", (o, z) => {
          o.position.set((MEDIAN_IN + MEDIAN_OUT) / 2, 0.18, -z);
          o.visible = !gap(z, z, 1);
        });
        trees.forEach((rep, i) =>
          rep.update(dist, BEHIND, VIEW_DIST * 0.8, () => "t", (o, z) => {
            o.position.set(i ? WALK_R - 1 : WALK_L + 1.4, 0.15, -z);
            o.visible = !gap(z, z, 1.6);
          }),
        );

        const blinkOn = Math.sin(clock * 9) > 0;
        for (const v of g.traffic) {
          if (v.z > VIEW_DIST + 10 || v.z < BEHIND) continue;
          const o = pool.get(v, v.kind);
          o.position.set(v.x, 0, -v.z);
          o.rotation.y = v.oncoming ? Math.PI : 0;
          o.traverse((m) => {
            if (m.name === "indL" || m.name === "indR") {
              const on = blinkOn && ((m.name === "indL" && v.signal < 0) || (m.name === "indR" && v.signal > 0));
              ((m as THREE.Mesh).material as THREE.MeshStandardMaterial).emissiveIntensity = on ? 3 : 0;
            }
          });
        }
        pool.sweep();

        // Your car: hidden in the driver's seat; from the hood camera you see its bonnet.
        const outside = g.cam >= 1;
        car.visible = outside && !(g.invulnT > 0 && Math.sin(clock * 30) > 0.3);
        car.position.set(g.x, 0, 0);
        car.rotation.y = -g.yaw;
        if (g.cam === 2 && showroom) {
          camera.position.copy(carPoint(g.x, 0, g.yaw, -3.4, 1.5, 5.6, tmp));
          camera.lookAt(carPoint(g.x, 0, g.yaw, 0.1, 0.65, 0, tmp2));
        } else if (g.cam === 2) {
          const portrait = W.view.w < W.view.h;
          camera.position.set(g.x * 0.85, portrait ? 4.6 : 3.4, portrait ? 9.5 : 7.6);
          camera.rotation.set(0, 0, 0);
          camera.lookAt(toWorld(g.x * 0.9, 1.0, 16, tmp));
        } else if (g.cam === 0) {
          // Right-hand drive: you sit on the right side of the car.
          camera.position.set(g.x + 0.38 + Math.sin(clock * 47) * shake, 1.12 + Math.sin(clock * 61) * shake + Math.sin(clock * 18) * 0.004 * (g.v / 30), 0.25);
          camera.rotation.set(-0.02, -g.yaw, -g.steering * Math.min(1, g.v / 40) * 0.02, "YXZ");
          updateCockpit(g.steering, g.kmh, g.engine.rpm);
        } else outsideCam(g.cam, g.x, 0, g.yaw, g.car);
      }
      void baseFov;
      renderer.render(scene, camera);
      if (g.cam === 0 && d.mirrors && !g.ghost) drawMirrors(px, pz, ph, g.car);
    },
    dispose() {
      disposeTree(scene);
      renderer.dispose();
      // Free the GPU context when the page is gone; not while React dev mode remounts and reuses the canvas.
      if (!renderer.domElement.isConnected) renderer.forceContextLoss();
    },
  };
}
