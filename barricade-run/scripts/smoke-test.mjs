// Smoke test: builds every game's rules (no graphics) and plays each one for a few simulated minutes with random
// input, by itself and as the title-screen demo. Fails if a game throws or its score stops being a finite number.
// Run with `npm test`.
import { build } from "esbuild";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = resolve(import.meta.dirname, "..");
const dir = mkdtempSync(join(tmpdir(), "arcade-smoke-"));
const out = join(dir, "games.mjs");

const entry = join(dir, "entry.ts");
writeFileSync(entry, `export { GAMES } from ${JSON.stringify(join(root, "src/games/registry.ts"))};\nexport { GAME_IDS } from ${JSON.stringify(join(root, "src/lib/site.ts"))};\n`);
await build({
  entryPoints: [entry],
  bundle: true,
  format: "esm",
  platform: "node",
  outfile: out,
  jsx: "automatic",
  loader: { ".png": "dataurl", ".jpg": "dataurl" },
  alias: { "@": join(root, "src") },
  logLevel: "error",
});
writeFileSync(join(dir, "package.json"), '{"type":"module"}');

// The games save to localStorage; give them an in-memory one.
const store = new Map();
globalThis.window ??= globalThis;
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
globalThis.addEventListener ??= () => {};
globalThis.removeEventListener ??= () => {};

const { GAMES, GAME_IDS } = await import(pathToFileURL(out).href);
let failed = 0;
// The sitemap lists the games from GAME_IDS; it must match the hub.
if (GAMES.map((g) => g.id).join() !== GAME_IDS.join()) {
  failed++;
  console.log(`FAIL  GAME_IDS in src/lib/site.ts (${GAME_IDS.join()}) does not match the registry (${GAMES.map((g) => g.id).join()})`);
}
const ACTIONS = ["left", "right", "up", "down", "jump", "slide", "special", "grab", "kick"];

function play(def, ghost, seconds) {
  const sounds = new Set();
  const game = def.create({ onSound: (s) => sounds.add(s), onCrash: () => {} }, ghost);
  let revives = 0;
  for (let i = 0; i < seconds * 60; i++) {
    if (!ghost && i % 20 === 0) {
      const a = ACTIONS[Math.floor(Math.random() * ACTIONS.length)];
      game.input(a);
      game.steer?.(Math.random() * 2 - 1, Math.random() < 0.7 ? -1 : Math.random());
      game.hold?.(a, Math.random() < 0.5);
    }
    game.update(1 / 60);
    if (!Number.isFinite(game.score)) throw new Error(`score is ${game.score} after ${(i / 60).toFixed(1)} s`);
    if (game.status === "crashed") {
      if (!game.revive()) break;
      revives++;
    }
  }
  return { score: Math.round(game.score), status: game.status, revives, sounds: sounds.size };
}

for (const def of GAMES) {
  for (const ghost of [false, true]) {
    const label = `${def.id}${ghost ? " (demo)" : ""}`;
    try {
      const r = play(def, ghost, ghost ? 60 : 180);
      console.log(`ok    ${label.padEnd(14)} score ${r.score}, ${r.status}, ${r.revives} revives, ${r.sounds} sounds`);
    } catch (e) {
      failed++;
      console.log(`FAIL  ${label.padEnd(14)} ${e instanceof Error ? e.stack : e}`);
    }
  }
}

rmSync(dir, { recursive: true, force: true });
if (failed) {
  console.error(`\n${failed} game run(s) failed`);
  process.exit(1);
}
console.log(`\nAll ${GAMES.length} games ran.`);
