import { useState } from "react";

import { CARS, type CarSpec, MISSIONS } from "./constants";
import carEv from "./pics/car-ev.jpg";
import carGt from "./pics/car-gt.jpg";
import carHatch from "./pics/car-hatch.jpg";
import carHyper from "./pics/car-hyper.jpg";
import carLux from "./pics/car-lux.jpg";
import carRally from "./pics/car-rally.jpg";
import carSedan from "./pics/car-sedan.jpg";
import carSports from "./pics/car-sports.jpg";
import carSuv from "./pics/car-suv.jpg";
import carTaxi from "./pics/car-taxi.jpg";
import missionHighway from "./pics/mission-highway.jpg";
import missionPark from "./pics/mission-park.jpg";
import missionRush from "./pics/mission-rush.jpg";
import missionSpeed from "./pics/mission-speed.jpg";
import { buyCar, carPref, coinsPref, missionPref, nightPref, ownedPref, owns } from "./progress";

/**
 * City Rush title screen: the mission grid, day or night, and the showroom (a big picture of one car with its
 * figures, above a grid of every car). Pictures are taken in the game. Next.js imports a picture as { src }; the
 * Playables build (esbuild) inlines it as a data URL string.
 */

type Pic = string | { src: string };
const url = (p: Pic) => (typeof p === "string" ? p : p.src);

const MISSION_PICS: Record<string, Pic> = { rush: missionRush, highway: missionHighway, speed: missionSpeed, park: missionPark };
const CAR_PICS: Record<string, Pic> = {
  hatch: carHatch,
  taxi: carTaxi,
  sedan: carSedan,
  suv: carSuv,
  rally: carRally,
  ev: carEv,
  lux: carLux,
  sports: carSports,
  gt: carGt,
  hyper: carHyper,
};
const MISSION_TAGS: Record<string, string> = { rush: "Signals • Crossings", highway: "Fast traffic", speed: "Never slow down", park: "Precision" };

/** Seconds from 0 to 100 km/h with the engine's pull, which fades towards top speed. */
const zeroTo100 = (c: CarSpec) => -(c.top / c.accel) * Math.log(1 - 27.78 / c.top);
const BEST_0_100 = Math.min(...CARS.map(zeroTo100));
const TOP = Math.max(...CARS.map((c) => c.top));
const GRIP = Math.max(...CARS.map((c) => c.steer));

function Stat({ label, value, fill }: { label: string; value: string; fill: number }) {
  return (
    <div className="gx-stat">
      <span className="gx-stat-label">{label}</span>
      <b>{value}</b>
      <span className="gx-bar" aria-hidden>
        <span style={{ transform: `scaleX(${Math.max(0.06, Math.min(1, fill))})` }} />
      </span>
    </div>
  );
}

function Coins({ n }: { n: number }) {
  return (
    <>
      <span className="coin-icon" aria-hidden /> {n.toLocaleString()}
    </>
  );
}

/* eslint-disable @next/next/no-img-element -- static export, small in-game pictures */
export function Garage() {
  const coins = coinsPref.useValue();
  const owned = ownedPref.useValue();
  const carRaw = Math.round(carPref.useValue());
  const mission = Math.max(0, Math.min(MISSIONS.length - 1, Math.round(missionPref.useValue())));
  const night = nightPref.useValue() === 1;
  const driving = CARS[carRaw] && owns(carRaw, owned) ? carRaw : 0;
  // The car in the big picture: the one you drive, or a locked one you tapped to look at.
  const [look, setLook] = useState<number | null>(null);
  const shown = look ?? driving;
  const car = CARS[shown];
  const own = owns(shown, owned);
  const afford = coins >= car.price;

  const pick = (i: number) => {
    setLook(i);
    if (owns(i, owned)) carPref.set(i);
  };

  return (
    <div className="garage">
      <div className="gx-top">
        <div className="gx-seg" role="radiogroup" aria-label="Time of day">
          {["☀ Day", "☾ Night"].map((t, i) => (
            <button key={t} type="button" role="radio" aria-checked={night === (i === 1)} className={night === (i === 1) ? "on" : ""} onClick={() => nightPref.set(i)}>
              {t}
            </button>
          ))}
        </div>
        <span className="garage-coins" aria-label={`${coins} coins`}>
          <Coins n={coins} />
        </span>
      </div>

      <h2 className="gx-h">
        <span>1</span> Mission
      </h2>
      <div className="gx-missions" role="radiogroup" aria-label="Mission">
        {MISSIONS.map((m, i) => (
          <button key={m.id} type="button" role="radio" aria-checked={i === mission} className={i === mission ? "gx-mission on" : "gx-mission"} onClick={() => missionPref.set(i)}>
            <img src={url(MISSION_PICS[m.id])} alt="" width={360} height={225} loading="lazy" />
            <span className="gx-mission-text">
              <em>{MISSION_TAGS[m.id]}</em>
              <b>{m.name}</b>
              <small>{m.desc}</small>
            </span>
          </button>
        ))}
      </div>
      <p className="gx-mission-desc">{MISSIONS[mission].desc}</p>

      <h2 className="gx-h">
        <span>2</span> Car
        <small>Every run pays coins. Buy faster cars here.</small>
      </h2>
      <div className={`gx-show${own ? "" : " locked"}`}>
        <figure className="gx-hero">
          <img src={url(CAR_PICS[car.id])} alt={car.name} width={360} height={225} />
          <figcaption>{shown === driving ? "✔ Your car" : own ? "Owned" : "Locked"}</figcaption>
        </figure>
        <div className="gx-spec">
          <b className="gx-name">{car.name}</b>
          <p>{car.desc}</p>
          <Stat label="Top speed" value={`${Math.round(car.top * 3.6)} km/h`} fill={car.top / TOP} />
          <Stat label="0-100 km/h" value={`${zeroTo100(car).toFixed(1)} s`} fill={BEST_0_100 / zeroTo100(car)} />
          <Stat label="Handling" value={`${Math.round((car.steer / GRIP) * 10)}/10`} fill={car.steer / GRIP} />
          <Stat label="Size" value={`${car.len.toFixed(1)} m`} fill={car.len / 5} />
          {shown === driving ? (
            <button type="button" className="gx-act on" disabled>
              ✔ Driving this car
            </button>
          ) : own ? (
            <button type="button" className="gx-act" onClick={() => carPref.set(shown)}>
              Drive this car
            </button>
          ) : (
            <button type="button" className={afford ? "gx-act buy" : "gx-act"} disabled={!afford} onClick={() => buyCar(shown)}>
              {afford ? (
                <>
                  Buy for <Coins n={car.price} />
                </>
              ) : (
                <>
                  Need <Coins n={car.price - coins} /> more
                </>
              )}
            </button>
          )}
        </div>
      </div>
      <div className="gx-cars" role="listbox" aria-label="Cars">
        {CARS.map((c, i) => {
          const mine = owns(i, owned);
          return (
            <button key={c.id} type="button" role="option" aria-selected={i === shown} className={`gx-car${i === shown ? " on" : ""}${mine ? "" : " locked"}`} onClick={() => pick(i)}>
              <img src={url(CAR_PICS[c.id])} alt="" width={360} height={225} loading="lazy" />
              <b>{c.name}</b>
              <small>{i === driving ? "✔ Driving" : mine ? "Owned" : <Coins n={c.price} />}</small>
            </button>
          );
        })}
      </div>
    </div>
  );
}
