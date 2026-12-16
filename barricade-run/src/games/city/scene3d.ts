import * as THREE from "three";

import { cachedTexture, centreText, disposeTree, mat, mesh } from "../shared/rig3d";
import type { Scene3D } from "../shared/types";
import { building3d, createWorld, lamp3d, Pool, Repeater, ScrollStrip, toWorld } from "../shared/world3d";

import { type CarSpec, FAR_EDGE, LANES, MEDIAN_IN, MEDIAN_OUT, ROAD_HALF, VIEW_DIST, WALK_W } from "./constants";
import { type CityGame, type Vehicle, type VehicleKind, VEHICLES } from "./engine";
import type { Level, ParkGame, Rect } from "./park";

/** City Rush in 3D: a daytime city avenue, seen from the driver's seat (or from behind the car). */

const WALK_L = -ROAD_HALF - WALK_W;
const WALK_R = FAR_EDGE + WALK_W;

type Body = VehicleKind | "hatch" | "sedan";

/**
 * A vehicle with its rear at local +z (towards the camera) and its nose at -z. Origin at the centre on the ground.
 * `size` overrides the traffic size (your own car); `trim` is a roof or stripe colour.
 */
function vehicle3d(kind: Body, color: string, size?: { w: number; len: number }, trim?: string) {
  const { w, len } = size ?? (kind === "hatch" || kind === "sedan" ? VEHICLES.car : VEHICLES[kind]);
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
  } else {
    // Cars: body height, cabin size and placement by style.
    const style = {
      car: { body: 0.7, y: 0.62, cabH: 0.55, cabL: 0.5, cabZ: 0.15 },
      sedan: { body: 0.68, y: 0.6, cabH: 0.52, cabL: 0.46, cabZ: 0.1 },
      taxi: { body: 0.7, y: 0.62, cabH: 0.55, cabL: 0.5, cabZ: 0.15 },
      hatch: { body: 0.72, y: 0.62, cabH: 0.58, cabL: 0.58, cabZ: 0.4 },
      suv: { body: 0.9, y: 0.78, cabH: 0.68, cabL: 0.62, cabZ: 0.35 },
      sports: { body: 0.52, y: 0.5, cabH: 0.42, cabL: 0.42, cabZ: 0.25 },
    }[kind as "car" | "sedan" | "taxi" | "hatch" | "suv" | "sports"];
    mesh(new THREE.BoxGeometry(w, style.body, len), paint, g, 0, style.y, 0);
    const roof = trim ? mat(trim, 0.35, 0.3) : paint;
    const cabY = style.y + style.body / 2 + style.cabH / 2;
    mesh(new THREE.BoxGeometry(w * 0.86, style.cabH, len * style.cabL), [paint, paint, roof, paint, glass, glass], g, 0, cabY, style.cabZ);
    if (kind === "sports") {
      const dark1 = mat("#111216", 0.6);
      mesh(new THREE.BoxGeometry(w, 0.06, 0.4), trim ? mat(trim, 0.4) : dark1, g, 0, style.y + style.body / 2 + 0.32, len / 2 - 0.25);
      for (const x of [-0.6, 0.6]) mesh(new THREE.BoxGeometry(0.07, 0.3, 0.15), dark1, g, x, style.y + style.body / 2 + 0.15, len / 2 - 0.25);
    }
    if (kind === "suv") mesh(new THREE.BoxGeometry(w * 0.8, 0.06, len * 0.5), mat("#2b2d31", 0.6, 0.4), g, 0, cabY + style.cabH / 2 + 0.06, style.cabZ);
    if (kind === "taxi") {
      mesh(new THREE.BoxGeometry(w + 0.01, 0.06, len), mat("#16161a", 0.5), g, 0, 0.98, 0);
      const sign = cachedTexture("city-taxi-sign", 64, 24, (c) => {
        c.fillStyle = "#fff6c4";
        c.fillRect(0, 0, 64, 24);
        centreText(c, "TAXI", 32, 13, 18, "#111", 60);
      });
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.2, 0.25), new THREE.MeshStandardMaterial({ map: sign, emissive: new THREE.Color(0x887722), emissiveIntensity: 0.4 }));
      s.position.set(0, 1.62, 0.2);
      g.add(s);
    }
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
  for (const side of [-1, 1]) {
    mesh(new THREE.BoxGeometry(0.3, 0.14, 0.04), tail, g, side * (w / 2 - 0.25), lightY, len / 2 + 0.01).name = "tail";
    const ind = mesh(new THREE.BoxGeometry(0.16, 0.12, 0.05), new THREE.MeshStandardMaterial({ color: 0x5a3a00, emissive: new THREE.Color(0xffa000), emissiveIntensity: 0 }), g, side * (w / 2 - 0.08), lightY + 0.16, len / 2 + 0.01);
    ind.name = side < 0 ? "indL" : "indR";
    mesh(new THREE.BoxGeometry(0.3, 0.14, 0.04), mat("#fff8e0", 0.2, 0, 1.2), g, side * (w / 2 - 0.25), lightY, -len / 2 - 0.01);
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

/** Street lamp for daytime: the night-time glow halo around the head is hidden. */
function dayLamp(arm: number, height: number) {
  const l = lamp3d(arm, "#fff3c4", height);
  l.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | undefined;
    if (m && m.blending === THREE.AdditiveBlending) o.visible = false;
  });
  return l;
}

/** Your car, for the chase and top cameras. */
function playerCar(spec: CarSpec) {
  return vehicle3d(spec.body === "taxi" ? "taxi" : spec.body, spec.color, { w: spec.w, len: spec.len }, spec.trim !== spec.color ? spec.trim : undefined);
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
  // Two sets of scenery in one scene: the avenue (Rush) and the car park (Parking). Only one is shown.
  const city = new THREE.Group();
  const lotRoot = new THREE.Group();
  const lot = new THREE.Group();
  scene.add(city, lotRoot);
  lotRoot.add(lot);

  const strips = [
    // Your three lanes: dashed lane lines, a solid white line by the footpath, yellow by the median.
    new ScrollStrip(city, -ROAD_HALF, ROAD_HALF, 0, -10, VIEW_DIST + 10, SEG, "city-road", (c, w, h) => {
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
    new ScrollStrip(city, MEDIAN_OUT, FAR_EDGE, 0, -10, VIEW_DIST + 10, SEG, "city-road-far", (c, w, h) => {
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
  strips.push(new ScrollStrip(city, MEDIAN_IN, MEDIAN_OUT, 0.18, -10, VIEW_DIST + 10, SEG, "city-median", kerbTex(true), 64, 64));
  strips.push(new ScrollStrip(city, WALK_L, -ROAD_HALF, 0.15, -10, VIEW_DIST + 10, 4, "city-walk", kerbTex(false), 64, 64));
  strips.push(new ScrollStrip(city, FAR_EDGE, WALK_R, 0.15, -10, VIEW_DIST + 10, 4, "city-walk", kerbTex(false), 64, 64));
  // Kerb faces so the footpaths and median read as raised.
  for (const x of [-ROAD_HALF, MEDIAN_IN, MEDIAN_OUT, FAR_EDGE]) {
    const k = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, VIEW_DIST + 20), mat("#c9c9c9", 0.8));
    k.position.set(x, 0.09, -(VIEW_DIST - 10) / 2);
    k.receiveShadow = true;
    city.add(k);
  }
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 500), mat("#6b6457", 1));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.03, -200);
  city.add(ground);

  const buildings = ([-1, 1] as const).map((side) => new Repeater(city, 13, side < 0 ? 0 : 6, (k) => building3d(k, side)));
  const lamps = new Repeater(city, 36, 0, () => {
    const g = new THREE.Group();
    g.add(dayLamp(-2.6, 8), dayLamp(2.6, 8));
    return g;
  });
  const walkLamps = new Repeater(city, 40, 18, () => dayLamp(2.4, 7));
  const trees = ([-1, 1] as const).map(() => new Repeater(city, 16, 8, tree3d));
  const pool = new Pool<Vehicle>(city, (kind, v) => vehicle3d(kind as VehicleKind, v.color));

  // Car park surroundings that stay the same every level: tarmac and buildings round the walls.
  const tarmac = new THREE.Mesh(new THREE.PlaneGeometry(70, 90), mat("#45464b", 0.95));
  tarmac.rotation.x = -Math.PI / 2;
  tarmac.position.set(0, 0, -26);
  tarmac.receiveShadow = true;
  lotRoot.add(tarmac);
  for (let k = 0; k < 6; k++) {
    for (const side of [-1, 1] as const) {
      const b = building3d(k * 7 + (side > 0 ? 3 : 0), side);
      b.position.set(side * 27.5, 0, 6 - k * 13);
      lotRoot.add(b);
    }
  }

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

  const updateCockpit = (steering: number, kmh: number, rpm: number) => {
    const wheel = pit.getObjectByName("wheel");
    if (wheel) wheel.rotation.z = -steering * 2.2;
    const needleSpeed = pit.getObjectByName("needleSpeed");
    if (needleSpeed) needleSpeed.rotation.z = Math.PI * 0.7 - Math.min(1, kmh / 200) * Math.PI * 1.4;
    const needleRpm = pit.getObjectByName("needleRpm");
    if (needleRpm) needleRpm.rotation.z = Math.PI * 0.7 - rpm * Math.PI * 1.4;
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
      // Your car's model and the bonnet colour follow the car you picked.
      if (meFor !== g.car.id) {
        if (me) scene.remove(me);
        me = playerCar(g.car);
        scene.add(me);
        meFor = g.car.id;
        const bonnet = pit.getObjectByName("bonnet") as THREE.Mesh | undefined;
        if (bonnet) (bonnet.material as THREE.MeshStandardMaterial).color.set(g.car.body === "taxi" ? g.car.trim : g.car.color);
      }
      const car = me!;
      car.traverse((m) => {
        if (m.name === "tail") ((m as THREE.Mesh).material as THREE.MeshStandardMaterial).emissiveIntensity = g.braking ? 3 : 0.7;
      });
      const shake = g.shake * 0.04;
      const park = g.mode === "park";
      city.visible = !park;
      lotRoot.visible = park;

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
        pit.visible = g.cam === 0;
        const fx = Math.sin(g.h);
        const fz = Math.cos(g.h);
        if (g.cam === 0) {
          // Driver's seat on the right of the car.
          const rx = Math.cos(g.h);
          const rz = -Math.sin(g.h);
          camera.position.set(g.x + rx * 0.38 - fx * 0.1, 1.12 + Math.sin(clock * 47) * shake, -(g.z + rz * 0.38 - fz * 0.1));
          camera.rotation.set(-0.06, -g.h, 0, "YXZ");
          updateCockpit(g.steering, g.kmh, g.engine.rpm);
        } else if (g.cam === 1) {
          camera.position.copy(toWorld(g.x - fx * 8.5, 5.2, g.z - fz * 8.5, tmp));
          camera.lookAt(toWorld(g.x + fx * 4, 0.5, g.z + fz * 4, tmp2));
        } else {
          // From above, looking a little ahead of the car so the bay is in view.
          camera.position.copy(toWorld(g.x - fx * 4, 26, g.z - fz * 4, tmp));
          camera.lookAt(toWorld(g.x + fx * 7, 0, g.z + fz * 7, tmp2));
        }
      } else {
        const d = g.distance;
        for (const s of strips) s.scroll(d);
        buildings.forEach((rep, i) => rep.update(d, -12, VIEW_DIST, () => "b", (o, z) => o.position.set(i ? WALK_R + 0.5 : WALK_L - 0.5, 0, -z)));
        lamps.update(d, -6, VIEW_DIST, () => "l", (o, z) => o.position.set((MEDIAN_IN + MEDIAN_OUT) / 2, 0.18, -z));
        walkLamps.update(d, -6, VIEW_DIST, () => "l", (o, z) => o.position.set(WALK_L + 0.6, 0.15, -z));
        trees.forEach((rep, i) => rep.update(d, -8, VIEW_DIST * 0.8, () => "t", (o, z) => o.position.set(i ? WALK_R - 1 : WALK_L + 1.4, 0.15, -z)));

        const blinkOn = Math.sin(clock * 9) > 0;
        for (const v of g.traffic) {
          if (v.z > VIEW_DIST + 10 || v.z < -40) continue;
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

        // Your car: hidden in the driver's seat, seen from behind in the chase view.
        const chase = g.cam === 1;
        car.visible = chase && !(g.invulnT > 0 && Math.sin(clock * 30) > 0.3);
        car.position.set(g.x, 0, 0);
        car.rotation.y = -g.yaw;
        pit.visible = !chase;
        if (chase) {
          const portrait = W.view.w < W.view.h;
          camera.position.set(g.x * 0.85, portrait ? 4.6 : 3.4, portrait ? 9.5 : 7.6);
          camera.rotation.set(0, 0, 0);
          camera.lookAt(toWorld(g.x * 0.9, 1.0, 16, tmp));
        } else {
          // Right-hand drive: you sit on the right side of the car.
          camera.position.set(g.x + 0.38 + Math.sin(clock * 47) * shake, 1.12 + Math.sin(clock * 61) * shake + Math.sin(clock * 18) * 0.004 * (g.v / 30), 0.25);
          camera.rotation.set(-0.02, -g.yaw, -g.steering * Math.min(1, g.v / 40) * 0.02, "YXZ");
          updateCockpit(g.steering, g.kmh, g.engine.rpm);
        }
      }
      void baseFov;
      renderer.render(scene, camera);
    },
    dispose() {
      disposeTree(scene);
      renderer.dispose();
      // Free the GPU context when the page is gone; not while React dev mode remounts and reuses the canvas.
      if (!renderer.domElement.isConnected) renderer.forceContextLoss();
    },
  };
}
