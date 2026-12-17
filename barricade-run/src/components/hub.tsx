"use client";

import Link from "next/link";

import { GAMES } from "@/games/registry";
import { ARCADE_NAME, AUTHOR } from "@/games/shared/constants";
import type { GameDef } from "@/games/shared/types";
import { mutedPref } from "@/lib/stored";

import { useInstallPrompt, useIosInstallHint } from "./pwa";

const GENRES: Record<string, string> = { run: "Runner", drive: "Racer", city: "Driving sim", chai: "Cooking sim", zone: "FPP shooter", rail: "Rail runner", dangal: "Wrestling", local: "Train sim" };

/** The game shown large at the top of the hub. */
const FEATURED = "city";

/**
 * A still picture of the game (public/previews/<id>.jpg). The home page runs no game code and no
 * WebGL: live previews made it lag.
 */
function Preview({ def, eager }: { def: GameDef; eager?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- static export, images are unoptimised anyway
    <img src={`/previews/${def.id}.jpg`} className="card-still" width={718} height={449} alt="" loading={eager ? "eager" : "lazy"} decoding="async" />
  );
}

function Best({ def }: { def: GameDef }) {
  const best = def.best.useValue();
  return <span className="card-best">{best > 0 ? `Best ${best.toLocaleString()}` : "Not played yet"}</span>;
}

function GameCard({ def, index }: { def: GameDef; index: number }) {
  return (
    <Link href={`/${def.id}/`} className="game-card" style={{ "--game": def.color } as React.CSSProperties} aria-label={`Play ${def.title} ${def.titleAccent}`}>
      <div className="card-media">
        <Preview def={def} />
        <span className="card-num" aria-hidden>
          {String(index + 1).padStart(2, "0")}
        </span>
        <span className="card-genre">{GENRES[def.id]}</span>
      </div>
      <div className="card-body">
        <h3 className="card-title">
          {def.title} <span>{def.titleAccent}</span>
        </h3>
        <p className="card-blurb">{def.blurb}</p>
        <div className="card-foot">
          <Best def={def} />
          <span className="card-play" aria-hidden>
            ▶ Play
          </span>
        </div>
      </div>
    </Link>
  );
}

function FeaturedCard({ def }: { def: GameDef }) {
  return (
    <Link href={`/${def.id}/`} className="feature-card" style={{ "--game": def.color } as React.CSSProperties} aria-label={`Play ${def.title} ${def.titleAccent}`}>
      <div className="feature-media">
        <Preview def={def} eager />
      </div>
      <div className="feature-body">
        <span className="feature-tag">Featured • {GENRES[def.id]}</span>
        <h2 className="feature-title">
          {def.title} <span>{def.titleAccent}</span>
        </h2>
        <p className="feature-text">{def.tagline}</p>
        <div className="card-foot">
          <Best def={def} />
          <span className="card-play big" aria-hidden>
            ▶ Play now
          </span>
        </div>
      </div>
    </Link>
  );
}

export function Hub() {
  const muted = mutedPref.useValue() === 1;
  const { canInstall, install } = useInstallPrompt();
  const iosHint = useIosInstallHint();
  const featured = GAMES.find((g) => g.id === FEATURED) ?? GAMES[0];
  const rest = GAMES.filter((g) => g !== featured);

  return (
    <main className="hub">
      <nav className="hub-nav" aria-label="Arcade">
        <span className="hub-brand">
          <span className="hub-logo" aria-hidden>
            B
          </span>
          {ARCADE_NAME}
        </span>
        <div className="hub-nav-actions">
          {canInstall && (
            <button type="button" className="nav-btn" onClick={install}>
              ⤓ Install
            </button>
          )}
          <button type="button" className="nav-btn" onClick={() => mutedPref.set(muted ? 0 : 1)} aria-pressed={!muted} aria-label={muted ? "Sound is off" : "Sound is on"}>
            {muted ? "🔇" : "🔊"}
          </button>
        </div>
      </nav>

      <header className="hub-header">
        <p className="eyebrow">Your gaming zone • Play free in the browser</p>
        <h1 className="hub-title" aria-label={ARCADE_NAME}>
          BARRICADE <span>ARCADE</span>
        </h1>
        <p className="hub-sub">{GAMES.length} original 3D games, one arcade. Race, run, drive, shoot, cook and drive a train: pick a game and play, no download needed.</p>
        <ul className="hub-facts" aria-label="About the arcade">
          <li>{GAMES.length} games</li>
          <li>Laptop and phone</li>
          <li>Works offline</li>
          <li>No sign-up</li>
        </ul>
      </header>

      <section className="hub-section" aria-label="Featured game">
        <FeaturedCard def={featured} />
      </section>

      <section className="hub-section" aria-labelledby="all-games">
        <h2 id="all-games" className="section-title">
          All games
        </h2>
        <div className="game-grid">
          {rest.map((def, i) => (
            <GameCard key={def.id} def={def} index={i} />
          ))}
        </div>
      </section>

      <footer className="hub-footer">
        {iosHint && <p className="ios-hint">To install on iPhone: tap Share, then &quot;Add to Home Screen&quot;.</p>}
        <p className="credit">
          Designed and built by <b>{AUTHOR}</b>
        </p>
        <p className="hub-fine">Scores and progress are saved on this device only.</p>
      </footer>
    </main>
  );
}
