import * as THREE from "three";

import { hash } from "../shared/random";
import { buildRig, cachedTexture, disposeTree, mat, type Rig, type RigLook, runPose, setPose } from "../shared/rig3d";
import type { Scene3D } from "../shared/types";
import { addEnvironment } from "../shared/world3d";

import { EYE, type Fighter, type Loot, type ZoneGame } from "./engine";
import { type Block, ISLAND, MAP } from "./world";

/** Drop Zone in 3D, first person. Engine coordinates are Three.js coordinates. */

const TOPS = ["#4b5d3a", "#6b5b3e", "#3d4a5c", "#5c3d3d", "#2f4f4f", "#7a6a4f"];

function soldierLook(i: number): RigLook {
  return {
    skin: ["#c98d5a", "#8d5a3a", "#e0b48a", "#6b4429"][i % 4],
    top: TOPS[i % TOPS.length],
    trunks: "#2c2f26",
    shins: "#2c2f26",
    sleeves: true,
    boots: "#1b1a17",
    hair: "helmet",
    hairColor: "#3a4030",
    mustache: i % 3 === 0,
    belly: false,
    glasses: false,
    jacket: true,
    extra: "none",
    size: 1,
    backpack: "#3a3a2a",
  };
}

/** Rifle along local -z (first person) or +x (in a bot's hand), muzzle at the far end. */
function rifle(forward: "z" | "x") {
  const g = new THREE.Group();
  const black = mat("#17181b", 0.45, 0.6);
  const body = mat("#3c3f36", 0.6, 0.2);
  const parts: [THREE.BufferGeometry, THREE.Material, number, number, number][] = [
    [new THREE.BoxGeometry(0.07, 0.09, 0.42), body, 0, 0, 0],
    [new THREE.BoxGeometry(0.035, 0.035, 0.36), black, 0, 0.015, -0.38],
    [new THREE.BoxGeometry(0.05, 0.16, 0.07), black, 0, -0.11, -0.04],
    [new THREE.BoxGeometry(0.05, 0.12, 0.06), black, 0, -0.09, 0.14],
    [new THREE.BoxGeometry(0.06, 0.08, 0.2), body, 0, -0.01, 0.3],
    [new THREE.BoxGeometry(0.05, 0.05, 0.16), black, 0, 0.075, -0.02],
  ];
  for (const [geo, m, x, y, z] of parts) {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    g.add(o);
  }
  const flash = new THREE.Mesh(
    new THREE.SphereGeometry(0.07, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  flash.position.set(0, 0.015, -0.6);
  flash.scale.set(1, 1, 2.2);
  flash.name = "flash";
  g.add(flash);
  if (forward === "x") g.rotation.y = -Math.PI / 2;
  return g;
}

function boxTex(key: string, paint: (c: CanvasRenderingContext2D) => void, w = 128, h = 128) {
  const t = cachedTexture(key, w, h, paint);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** One instanced mesh for every block of a kind, scaled to each block's size. */
function instanced(blocks: Block[], geo: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], place: (b: Block, o: THREE.Object3D) => void) {
  const m = new THREE.InstancedMesh(geo, material, Math.max(1, blocks.length));
  m.count = blocks.length;
  const tmp = new THREE.Object3D();
  blocks.forEach((b, i) => {
    tmp.position.set(0, 0, 0);
    tmp.rotation.set(0, 0, 0);
    tmp.scale.set(1, 1, 1);
    place(b, tmp);
    tmp.updateMatrix();
    m.setMatrixAt(i, tmp.matrix);
  });
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export async function createZoneScene(canvas: HTMLCanvasElement): Promise<Scene3D<ZoneGame>> {
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !coarse, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xbfd6e6, 60, 330);
  addEnvironment(renderer, scene, 0.35);
  scene.background = cachedTexture("zone-sky", 4, 256, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, "#3f7cc4");
    g.addColorStop(0.6, "#9cc4e4");
    g.addColorStop(1, "#dbe9f2");
    c.fillStyle = g;
    c.fillRect(0, 0, 4, 256);
  });
  scene.add(new THREE.HemisphereLight(0xdfefff, 0x4d5a36, 1.15));
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(coarse ? 512 : 1024, coarse ? 512 : 1024);
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 220 });
  sun.shadow.bias = -0.0005;
  scene.add(sun, sun.target);

  // Sea, beach and the island.
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({ color: 0x2b6f9e, roughness: 0.25, metalness: 0.2 }));
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -0.6;
  scene.add(sea);
  const sand = new THREE.Mesh(new THREE.BoxGeometry(ISLAND * 2 + 36, 1, ISLAND * 2 + 36), mat("#d9c38f", 0.95));
  sand.position.y = -0.52;
  sand.receiveShadow = true;
  scene.add(sand);
  const grass = boxTex("zone-grass", (c) => {
    c.fillStyle = "#5c8a3c";
    c.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 900; i++) {
      c.fillStyle = hash(i, 1) > 0.5 ? "rgba(255,255,200,0.07)" : "rgba(0,40,0,0.1)";
      c.fillRect(hash(i, 2) * 128, hash(i, 3) * 128, 2, 3);
    }
  });
  grass.repeat.set(70, 70);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(ISLAND * 2 + 8, ISLAND * 2 + 8), new THREE.MeshStandardMaterial({ map: grass, roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const of = (k: Block["kind"]) => MAP.blocks.filter((b) => b.kind === k);
  const wallTex = boxTex("zone-house", (c) => {
    c.fillStyle = "#d8cfbd";
    c.fillRect(0, 0, 128, 128);
    c.fillStyle = "#2d3a48";
    for (const x of [16, 76]) c.fillRect(x, 30, 36, 30);
    c.fillStyle = "#6b4a2f";
    c.fillRect(50, 78, 28, 50);
    c.strokeStyle = "rgba(0,0,0,0.15)";
    c.strokeRect(0, 0, 128, 128);
  });
  scene.add(instanced(of("house"), new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.85 }), (b, o) => {
    o.position.set(b.x, 0, b.z);
    o.scale.set(b.hx * 2, b.h, b.hz * 2);
  }));
  scene.add(instanced(of("house"), new THREE.ConeGeometry(0.75, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0), mat("#8a3b2b", 0.7), (b, o) => {
    o.position.set(b.x, b.h, b.z);
    o.scale.set(b.hx * 2, 2 + b.seed * 1.5, b.hz * 2);
  }));
  const crateTex = boxTex("zone-crate", (c) => {
    c.fillStyle = "#9a6b3c";
    c.fillRect(0, 0, 128, 128);
    c.strokeStyle = "#5e3e1f";
    c.lineWidth = 10;
    c.strokeRect(5, 5, 118, 118);
    c.beginPath();
    c.moveTo(5, 5);
    c.lineTo(123, 123);
    c.stroke();
  });
  scene.add(instanced(of("crate"), new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.9 }), (b, o) => {
    o.position.set(b.x, 0, b.z);
    o.scale.set(b.hx * 2, b.h, b.hz * 2);
  }));
  scene.add(instanced(of("wall"), new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mat("#9da3a6", 0.9), (b, o) => {
    o.position.set(b.x, 0, b.z);
    o.scale.set(b.hx * 2, b.h, b.hz * 2);
  }));
  scene.add(instanced(of("rock"), new THREE.DodecahedronGeometry(0.6, 0).translate(0, 0.45, 0), mat("#7d7f7a", 0.95), (b, o) => {
    o.position.set(b.x, 0, b.z);
    o.rotation.y = b.seed * 6;
    o.scale.set(b.hx * 1.7, b.h * 1.25, b.hz * 1.7);
  }));
  const trees = of("tree");
  scene.add(instanced(trees, new THREE.CylinderGeometry(0.22, 0.32, 3, 6).translate(0, 1.5, 0), mat("#5b3a24", 0.9), (b, o) => {
    o.position.set(b.x, 0, b.z);
  }));
  scene.add(instanced(trees, new THREE.ConeGeometry(2, 5, 7).translate(0, 5, 0), mat("#2f6b34", 0.85), (b, o) => {
    o.position.set(b.x, 0, b.z);
    o.scale.setScalar(0.8 + b.seed * 0.5);
  }));

  // The zone: a glowing wall at the edge of the safe circle, and the next circle drawn on the ground.
  const zoneTex = boxTex(
    "zone-wall",
    (c) => {
      const g = c.createLinearGradient(0, 0, 0, 128);
      g.addColorStop(0, "rgba(255,90,54,0)");
      g.addColorStop(1, "rgba(255,90,54,1)");
      c.fillStyle = g;
      c.fillRect(0, 0, 16, 128);
    },
    16,
    128,
  );
  const zoneWall = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 90, 96, 1, true).translate(0, 44, 0),
    new THREE.MeshBasicMaterial({ map: zoneTex, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, fog: false }),
  );
  scene.add(zoneWall);
  const nextRing = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 128), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, depthWrite: false }));
  nextRing.rotation.x = -Math.PI / 2;
  nextRing.position.y = 0.06;
  scene.add(nextRing);

  // Loot.
  const lootMats = {
    ammo: mat("#d4a017", 0.5, 0.3, 0.3),
    medkit: new THREE.MeshStandardMaterial({
      map: cachedTexture("zone-medkit", 64, 64, (c) => {
        c.fillStyle = "#f4f4f4";
        c.fillRect(0, 0, 64, 64);
        c.fillStyle = "#d62828";
        c.fillRect(24, 10, 16, 44);
        c.fillRect(10, 24, 44, 16);
      }),
      roughness: 0.6,
    }),
    armor: mat("#2d5da8", 0.5, 0.2, 0.3),
  };
  const lootGeo = { ammo: new THREE.BoxGeometry(0.5, 0.3, 0.35), medkit: new THREE.BoxGeometry(0.45, 0.3, 0.45), armor: new THREE.BoxGeometry(0.55, 0.65, 0.2) };
  const lootMeshes = new Map<Loot, THREE.Mesh>();

  // Fighters.
  const rigs = new Map<Fighter, { rig: Rig; gun: THREE.Group }>();
  const camera = new THREE.PerspectiveCamera(75, 1, 0.03, 900);
  camera.rotation.order = "YXZ";
  scene.add(camera);
  const viewGun = rifle("z");
  viewGun.scale.setScalar(0.6);
  viewGun.traverse((o) => {
    o.castShadow = false;
  });
  camera.add(viewGun);

  // Tracers: one line segment per round in flight.
  const MAX_TRACERS = 64;
  const tracerPos = new Float32Array(MAX_TRACERS * 6);
  const tracerGeo = new THREE.BufferGeometry();
  tracerGeo.setAttribute("position", new THREE.BufferAttribute(tracerPos, 3));
  const tracers = new THREE.LineSegments(tracerGeo, new THREE.LineBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  tracers.frustumCulled = false;
  scene.add(tracers);

  const view = { w: 1, h: 1 };
  let baseFov = 75;
  const tmpV = new THREE.Vector3();

  return {
    resize(w, h, pixelRatio) {
      view.w = w;
      view.h = h;
      renderer.setPixelRatio(Math.min(pixelRatio, coarse ? 1.25 : 1.5));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      baseFov = w < h ? 88 : 75;
      camera.updateProjectionMatrix();
    },
    render(game, clock) {
      const p = game.player;

      for (const f of game.fighters) {
        if (f === p) continue;
        let r = rigs.get(f);
        if (!r) {
          const rig = buildRig(soldierLook(f.id));
          // Rifle at the shoulder, on the body rather than the hand, tilted by the fighter's aim.
          const gun = new THREE.Group();
          gun.position.set(0.32, 1.38, 0.14);
          const model = rifle("x");
          model.scale.setScalar(1.3);
          gun.add(model);
          rig.inner.add(gun);
          scene.add(rig.outer);
          r = { rig, gun };
          rigs.set(f, r);
        }
        const { rig, gun } = r;
        rig.outer.visible = f.alive || f.deadT < 8;
        if (!rig.outer.visible) continue;
        rig.outer.position.set(f.x, f.y, f.z);
        // The rig faces local +x; turn it to the fighter's yaw.
        rig.outer.rotation.y = f.yaw - Math.PI / 2;
        if (f.alive) {
          const pose = f.moving > 0 ? runPose(f.phase, f.y > 0.05, false) : runPose(0, false, false);
          // Rifle held up at the shoulder.
          pose.armF = [1.45 + f.pitch, 0.25];
          pose.armB = [1.1 + f.pitch, 1.1];
          if (f.moving === 0) {
            pose.legF = [0.15, 0.05];
            pose.legB = [-0.15, 0.05];
            pose.lean = 0.05;
            pose.drop = 0;
          }
          setPose(rig, pose);
          rig.inner.rotation.z = 0;
          gun.rotation.z = f.pitch;
        } else {
          // Falls backwards.
          rig.inner.rotation.z = Math.min(1, f.deadT * 3) * (Math.PI / 2);
          rig.inner.position.y = Math.min(1, f.deadT * 3) * 0.25;
        }
        const flash = gun.getObjectByName("flash");
        if (flash) flash.visible = f.alive && f.shotT < 0.05;
      }

      game.loot.forEach((l) => {
        let m = lootMeshes.get(l);
        if (!m) {
          m = new THREE.Mesh(lootGeo[l.kind], lootMats[l.kind]);
          m.castShadow = true;
          lootMeshes.set(l, m);
          scene.add(m);
        }
        m.visible = !l.taken;
        m.position.set(l.x, 0.45 + Math.sin(clock * 2 + l.x) * 0.08, l.z);
        m.rotation.y = clock * 1.2 + l.z;
      });

      // Zone.
      zoneWall.position.set(game.zoneX, 0, game.zoneZ);
      zoneWall.scale.set(game.zoneR, 1, game.zoneR);
      nextRing.position.set(game.nextX, 0.06, game.nextZ);
      nextRing.scale.setScalar(game.nextR);
      nextRing.visible = game.phase < 5;

      // Tracers.
      const list = game.tracers.slice(-MAX_TRACERS);
      list.forEach((t, i) => {
        tracerPos.set([t.ax, t.ay, t.az, t.bx, t.by, t.bz], i * 6);
      });
      tracerGeo.setDrawRange(0, list.length * 2);
      tracerGeo.attributes.position.needsUpdate = true;

      // First-person camera and the rifle in your hands.
      const bob = p.moving > 0 && p.y === 0 ? Math.sin(p.phase * 2) * 0.03 * (1 - game.aim * 0.8) : 0;
      camera.position.set(p.x, p.y + EYE + Math.abs(bob) * 0.5, p.z);
      camera.rotation.y = p.yaw + Math.PI;
      camera.rotation.x = p.pitch + game.recoil * 0.4;
      camera.rotation.z = game.ghost ? 0 : -game.hurtT * 0.02;
      const fov = baseFov * (1 - game.aim * 0.42);
      if (Math.abs(camera.fov - fov) > 0.05) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
      const a = game.aim;
      const lowered = game.healT > 0 || p.reloadT > 0 ? 0.12 : 0;
      viewGun.visible = p.alive;
      viewGun.position.set(0.16 * (1 - a) + bob * 0.5, -0.15 + 0.06 * a + bob - lowered, -0.36 + 0.06 * a + game.recoil * 0.5);
      viewGun.rotation.set(game.recoil * 1.5 + lowered * 2, 0.04 * (1 - a), p.reloadT > 0 ? 0.5 : 0);
      const flash = viewGun.getObjectByName("flash");
      if (flash) {
        flash.visible = p.shotT < 0.04;
        flash.rotation.z = clock * 40;
      }

      sun.position.set(p.x + 40, 80, p.z + 30);
      sun.target.position.set(p.x + Math.sin(p.yaw) * 20, 0, p.z + Math.cos(p.yaw) * 20);
      renderer.render(scene, camera);
    },
    project(x, y, z) {
      tmpV.set(x, y, z).project(camera);
      return { x: ((tmpV.x + 1) / 2) * view.w, y: ((1 - tmpV.y) / 2) * view.h, visible: tmpV.z < 1 };
    },
    dispose() {
      disposeTree(scene);
      renderer.dispose();
      // Free the GPU context when the page is gone; not while React dev mode remounts and reuses the canvas.
      if (!renderer.domElement.isConnected) renderer.forceContextLoss();
    },
  };
}
