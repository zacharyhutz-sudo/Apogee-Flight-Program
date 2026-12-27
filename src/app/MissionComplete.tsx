import { useLayoutEffect, useRef } from "react";
import {countBuilt, type Program} from "../program/program";
import {nextPlan} from "../program/campaign";
import {Patch} from "./Patch";
import {speed,stable} from "../sim/flight";
import type { Flight } from "../sim/flight";

export function MissionComplete({ flight, program, choose, landing, navigate }: { program: Program; navigate: () => void; landing:boolean; flight: Flight; choose: (base: boolean) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.showModal();
    heading.current?.focus();
    return () => el.close();
  }, []);
  const reward = flight.completion!;
  const next = program.sortie==="sounding" && program.completed.sounding===1 && countBuilt(program,"foundry")<2
    ? "At base, open Build and add a second Solar Foundry to earn credits faster."
    : "Next in Program · "+nextPlan(program).label;
  return <dialog ref={ref} className="mission-complete" aria-labelledby="complete-title" onCancel={e => e.preventDefault()}>
    <section><Patch name={reward.name} earned/>
      <h1 id="complete-title" tabIndex={-1} ref={heading}>Mission complete</h1>
      {landing?<div className="luna-dispatch"><small>LUNAR DISPATCH</small><strong>Touchdown confirmed</strong><span>{reward.name}</span></div>:<p>{reward.name}</p>}
      <dl><div><dt>Credits</dt><dd>+{reward.credits.toLocaleString("en-US")}</dd></div>
        <div><dt>Research</dt><dd>+{reward.research.toLocaleString("en-US")}</dd></div></dl>
      {!!reward.grant && <p>Fuel delivery · +{Math.floor(reward.grant)} propellant</p>}
      <div className="flight-recap">
        <span>Elapsed<b>{Math.floor(flight.t/60)}m {Math.floor(flight.t%60)}s</b></span>
        {flight.launchOrigin!=="moon" && <span>Peak altitude<b>{(flight.maxAlt/1000).toFixed(1)} km</b></span>}
        <span>Speed<b>{Math.round(speed(flight))} m/s</b></span>
      </div>
      {flight.approach ? <button className="primary" onClick={navigate}>Continue at Kepler</button> : <>
      {flight.launchOrigin!=="moon" && <p className="debrief-next">{next}</p>}
      <button className={reward.name==="Atmospheric Sounding"?"":"primary"} onClick={() => choose(false)}>{landing ? "Visit lunar outpost" : flight.status === "flying" ? "Continue flying" :
        flight.status === "landed" ? "View landing site" : "View flight result"}</button>
      {flight.status==="flying" && flight.body!=="moon" && stable(flight) &&
        <button onClick={navigate}>Rendezvous with Kepler</button>}
      <button className={reward.name==="Atmospheric Sounding"?"primary":""} onClick={() => choose(true)}>Return to base</button>
      </>}
      <small>{flight.launchOrigin === "moon" ? "Lunar Base" : "Earth Base"}</small>
    </section>
  </dialog>;
}
