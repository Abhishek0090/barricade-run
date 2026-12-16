"use client";

import Link from "next/link";

import { GAMES } from "@/games/registry";
import { ARCADE_NAME, AUTHOR, HEADLINES } from "@/games/shared/constants";
import type { GameDef } from "@/games/shared/types";
import { mutedPref } from "@/lib/stored";

import { useInstallPrompt, useIosInstallHint } from "./pwa";

const GENRES: Record<string, string> = { run: "Runner", drive: "Racer", city: "Driving sim", chai: "Cooking sim", zone: "FPP shooter", rail: "Rail rush", dangal: "Wrestling", local: "Train sim" };

/**
 * A still picture of the game (public/previews/<id>.jpg). The home page runs no game code and no
 * WebGL: live previews made it lag.
 */
function Preview({ def }: { def: GameDef }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- static export, images are unoptimised anyway
    <img src={`/previews/${def.id}.jpg`} className="card-canvas card-still" width={718} height={449} alt="" loading="lazy" decoding="async" />
  );
}

function GameCard({ def, index }: { def: GameDef; index: number }) {
  const best = def.best.useValue();
  return (
    <Link href={`/${def.id}/`} className="game-card" style={{ "--game": def.color } as React.CSSProperties}>
      <div className="card-media">
        <Preview def={def} />
        <span className="card-num">0{index + 1}</span>
        <span className="card-genre">{GENRES[def.id]}</span>
      </div>
      <div className="card-body">
        <h2 className="card-title">
          {def.title} <span>{def.titleAccent}</span>
        </h2>
        <p className="card-blurb">{def.blurb}</p>
        <div className="card-foot">
          <span className="card-best">{best > 0 ? `Best ${best.toLocaleString()}` : "Not played yet"}</span>
          <span className="card-play">
            ▶ <span>Play</span>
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

  return (
    <main className="hub">
      <div className="ticker" aria-label="News headlines">
        <span className="ticker-tag">BREAKING</span>
        <div className="ticker-window">
          <div className="ticker-track">
            {HEADLINES.map((h) => (
              <span key={h} className="ticker-item">
                {h}
              </span>
            ))}
          </div>
        </div>
      </div>

      <header className="hub-header">
        <p className="eyebrow">Paper leak • Vote chori • Corruption</p>
        <h1 className="hub-title" aria-label={ARCADE_NAME}>
          BARRICADE<span>ARCADE</span>
        </h1>
        <p className="hub-sub">Eight games in 3D. Run with the march, drive through the chakka jam, drive the city traffic from the cockpit, survive the shrinking zone in a first-person shootout, run a chai stall on a railway platform, ride the rails at the rail roko, take the fight into the wrestling ring, and drive the Mumbai local as motorman from Kalyan to CSMT.</p>
        <p className="author-chip">
          <span className="author-dot" aria-hidden /> by {AUTHOR}
        </p>
      </header>

      <section className="game-grid" aria-label="Games">
        {GAMES.map((def, i) => (
          <GameCard key={def.id} def={def} index={i} />
        ))}
      </section>

      <footer className="hub-footer">
        <div className="home-actions">
          {canInstall && (
            <button type="button" className="ghost-btn" onClick={install}>
              ⤓ Install app
            </button>
          )}
          <button type="button" className="ghost-btn" onClick={() => mutedPref.set(muted ? 0 : 1)} aria-pressed={muted}>
            {muted ? "🔇 Sound off" : "🔊 Sound on"}
          </button>
        </div>
        {iosHint && <p className="ios-hint">To install on iPhone: tap Share, then &quot;Add to Home Screen&quot;.</p>}
        <p className="credit">
          Designed and built by <b>{AUTHOR}</b> • Works offline • No real politicians or parties are named
        </p>
      </footer>
    </main>
  );
}
