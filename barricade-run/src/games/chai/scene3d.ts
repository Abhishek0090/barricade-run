import * as THREE from "three";

import { buildRig, cachedTexture, centreText, disposeTree, mat, mesh, type Rig, type RigLook, runPose, setPose, standPose } from "../shared/rig3d";
import type { Scene3D } from "../shared/types";
import { createWorld } from "../shared/world3d";

import { BACK_Z, BIN, type ChaiGame, COUNTER_SPOTS_X, COUNTER_Z, type Customer, EYE, FOOD_ORDER, type Food, FOODS, FRONT_Z, type Passing, passingX, SHELVES, SLOT_X, STOVE_X, targetPos } from "./engine";

/** Station Chaiwala in 3D: a food stall on platform 1, passengers at the counter, trains behind them. */

/** Track 1 (your stopping trains) runs beside platform 1; 2 and 3 are through lines; platform 2 is an island; then track 4. */
const TRACK_Z = 8.4;
const TRACKS: Record<1 | 2 | 3 | 4, number> = { 1: 8.4, 2: 12.9, 3: 17.4, 4: 30.6 };
const P2 = { z0: 20.6, z1: 27.4 };

/** You, the chaiwala: young, light-blue shirt. In first person only your hands and sleeves show. */
const CHAIWALA: RigLook = {
  skin: "#b97a4c",
  top: "#8ecae6",
  trunks: "#3d405b",
  shins: "#3d405b",
  sleeves: true,
  boots: "#5c3b22",
  hair: "short",
  hairColor: "#141010",
  mustache: true,
  belly: false,
  glasses: false,
  jacket: false,
  extra: "none",
  size: 1,
};

const COMMUTERS: Partial<RigLook>[] = [
  { top: "#e76f51", hair: "short", trunks: "#264653" },
  { top: "#f4f1de", hair: "ponytail", trunks: "#9d4edd", hairColor: "#1b1b1b" },
  { top: "#2a9d8f", hair: "cap", trunks: "#3d405b" },
  { top: "#ffb703", hair: "bald", trunks: "#6c584c", mustache: true },
  { top: "#d62828", hair: "turban", trunks: "#1d3557", mustache: true },
  { top: "#8338ec", hair: "ponytail", trunks: "#2b2d42", hairColor: "#3b2414" },
  { top: "#ffffff", hair: "short", trunks: "#495057", glasses: true, backpack: "#1d3557" },
  { top: "#90be6d", hair: "short", trunks: "#3a3a3a", backpack: "#c1121f" },
];
const SKINS = ["#c98d5a", "#8d5a3a", "#e0b48a", "#a8693d", "#6b4429"];

function commuterLook(seed: number): RigLook {
  const base = COMMUTERS[seed % COMMUTERS.length];
  return {
    skin: SKINS[(seed >> 3) % SKINS.length],
    top: "#ccc",
    trunks: "#333",
    shins: base.trunks ?? "#333",
    sleeves: seed % 2 === 0,
    boots: "#2b2b2b",
    hair: "short",
    hairColor: "#141010",
    mustache: false,
    belly: seed % 5 === 0,
    glasses: false,
    jacket: false,
    extra: "none",
    size: 0.95 + ((seed >> 2) % 3) * 0.04,
    ...base,
  } as RigLook;
}

/** Each stove and what cooks on it. Returns the group plus named parts that change with its state. */
function stove3d(food: Food) {
  const g = new THREE.Group();
  const steel = mat("#b8bec6", 0.3, 0.8);
  const black = mat("#1c1c1f", 0.6, 0.4);
  // Gas burner on the counter, with a flame that shows while cooking.
  mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.12, 18), black, g, 0, 0.06, 0);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.3, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xff7b1c, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
  flame.position.y = 0.2;
  flame.name = "flame";
  g.add(flame);
  const food3d = new THREE.Group();
  food3d.name = "food";
  if (food === "chai") {
    // Kettle-pan of chai.
    mesh(new THREE.CylinderGeometry(0.3, 0.26, 0.3, 18), steel, g, 0, 0.3, 0);
    const handle = mesh(new THREE.BoxGeometry(0.45, 0.04, 0.05), black, g, 0.45, 0.4, 0);
    handle.castShadow = false;
    mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.02, 18), mat("#a0522d", 0.4), food3d, 0, 0.44, 0);
  } else if (food === "vadapav") {
    // Kadhai of oil with vadas.
    const kadhai = mesh(new THREE.SphereGeometry(0.4, 18, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), black, g, 0, 0.5, 0);
    kadhai.scale.y = 0.6;
    mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.02, 18), mat("#c98b2b", 0.2, 0.1), g, 0, 0.47, 0);
    for (const [x, z] of [
      [-0.13, 0.05],
      [0.12, -0.08],
      [0.06, 0.15],
    ])
      mesh(new THREE.SphereGeometry(0.1, 10, 8), mat("#b86b1f", 0.6), food3d, x, 0.5, z);
  } else if (food === "maggi") {
    mesh(new THREE.CylinderGeometry(0.28, 0.25, 0.36, 18), mat("#c1121f", 0.4, 0.3), g, 0, 0.33, 0);
    mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.03, 18), mat("#f4d35e", 0.6), food3d, 0, 0.5, 0);
  } else if (food === "poha") {
    const pan = mesh(new THREE.CylinderGeometry(0.42, 0.3, 0.14, 20), black, g, 0, 0.24, 0);
    pan.castShadow = true;
    mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 20), mat("#f2c230", 0.7), food3d, 0, 0.32, 0);
    for (let i = 0; i < 6; i++) mesh(new THREE.BoxGeometry(0.05, 0.02, 0.03), mat("#2f9e44"), food3d, Math.cos(i) * 0.2, 0.36, Math.sin(i * 1.7) * 0.2);
  } else if (food === "samosa") {
    const kadhai = mesh(new THREE.SphereGeometry(0.4, 18, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), black, g, 0, 0.5, 0);
    kadhai.scale.y = 0.6;
    mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.02, 18), mat("#c98b2b", 0.2, 0.1), g, 0, 0.47, 0);
    for (const [x, z] of [
      [-0.14, 0],
      [0.12, -0.1],
      [0.05, 0.14],
    ])
      mesh(new THREE.ConeGeometry(0.11, 0.18, 3), mat("#d9963a", 0.6), food3d, x, 0.54, z).rotation.z = Math.PI / 2;
  } else if (food === "coffee") {
    // Brass filter on a small stove, with a steel tumbler beside it.
    mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.4, 16), mat("#c9a227", 0.3, 0.8), g, 0, 0.35, 0);
    mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 16), mat("#b08d1e", 0.3, 0.8), g, 0, 0.57, 0);
    mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.18, 12), steel, food3d, 0.27, 0.12, 0.1);
    mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.02, 12), mat("#c8a27a", 0.5), food3d, 0.27, 0.21, 0.1);
  } else if (food === "omelette") {
    // Flat tawa with an omelette and bread.
    mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.04, 22), black, g, 0, 0.18, 0);
    mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.02, 18), mat("#f6d55c", 0.7), food3d, -0.06, 0.21, 0);
    mesh(new THREE.BoxGeometry(0.16, 0.04, 0.16), mat("#e8c48a", 0.8), food3d, 0.2, 0.22, 0.12);
  } else {
    // Idli steamer: stacked steel plates.
    for (let i = 0; i < 3; i++) mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 18), steel, g, 0, 0.2 + i * 0.13, 0);
    mesh(new THREE.SphereGeometry(0.08, 8, 6), steel, g, 0, 0.62, 0);
    for (const x of [-0.12, 0.12]) mesh(new THREE.SphereGeometry(0.09, 10, 6), mat("#fbf8ef", 0.8), food3d, x, 0.62, 0.22).scale.y = 0.5;
  }
  g.add(food3d);
  // Steam (cooking) and smoke (burnt): a few puffs that drift up.
  const puffs: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false }));
    g.add(p);
    puffs.push(p);
  }
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.48, 28), new THREE.MeshBasicMaterial({ color: 0x3fd17a, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  g.add(ring);
  // A cloth over stoves you have not bought yet.
  const cover = new THREE.Group();
  mesh(new THREE.BoxGeometry(0.86, 0.6, 0.86), mat("#8d7b68", 0.95), cover, 0, 0.3, 0);
  const tag = new THREE.Mesh(
    new THREE.PlaneGeometry(0.7, 0.2),
    new THREE.MeshBasicMaterial({
      map: cachedTexture("chai-locked", 160, 48, (c) => {
        c.fillStyle = "#3a2410";
        c.fillRect(0, 0, 160, 48);
        centreText(c, "LOCKED", 80, 26, 26, "#ffd166", 150);
      }),
    }),
  );
  tag.position.set(0, 0.35, 0.44);
  cover.add(tag);
  g.add(cover);
  return { g, flame, food3d, puffs, ring, cover };
}

/** One plate of each dish, for the counter. */
function plate3d(food: Food) {
  const g = new THREE.Group();
  if (food === "chai") {
    mesh(new THREE.CylinderGeometry(0.07, 0.055, 0.16, 12), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, roughness: 0.1 }), g, 0, 0.08, 0);
    mesh(new THREE.CylinderGeometry(0.062, 0.055, 0.11, 12), mat("#b5651d", 0.4), g, 0, 0.06, 0);
  } else if (food === "vadapav") {
    mesh(new THREE.SphereGeometry(0.13, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat("#e0a55b", 0.7), g, 0, 0.1, 0);
    mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 12), mat("#c97a1e", 0.6), g, 0, 0.07, 0);
    mesh(new THREE.CylinderGeometry(0.13, 0.12, 0.05, 12), mat("#e8b06a", 0.7), g, 0, 0.025, 0);
  } else if (food === "maggi") {
    mesh(new THREE.CylinderGeometry(0.14, 0.09, 0.1, 14), mat("#d62828", 0.5), g, 0, 0.05, 0);
    mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.02, 14), mat("#f4d35e", 0.6), g, 0, 0.1, 0);
  } else if (food === "poha") {
    mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.03, 16), mat("#f1f1f1", 0.5), g, 0, 0.015, 0);
    mesh(new THREE.SphereGeometry(0.11, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat("#f2c230", 0.7), g, 0, 0.03, 0).scale.y = 0.5;
  } else if (food === "samosa") {
    mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.02, 16), mat("#f1f1f1", 0.5), g, 0, 0.01, 0);
    for (const x of [-0.06, 0.07]) mesh(new THREE.ConeGeometry(0.07, 0.12, 3), mat("#d9963a", 0.6), g, x, 0.05, 0).rotation.z = Math.PI / 2;
  } else if (food === "coffee") {
    mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.04, 14), mat("#c9ccd1", 0.25, 0.8), g, 0, 0.02, 0);
    mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.14, 12), mat("#dfe2e6", 0.25, 0.8), g, 0, 0.1, 0);
    mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.01, 12), mat("#c8a27a", 0.5), g, 0, 0.17, 0);
  } else if (food === "omelette") {
    mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.02, 16), mat("#f1f1f1", 0.5), g, 0, 0.01, 0);
    mesh(new THREE.BoxGeometry(0.2, 0.05, 0.15), mat("#e8c48a", 0.8), g, 0, 0.04, 0);
    mesh(new THREE.BoxGeometry(0.18, 0.02, 0.13), mat("#f6d55c", 0.7), g, 0, 0.075, 0);
  } else {
    mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.03, 16), mat("#c9ccd1", 0.3, 0.7), g, 0, 0.015, 0);
    mesh(new THREE.SphereGeometry(0.07, 10, 6), mat("#fbf8ef", 0.8), g, -0.07, 0.04, 0).scale.y = 0.55;
    mesh(new THREE.TorusGeometry(0.05, 0.025, 6, 12), mat("#b8742a", 0.6), g, 0.08, 0.04, 0).rotation.x = Math.PI / 2;
  }
  return g;
}

function board(text: string, sub: string, w: number, h: number) {
  const tex = cachedTexture(`chai-board|${text}|${sub}`, 512, 160, (c) => {
    c.fillStyle = "#f2c200";
    c.fillRect(0, 0, 512, 160);
    c.strokeStyle = "#111";
    c.lineWidth = 8;
    c.strokeRect(6, 6, 500, 148);
    centreText(c, text, 256, 58, 52, "#111", 480);
    centreText(c, sub, 256, 118, 36, "#111", 480);
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
}

/** Coach colours: maroon local, blue express, red-and-white superfast, green mail. */
const LIVERIES = [
  { body: "#7d1f22", band: "#f1e3c6", roof: "#6a1a1d" },
  { body: "#1d4e89", band: "#e9ecef", roof: "#1b3a63" },
  { body: "#c1121f", band: "#f8f9fa", roof: "#8f0d17" },
  { body: "#2d6a4f", band: "#ffd166", roof: "#1f4d39" },
];

/** A coach: long body with windows and doors, in one of the liveries. */
function coach3d(len: number, livery = 0) {
  const L = LIVERIES[livery % LIVERIES.length];
  const g = new THREE.Group();
  const tex = cachedTexture(`chai-coach|${livery}`, 512, 128, (c) => {
    c.fillStyle = L.body;
    c.fillRect(0, 0, 512, 128);
    c.fillStyle = L.band;
    c.fillRect(0, 34, 512, 34);
    c.fillStyle = "#1c2430";
    for (let x = 24; x < 512; x += 44) c.fillRect(x, 38, 30, 26);
    c.fillStyle = "rgba(0,0,0,0.35)";
    for (const x of [70, 250, 430]) c.fillRect(x, 20, 34, 100);
  });
  // Roof seen from above: a band and vents, so it reads as a coach.
  const roofTex = cachedTexture(`chai-coach-roof|${livery}`, 256, 64, (c) => {
    c.fillStyle = L.roof;
    c.fillRect(0, 0, 256, 64);
    c.fillStyle = L.band;
    c.fillRect(0, 26, 256, 12);
    c.fillStyle = "rgba(0,0,0,0.35)";
    for (let x = 16; x < 256; x += 48) c.fillRect(x, 8, 20, 10);
  });
  const side = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(len, 3.2, 3), [mat(L.body, 0.6), mat(L.body, 0.6), new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.7 }), mat("#222", 0.8), side, side]);
  body.position.y = 1.9;
  body.castShadow = true;
  g.add(body);
  for (const x of [-len / 2 + 3, len / 2 - 3]) mesh(new THREE.BoxGeometry(2.4, 0.6, 2.4), mat("#1b1b1f", 0.7), g, x, 0.3, 0);
  return g;
}

/** A locomotive with a sloped nose, facing +x. */
function loco3d(livery: number) {
  const L = LIVERIES[livery % LIVERIES.length];
  const g = new THREE.Group();
  mesh(new THREE.BoxGeometry(17, 3.4, 3.1), mat(L.body, 0.45, 0.2), g, 0, 2.0, 0);
  mesh(new THREE.BoxGeometry(17.05, 0.5, 3.15), mat(L.band, 0.5), g, 0, 1.6, 0);
  const nose = mesh(new THREE.BoxGeometry(2, 2.2, 3.05), mat(L.body, 0.45, 0.2), g, 9, 1.5, 0);
  nose.rotation.z = -0.35;
  mesh(new THREE.BoxGeometry(0.1, 0.9, 2.4), new THREE.MeshStandardMaterial({ color: 0x15202e, roughness: 0.1, metalness: 0.5 }), g, 8.55, 2.9, 0);
  mesh(new THREE.SphereGeometry(0.25, 10, 8), mat("#fff8d6", 0.2, 0, 2.5), g, 9.6, 1.3, 0);
  for (const x of [-5, 5]) mesh(new THREE.BoxGeometry(3, 0.7, 2.4), mat("#1b1b1f", 0.7), g, x, 0.35, 0);
  return g;
}

/** A whole train: locomotive at the front (+x end) and coaches behind it. */
function train3d(coaches: number, livery: number, local: boolean) {
  const g = new THREE.Group();
  const COACH = 20;
  const front = local ? coach3d(COACH - 0.6, livery) : loco3d(livery);
  front.position.x = local ? -COACH / 2 : -8.5;
  g.add(front);
  for (let i = 0; i < coaches; i++) {
    const c = coach3d(COACH - 0.6, livery);
    c.position.x = -(local ? 1.5 : 0.9) * COACH - i * COACH + (local ? 0 : 1.5);
    g.add(c);
  }
  return g;
}

export async function createChaiScene(canvas: HTMLCanvasElement): Promise<Scene3D<ChaiGame>> {
  const W = createWorld(canvas, {
    sky: { top: "#5d9bd6", mid: "#b9d6ee", low: "#f3e6cf", far: "#a3a9b5", near: "#7d8494", day: true },
    fog: 0xe8dcc6,
    fogNear: 40,
    fogFar: 160,
    hemiSky: 0xfff3dd,
    hemiGround: 0x6b5a48,
    hemi: 1.2,
    sun: 0xfff0d8,
    sunIntensity: 2.0,
    sunPos: [-8, 18, 10],
    exposure: 1.05,
    env: 0.45,
  });
  const { scene, camera, renderer } = W;

  // Platform 1, the track bed with four tracks, and island platform 2 beyond.
  const tiles = cachedTexture("chai-tiles", 128, 128, (c) => {
    c.fillStyle = "#c9c2b4";
    c.fillRect(0, 0, 128, 128);
    c.strokeStyle = "rgba(0,0,0,0.12)";
    c.lineWidth = 2;
    for (let i = 0; i <= 128; i += 32) {
      c.beginPath();
      c.moveTo(i, 0);
      c.lineTo(i, 128);
      c.moveTo(0, i);
      c.lineTo(128, i);
      c.stroke();
    }
  });
  tiles.wrapS = THREE.RepeatWrapping;
  tiles.wrapT = THREE.RepeatWrapping;
  tiles.repeat.set(50, 6);
  const LEN = 220;
  const platform = new THREE.Mesh(new THREE.BoxGeometry(LEN, 1, 12), new THREE.MeshStandardMaterial({ map: tiles, roughness: 0.9 }));
  platform.position.set(0, -0.5, 0.6);
  platform.receiveShadow = true;
  scene.add(platform);
  mesh(new THREE.BoxGeometry(LEN, 0.02, 0.35), mat("#f2c200", 0.6), scene, 0, 0.01, 6.1);
  const bed = new THREE.Mesh(new THREE.BoxGeometry(LEN + 200, 0.4, 40), mat("#6d655a", 1));
  bed.position.set(0, -1.1, 20);
  bed.receiveShadow = true;
  scene.add(bed);
  const rail = mat("#9aa0a6", 0.3, 0.8);
  const sleeperGeo = new THREE.BoxGeometry(0.25, 0.1, 2.2);
  const sleeperMat = mat("#5b4a3a", 0.9);
  for (const tz of Object.values(TRACKS)) {
    for (const dz of [-0.75, 0.75]) mesh(new THREE.BoxGeometry(LEN + 200, 0.15, 0.1), rail, scene, 0, -0.82, tz + dz);
    const sleepers = new THREE.InstancedMesh(sleeperGeo, sleeperMat, 300);
    const o = new THREE.Object3D();
    for (let i = 0; i < 300; i++) {
      o.position.set(-180 + i * 1.2, -0.88, tz);
      o.updateMatrix();
      sleepers.setMatrixAt(i, o.matrix);
    }
    sleepers.receiveShadow = true;
    scene.add(sleepers);
  }
  const p2 = new THREE.Mesh(new THREE.BoxGeometry(LEN, 1, P2.z1 - P2.z0), new THREE.MeshStandardMaterial({ map: tiles, roughness: 0.9 }));
  p2.position.set(0, -0.5, (P2.z0 + P2.z1) / 2);
  p2.receiveShadow = true;
  scene.add(p2);
  for (const z of [P2.z0 + 0.3, P2.z1 - 0.3]) mesh(new THREE.BoxGeometry(LEN, 0.02, 0.3), mat("#f2c200", 0.6), scene, 0, 0.01, z);

  // Station building behind the stall: a long two-storey front, name boards, clock and a display board.
  mesh(new THREE.BoxGeometry(LEN, 12, 0.5), mat("#e9d8b4", 0.9), scene, 0, 6, -4.6);
  mesh(new THREE.BoxGeometry(LEN, 1.2, 0.55), mat("#8c2f39", 0.8), scene, 0, 0.6, -4.55);
  const winTex = cachedTexture("chai-arches", 256, 128, (c) => {
    c.fillStyle = "#e9d8b4";
    c.fillRect(0, 0, 256, 128);
    c.fillStyle = "#6b4a2f";
    for (let x = 16; x < 256; x += 64) {
      c.beginPath();
      c.moveTo(x, 120);
      c.lineTo(x, 50);
      c.arc(x + 16, 50, 16, Math.PI, 0);
      c.lineTo(x + 32, 120);
      c.fill();
    }
  });
  winTex.wrapS = THREE.RepeatWrapping;
  winTex.repeat.set(LEN / 16, 1);
  const upper = new THREE.Mesh(new THREE.PlaneGeometry(LEN, 4), new THREE.MeshStandardMaterial({ map: winTex, roughness: 0.9 }));
  upper.position.set(0, 9.8, -4.3);
  scene.add(upper);
  for (const x of [-30, -7.5, 8.5, 30]) {
    const name = board("चाय नगर जंक्शन", "CHAI NAGAR JN.", 5.2, 1.6);
    name.position.set(x, 5.4, -4.3);
    scene.add(name);
  }
  const display = cachedTexture("chai-display", 512, 160, (c) => {
    c.fillStyle = "#0b0d12";
    c.fillRect(0, 0, 512, 160);
    c.font = "bold 26px monospace";
    c.fillStyle = "#ffb000";
    const rows = ["12101 CHAI NAGAR EXP  PF 1  ON TIME", "22105 DECCAN SUPERFAST PF 3  RUN THRU", "11029 COASTAL MAIL    PF 2  LATE 10M", "90012 LOCAL FAST      PF 1  2 MIN"];
    rows.forEach((r, i) => c.fillText(r, 14, 36 + i * 36));
  });
  const disp = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.9), new THREE.MeshBasicMaterial({ map: display, toneMapped: false }));
  disp.position.set(-16, 4.6, -4.3);
  scene.add(disp);
  const clockFace = new THREE.Mesh(
    new THREE.CircleGeometry(0.6, 28),
    new THREE.MeshStandardMaterial({
      map: cachedTexture("chai-clock", 128, 128, (c) => {
        c.fillStyle = "#fff";
        c.beginPath();
        c.arc(64, 64, 62, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = "#111";
        c.lineWidth = 6;
        c.stroke();
        c.beginPath();
        c.moveTo(64, 64);
        c.lineTo(64, 22);
        c.moveTo(64, 64);
        c.lineTo(94, 70);
        c.stroke();
      }),
    }),
  );
  clockFace.position.set(1, 6.3, -4.3);
  scene.add(clockFace);

  // A long platform roof on two rows of pillars, kept clear of the stall's front.
  const roofMat = mat("#5d6d7e", 0.6, 0.4);
  const pillarMat = mat("#2f4f6f", 0.5, 0.3);
  const roof1 = new THREE.Mesh(new THREE.BoxGeometry(LEN, 0.3, 11), roofMat);
  roof1.position.set(0, 7.6, 0.8);
  roof1.receiveShadow = true;
  scene.add(roof1);
  for (let x = -96; x <= 96; x += 12) {
    if (Math.abs(x) < 7) continue;
    mesh(new THREE.CylinderGeometry(0.2, 0.22, 7.6, 10), pillarMat, scene, x, 3.8, 4.8);
  }
  // Platform 2's own roof and pillars.
  const roof2 = new THREE.Mesh(new THREE.BoxGeometry(LEN, 0.3, 7.5), roofMat);
  roof2.position.set(0, 6.6, (P2.z0 + P2.z1) / 2);
  scene.add(roof2);
  for (let x = -96; x <= 96; x += 12) mesh(new THREE.CylinderGeometry(0.2, 0.22, 6.6, 10), pillarMat, scene, x, 3.3, (P2.z0 + P2.z1) / 2);
  for (const x of [-20, 6, 32]) {
    const nb = board("चाय नगर जंक्शन", "CHAI NAGAR JN.", 4.2, 1.3);
    nb.position.set(x, 3.8, P2.z0 + 0.4);
    nb.rotation.y = Math.PI;
    scene.add(nb);
  }

  // A foot-over-bridge across all the tracks, with stairs down to both platforms.
  const fob = new THREE.Group();
  const fobMat = mat("#7b8794", 0.6, 0.3);
  mesh(new THREE.BoxGeometry(4, 0.4, 32), fobMat, fob, 0, 8.6, 12);
  for (const side of [-1, 1]) mesh(new THREE.BoxGeometry(0.1, 1.1, 32), mat("#e9ecef", 0.5), fob, side * 1.95, 9.35, 12);
  for (const z of [-2.5, 26]) {
    const stairs = mesh(new THREE.BoxGeometry(3, 0.3, 11), fobMat, fob, 0, 4.3, z === -2.5 ? 1.5 : 22);
    stairs.rotation.x = z === -2.5 ? -0.68 : 0.68;
  }
  for (const z of [6.3, 10.6, 15.1, 19.6]) mesh(new THREE.BoxGeometry(0.4, 8.6, 0.4), fobMat, fob, 0, 4.3, z);
  fob.position.x = -28;
  scene.add(fob);

  // Benches and signal posts.
  for (const x of [-14, -10, 12, 16, 24, -24]) {
    const b = new THREE.Group();
    mesh(new THREE.BoxGeometry(2, 0.1, 0.5), mat("#2a9d8f", 0.6), b, 0, 0.5, 0);
    mesh(new THREE.BoxGeometry(2, 0.5, 0.08), mat("#2a9d8f", 0.6), b, 0, 0.8, -0.25);
    for (const lx of [-0.9, 0.9]) mesh(new THREE.BoxGeometry(0.08, 0.5, 0.45), mat("#333", 0.6), b, lx, 0.25, 0);
    b.position.set(x, 0, 3.2);
    scene.add(b);
  }
  const signals: THREE.MeshStandardMaterial[] = [];
  for (const tz of Object.values(TRACKS)) {
    const post = new THREE.Group();
    mesh(new THREE.CylinderGeometry(0.1, 0.1, 5, 8), mat("#222", 0.5), post, 0, 2.5, 0);
    mesh(new THREE.BoxGeometry(0.5, 1.1, 0.4), mat("#111", 0.5), post, 0, 5, 0);
    const lamp = new THREE.MeshStandardMaterial({ color: 0x220000, emissive: new THREE.Color(0xff2020), emissiveIntensity: 2 });
    signals.push(lamp);
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), lamp);
    l.position.set(0, 5.2, 0.22);
    post.add(l);
    post.position.set(60, -0.8, tz - 1.8);
    scene.add(post);
  }

  // The stall: back counter with stoves, front counter for serving, signboard over the back.
  const wood = mat("#8a5a2b", 0.8);
  mesh(new THREE.BoxGeometry(8.4, 1, 1.1), wood, scene, 0, 0.5, BACK_Z);
  mesh(new THREE.BoxGeometry(8.4, 0.06, 1.2), mat("#b8bec6", 0.3, 0.7), scene, 0, 1.03, BACK_Z);
  mesh(new THREE.BoxGeometry(8.6, 1.05, 0.7), wood, scene, 0, 0.52, FRONT_Z);
  mesh(new THREE.BoxGeometry(8.8, 0.08, 0.85), mat("#d9a066", 0.6), scene, 0, 1.08, FRONT_Z);
  for (const x of [-4.3, 4.3]) mesh(new THREE.BoxGeometry(0.14, 3.6, 0.14), mat("#5b3a1e", 0.7), scene, x, 1.8, BACK_Z - 0.5);
  const sign = cachedTexture("chai-sign", 512, 128, (c) => {
    const grd = c.createLinearGradient(0, 0, 512, 0);
    grd.addColorStop(0, "#d62828");
    grd.addColorStop(1, "#f77f00");
    c.fillStyle = grd;
    c.fillRect(0, 0, 512, 128);
    centreText(c, "STATION CHAIWALA", 256, 46, 50, "#fff", 490);
    centreText(c, "चाय • वडा पाव • मैगी • पोहा • इडली", 256, 98, 30, "#fff3c4", 490);
  });
  const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 2.1), new THREE.MeshStandardMaterial({ map: sign, roughness: 0.6 }));
  signMesh.position.set(0, 3.2, BACK_Z - 0.55);
  scene.add(signMesh);
  // Striped awning strip above the sign.
  const awn = cachedTexture("chai-awning", 128, 16, (c) => {
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 ? "#fff" : "#c1121f";
      c.fillRect(i * 16, 0, 16, 16);
    }
  });
  awn.wrapS = THREE.RepeatWrapping;
  awn.repeat.set(4, 1);
  const awning = new THREE.Mesh(new THREE.BoxGeometry(9, 0.4, 0.9), new THREE.MeshStandardMaterial({ map: awn }));
  awning.position.set(0, 4.4, BACK_Z - 0.3);
  awning.rotation.x = 0.35;
  scene.add(awning);

  const stoves = FOOD_ORDER.map((food, i) => {
    const s = stove3d(food);
    s.g.position.set(STOVE_X[i], 1.06, BACK_Z);
    // Eight stoves share the counter, so each is a little smaller.
    s.g.scale.setScalar(0.82);
    scene.add(s.g);
    return s;
  });

  // Counter spots: a mat for each, and a dish model for every food (only the one placed shows).
  const spotDishes = COUNTER_SPOTS_X.map((x) => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.26, 20), mat("#7a4a22", 0.8));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 1.125, FRONT_Z);
    scene.add(m);
    const byFood = new Map<Food, THREE.Group>();
    for (const f of FOOD_ORDER) {
      const d = plate3d(f);
      d.scale.setScalar(1.3);
      d.position.set(x, 1.13, FRONT_Z);
      d.visible = false;
      scene.add(d);
      byFood.set(f, d);
    }
    return byFood;
  });

  // Side counters with ingredient crates, and the dustbin.
  for (const side of [-1, 1]) mesh(new THREE.BoxGeometry(0.8, 1, 2.7), mat("#7a4f26", 0.8), scene, side * 4.5, 0.5, -0.1);
  const rawColors: Record<Food, string> = {
    chai: "#6b3e1e",
    vadapav: "#e9c46a",
    maggi: "#f4d35e",
    poha: "#f2c230",
    idli: "#f8f4e8",
    samosa: "#f1e3c6",
    coffee: "#4a2c17",
    omelette: "#fdfdf8",
  };
  for (const sh of SHELVES) {
    const crate = new THREE.Group();
    mesh(new THREE.BoxGeometry(0.6, 0.3, 0.6), mat("#a26d38", 0.85), crate, 0, 0.15, 0);
    for (let k = 0; k < 4; k++) mesh(new THREE.SphereGeometry(0.11, 8, 6), mat(rawColors[sh.food], 0.8), crate, (k % 2 ? 0.13 : -0.13), 0.32, k < 2 ? -0.13 : 0.13).scale.y = 0.6;
    const label = cachedTexture(`chai-raw|${sh.food}`, 192, 48, (c) => {
      c.fillStyle = "#fff8e7";
      c.fillRect(0, 0, 192, 48);
      centreText(c, FOODS[sh.food].raw.toUpperCase(), 96, 26, 22, "#3a2410", 184);
    });
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.15), new THREE.MeshBasicMaterial({ map: label }));
    tag.position.set(-Math.sign(sh.x) * 0.31, 0.16, 0);
    tag.rotation.y = -Math.sign(sh.x) * (Math.PI / 2);
    crate.add(tag);
    crate.position.set(sh.x, 1.0, sh.z);
    scene.add(crate);
  }
  const bin = new THREE.Group();
  mesh(new THREE.CylinderGeometry(0.3, 0.25, 0.8, 16, 1, true), mat("#2a9d8f", 0.6), bin, 0, 0.4, 0);
  mesh(new THREE.TorusGeometry(0.3, 0.03, 6, 20), mat("#1d6f66", 0.5), bin, 0, 0.8, 0).rotation.x = Math.PI / 2;
  bin.position.set(BIN.x, 0, BIN.z);
  scene.add(bin);

  // Your hands, fixed to the camera, holding whatever you carry.
  const hands = new THREE.Group();
  const sleeve = mat(CHAIWALA.top, 0.8);
  const skin = mat(CHAIWALA.skin, 0.7);
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.45, 10), sleeve, arm, 0, 0, 0).rotation.x = Math.PI / 2;
    mesh(new THREE.SphereGeometry(0.06, 10, 8), skin, arm, 0, 0, -0.26);
    arm.position.set(side * 0.2, -0.34, -0.42);
    arm.name = side < 0 ? "armL" : "armR";
    hands.add(arm);
  }
  const heldDish = new Map<Food, THREE.Group>();
  const heldRaw = new Map<Food, THREE.Group>();
  for (const f of FOOD_ORDER) {
    const d = plate3d(f);
    d.scale.setScalar(1.1);
    d.position.set(0, -0.34, -0.62);
    hands.add(d);
    heldDish.set(f, d);
    const r = new THREE.Group();
    mesh(new THREE.BoxGeometry(0.22, 0.14, 0.16), mat(rawColors[f], 0.8), r, 0, 0, 0);
    mesh(new THREE.BoxGeometry(0.23, 0.04, 0.17), mat("#c1121f", 0.6), r, 0, 0.03, 0);
    r.position.set(0, -0.3, -0.6);
    hands.add(r);
    heldRaw.set(f, r);
  }
  hands.traverse((o) => {
    o.castShadow = false;
  });
  camera.add(hands);
  scene.add(camera);
  camera.near = 0.05;
  camera.rotation.order = "YXZ";

  // A glowing ring on whatever the crosshair is on.
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 40), new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.9, depthTest: false, side: THREE.DoubleSide }));
  marker.renderOrder = 10;
  scene.add(marker);

  // Passengers.
  const people = new Map<Customer, Rig>();

  // The train: six coaches that slide in from the right, stop, and leave to the left.
  // Your stopping train on track 1 (a maroon local), and the through trains on the other tracks.
  const train = train3d(6, 0, true);
  train.position.set(0, -0.85, TRACK_Z);
  scene.add(train);
  const passing = new Map<Passing, THREE.Group>();

  // Passengers milling about on both platforms (scenery only).
  const walkers = Array.from({ length: 18 }, (_, i) => {
    const r = buildRig(commuterLook(i * 37 + 5));
    const onP2 = i >= 11;
    scene.add(r.outer);
    return { r, z: onP2 ? P2.z0 + 1.5 + (i % 3) * 1.6 : 3.9 + (i % 3) * 0.7, speed: (0.8 + (i % 4) * 0.15) * (i % 2 ? 1 : -1), offset: i * 23, standing: onP2 && i % 2 === 0 };
  });

  const view = { w: 1, h: 1 };
  const tmp = new THREE.Vector3();

  return {
    resize(w, h, pixelRatio) {
      W.resize(w, h, pixelRatio);
      view.w = w;
      view.h = h;
      // Portrait phones see little sideways, so open the view up a lot.
      camera.fov = w < h ? 100 : 66;
      camera.updateProjectionMatrix();
    },
    // This scene uses Three.js coordinates directly (no flip of z).
    project(x, y, z) {
      tmp.set(x, y, z).project(camera);
      return { x: ((tmp.x + 1) / 2) * view.w, y: ((1 - tmp.y) / 2) * view.h, visible: tmp.z < 1 };
    },
    render(g, clock) {
      // Stoves.
      g.stations.forEach((st, i) => {
        const s = stoves[i];
        const open = g.unlocked.has(st.food);
        s.cover.visible = !open;
        s.flame.visible = open && (st.state === "cooking" || st.state === "ready");
        s.flame.scale.setScalar(0.85 + Math.sin(clock * 30 + i) * 0.15);
        s.food3d.visible = st.state !== "idle";
        s.food3d.scale.setScalar(st.state === "burnt" ? 0.9 : 1);
        s.ring.visible = st.state === "ready";
        (s.ring.material as THREE.MeshBasicMaterial).opacity = 0.5 + Math.sin(clock * 8) * 0.4;
        s.puffs.forEach((p, k) => {
          const on = st.state === "cooking" || st.state === "ready" || st.state === "burnt";
          p.visible = on;
          if (!on) return;
          const life = (clock * 0.6 + k / s.puffs.length) % 1;
          p.position.set(Math.sin(k * 2 + clock) * 0.15, 0.6 + life * 1.4, Math.cos(k * 3) * 0.1);
          p.scale.setScalar(0.6 + life * 1.4);
          const m = p.material as THREE.MeshBasicMaterial;
          m.color.set(st.state === "burnt" ? 0x222222 : 0xffffff);
          m.opacity = (1 - life) * (st.state === "burnt" ? 0.8 : 0.45);
        });
      });
      spotDishes.forEach((byFood, i) => byFood.forEach((d, f) => (d.visible = g.spots[i] === f)));

      // Passengers: walk up, wait at the counter facing the stall, walk off.
      const seen = new Set<Customer>();
      for (const c of g.customers) {
        seen.add(c);
        let r = people.get(c);
        if (!r) {
          r = buildRig(commuterLook(c.look));
          people.set(c, r);
          scene.add(r.outer);
        }
        r.outer.position.set(c.x + (c.nopeT > 0 ? Math.sin(clock * 50) * 0.05 : 0), 0, c.z);
        if (c.state === "waiting") {
          r.outer.rotation.y = Math.PI / 2;
          setPose(r, standPose(clock + c.id, c.patience / c.maxPatience < 0.25));
        } else {
          // Face the way they walk.
          const toX = c.state === "leaving" ? Math.sign(c.x || 1) : (c.slot >= 0 ? SLOT_X[c.slot] : c.x) - c.x;
          const toZ = c.state === "leaving" ? 0.2 : COUNTER_Z - c.z;
          r.outer.rotation.y = Math.atan2(-toZ, toX);
          const p = runPose(clock * 7 + c.id, false, false);
          p.lean = 0.05;
          setPose(r, p);
        }
      }
      for (const [c, r] of people) {
        if (seen.has(c)) continue;
        scene.remove(r.outer);
        people.delete(c);
      }

      // First-person camera, with a gentle walking bob.
      const bob = g.moving ? Math.sin(clock * 11) * 0.025 : 0;
      camera.position.set(g.x, EYE + bob, g.z);
      camera.rotation.set(g.pitch, Math.PI - g.yaw, 0);
      // Hands: a reach forward when using something, the carried item in front.
      const reach = g.useT > 0 ? Math.sin((g.useT / 0.35) * Math.PI) * 0.12 : 0;
      hands.position.set(0, bob * 0.5 + (g.held ? 0.05 : 0), -reach);
      hands.visible = !g.ghost || !!g.held;
      heldDish.forEach((d, f) => (d.visible = g.held?.kind === "dish" && g.held.food === f));
      heldRaw.forEach((d, f) => (d.visible = g.held?.kind === "raw" && g.held.food === f));
      const armL = hands.getObjectByName("armL");
      const armR = hands.getObjectByName("armR");
      if (armL && armR) {
        armL.visible = armR.visible = !!g.held || g.useT > 0;
      }

      if (g.aim) {
        const [x, y, z, r] = targetPos(g.aim, g);
        marker.visible = !g.ghost;
        marker.position.set(x, y, z);
        marker.scale.setScalar(r * 0.75 * (1 + Math.sin(clock * 6) * 0.06));
        marker.lookAt(camera.position);
      } else marker.visible = false;

      train.position.x = g.trainPos * 170;
      train.visible = g.train !== "away";

      for (const p of g.passing) {
        let t = passing.get(p);
        if (!t) {
          t = train3d(p.coaches, p.livery, false);
          t.position.set(0, -0.85, TRACKS[p.track]);
          t.rotation.y = p.dir > 0 ? 0 : Math.PI;
          passing.set(p, t);
          scene.add(t);
        }
        t.position.x = passingX(p);
      }
      for (const [p, t] of passing) {
        if (g.passing.includes(p)) continue;
        scene.remove(t);
        passing.delete(p);
      }
      // Signals: green while a train has the road on that track.
      ([1, 2, 3, 4] as const).forEach((track, i) => {
        const busy = track === 1 ? g.train !== "away" : g.passing.some((p) => p.track === track);
        signals[i].emissive.set(busy ? 0x20ff60 : 0xff2020);
      });

      for (const w of walkers) {
        if (w.standing) {
          w.r.outer.position.set(-40 + (w.offset % 80), 0, w.z);
          w.r.outer.rotation.y = -Math.PI / 2;
          setPose(w.r, standPose(clock + w.offset));
          continue;
        }
        const x = ((((clock * w.speed + w.offset) % 120) + 120) % 120) - 60;
        // Step round the stall and its customers.
        const z = Math.abs(x) < 6.5 && w.z < 6 ? Math.max(w.z, 5.2) : w.z;
        w.r.outer.position.set(x, 0, z);
        w.r.outer.rotation.y = w.speed > 0 ? 0 : Math.PI;
        // A calm walk: the running pose at half swing and slower.
        const pose = runPose(clock * 4 + w.offset, false, false);
        pose.armF = [pose.armF[0] * 0.45, 0.25];
        pose.armB = [pose.armB[0] * 0.45, 0.25];
        pose.legF = [pose.legF[0] * 0.55, pose.legF[1] * 0.4];
        pose.legB = [pose.legB[0] * 0.55, pose.legB[1] * 0.4];
        pose.lean = 0.03;
        pose.drop = 0;
        setPose(w.r, pose);
      }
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
