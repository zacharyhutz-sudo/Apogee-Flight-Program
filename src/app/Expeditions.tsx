import { StarPanel } from "./Stars";
import { flights, label } from "../program/stars";
import { OuterSystem } from "./Outer";
import { jobs, unlocked } from "../program/outer";
import { conditions } from "../program/climate";
import { MarsFlight } from "./MarsFlight";
import { useState } from "react";
import { ArrowRight, Fuel, Orbit, Radio } from "lucide-react";
import {
  dataCap, depotCap, frontier, quote, routes, scienceRate, ships, stations, worlds,
  type Frontier, type Route, type Trip,
} from "../program/expeditions";
import type { useMission } from "./useMission";
import "./expeditions.css";

function clock(seconds:number) {
  const t=Math.ceil(seconds);
  return Math.floor(t/60)+"m "+String(t%60).padStart(2,"0")+"s";
}

function SystemMap({state}:{state:Frontier}) {
  const climate=conditions(state.mars.pathfinder?.climate);
  return <svg className="solar-chart" viewBox="0 0 360 116" role="img" aria-label="Earth to lunar depot and Mars logistics routes">
    <defs>
      <radialGradient id="exp-globe" cx=".25" cy=".2" r=".85">
        <stop stopColor="#80d7eb"/><stop offset=".65" stopColor="#3673ae"/><stop offset="1" stopColor="#0a203f"/>
      </radialGradient>
      <radialGradient id="exp-mars" cx=".23" cy=".25" r=".86">
        <stop stopColor="#ffc18c"/><stop offset=".67" stopColor="#c15d40"/><stop offset="1" stopColor="#502433"/>
      </radialGradient>
    </defs>
    {Array.from({length:65},(_,i)=><circle key={i} cx={i*83%357} cy={i*i*19%109} r={i%7===0?1:.5} fill="#bde4fc" opacity=".52"/>)}
    <path d="M42 58Q90 6 150 54Q243 -14 315 55" stroke="#72bcca" strokeDasharray="4 4" fill="none"/>
    <circle cx="42" cy="58" r="25" fill="url(#exp-globe)" stroke="#89e5ef"/>
    <path fill="#69b59c" d="M20 50 30 38 44 39 41 49 33 50 41 59 33 72 28 57ZM53 41 61 47 62 56 55 53 52 65 44 55Z"/>
    <circle cx="150" cy="54" r="15" fill="#a8b8cd"/>
    <path d="M140 43Q146 66 164 53A15 15 0 0 1 140 43" fill="#5d708b"/>
    <circle cx="153" cy="50" r="4" fill="#7c90ab"/>
    <ellipse cx="150" cy="54" rx="29" ry="10" transform="rotate(-25 150 54)" stroke="#adc8e5" fill="none"/>
    <path d="M172 37h9v7h-9Z" fill="#ffd06b"/>
    <circle cx="315" cy="55" r="30" fill="url(#exp-mars)"/>
    <path d="M287 48 299 42 304 51 326 45 338 53 314 54 321 61 302 64 298 55Z M314 71 333 63 335 69 324 77Z" fill="#812e2b" opacity=".42"/>
    <path d="M298 31Q315 19 333 31L322 30 314 33Z" fill="#ffe2c9"/>
    <circle cx="315" cy="55" r="31" stroke="#92e2ff" strokeWidth="2" fill="none" opacity={climate.air}/>
    <path d="M291 49L307 44 312 52 331 48 338 54 307 62Z" fill="#3885ad" opacity={climate.lake}/>
    <path d="M295 61L312 59 331 55 322 69 306 73Z" fill="#7fc562" opacity={climate.forest}/>
    {state.mars.surveyed && <g stroke="#fff4d3" fill="none"><circle cx="305" cy="51" r="4"/><path d="M305 47V22H293"/></g>}
    {state.fleet.map((t,i)=>{
      if(!t)return null;
      let a=t.phase==="return"?t.remaining/30:t.phase==="outbound"?1-t.remaining/routes[t.route].seconds:0;
      const [x0,y0,x1,y1,x2,y2]=i?[150,54,243,-14,315,55]:[42,58,90,6,150,54];
      const pos=(x:number,y:number,z:number)=>x*(1-a)**2+2*y*(1-a)*a+z*a*a;
      return <circle key={i} cx={pos(x0,x1,x2)} cy={pos(y0,y1,y2)+i*4} r="3.5" fill={t.phase==="docked"?"#ff947b":"#ffdb78"} stroke="#131a2e"/>;
    })}
    <g fill="#dae8f4" fontSize="11" textAnchor="middle"><text x="42" y="105">EARTH</text><text x="150" y="105">LUNAR DEPOT</text><text x="315" y="105">MARS</text></g>
  </svg>;
}

function status(t:Trip) {
  if(t.phase==="docked")return "Docked · waiting for "+routes[t.route].fuel+" fuel";
  const phase=t.phase==="ascent"?"To depot":t.phase==="return"?"Returning":t.route==="tanker"?"To depot":"To Mars";
  return phase+" · "+clock(t.remaining);
}

export function Expeditions({m}:{m:ReturnType<typeof useMission>}) {
  const p=m.mission.program, f=p.frontier??frontier(), mars=f.mars;
  const [interstellar,openStars]=useState<number|null>(null);
  const [outer,showOuter]=useState(false);
  const [flying,showFlight]=useState(false);
  const [tab,select]=useState<"Routes"|"Fleet"|"Mars">(mars.pathfinder?"Mars":"Routes");
  const surveying=!mars.surveyed && f.fleet.some(t=>t?.route==="survey");
  const fuelTarget=mars.station && !mars.pathfinder ? 120 : mars.surveyed ? routes.freight.fuel : routes.survey.fuel;
  const supply=!f.fleet[0] && f.depot<fuelTarget;
  const recommended=supply || mars.station===stations.length?"tanker":mars.surveyed?"freight":"survey";
  const [route,choose]=useState<Route>(recommended);
  const [count,setCount]=useState(1);
  const [note,notify]=useState("");
  const {cost,issue,slot}=quote(p,{route,count});
  const r=routes[route], tanker=route==="tanker", next=stations[mars.station];
  const waiting=f.fleet.some(t=>t?.phase==="docked");
  const argo=f.outer?.trip;
  const inflight=f.fleet.filter(Boolean).length+Number(!!argo);
  function pick(key:Route){choose(key);setCount(1);notify("");select("Routes")}
  const voyages=flights(f.stars);
  if(interstellar!==null && f.outer?.crew)return <StarPanel m={m} initial={interstellar} back={()=>openStars(null)}/>;
  if(outer && unlocked(f))return <OuterSystem m={m} back={()=>showOuter(false)} stars={()=>openStars(-1)}/>;
  if(flying && mars.station)return <MarsFlight m={m} back={()=>showFlight(false)}/>;
  return <section className="expeditions">
    <div className="exp-nav">
    <SystemMap state={f}/>
    <div className="exp-summary">
      <span><Fuel size={15}/> {f.depot}/{depotCap} fuel</span>
      <span><Orbit size={15}/> {inflight+voyages.length}/{(f.outer?4:3)+voyages.length} active</span>
    </div>
    <div className="exp-tabs">{(["Routes","Fleet","Mars"] as const).map(key=>
      <button key={key} aria-pressed={tab===key} onClick={()=>{select(key);notify("")}}>{key}{key==="Fleet"&&waiting?" !":""}</button>)}{f.outer?.crew&&<button onClick={()=>openStars(-1)}>Stars</button>}</div>
    </div>
    <div className="exp-body">
    {note && <p role="status">{note}</p>}
    {tab==="Routes" && <>
      <label>Mission
        <select aria-label="Expedition route" value={route} onChange={e=>pick(e.target.value as Route)}>
          {(Object.keys(routes) as Route[]).map(key=><option key={key} value={key}>{routes[key].name}</option>)}
        </select>
      </label>
      <article>
        <header>{tanker?"Earth":"Moon"} <ArrowRight size={16}/>{tanker?"Lunar depot":"Mars"} <b>{clock(r.seconds+(tanker?0:20))}</b></header>
        <p>{r.payload} per trip · {slot<0?"No free ship":ships[slot]}</p>
        {route!=="survey" && <div className="trip-count">Trips {[1,2,3].map(n=>
          <button key={n} aria-pressed={n===count} onClick={()=>setCount(n)}>{n}</button>)}</div>}
        <strong>Prepay {tanker?cost.prop+" Earth propellant":cost.ore+" ore · "+cost.ice+" ice · "+cost.prop+" lunar propellant"}</strong>
        <small>{tanker?Math.floor(p.propellant)+" propellant available":Math.floor(p.lunar.exoticOre)+" ore · "+Math.floor(p.lunar.waterIce)+" ice · "+Math.floor(p.lunar.propellant)+" propellant available"}</small>
        {!tanker && <p>Auto-dock for {r.fuel} depot fuel per trip. {f.depot<r.fuel*count && "The carrier will wait if fuel runs out."}</p>}
      </article>
      {issue && <p className="exp-issue">{issue}</p>}
      <button className="primary" disabled={!!issue} onClick={()=>{
        const err=m.runExpedition({route,count});
        if(!err)select("Fleet");
        notify(err || ships[slot]+" dispatched · "+count+(count===1?" trip":" trips"));
      }}>Dispatch {r.name}</button>
      {tanker && !mars.surveyed && <small>Two tanker trips cover a survey and the two freight deliveries needed for your first Mars station.</small>}
      <small>Automated trips use compressed time. Add 30s for return after each delivery. Orders run offline and leave your piloted flight untouched.</small>
    </>}
    {tab==="Fleet" && <>
      {voyages.map(v=><button key={v.id} onClick={()=>openStars(v.id)}>{label(v.id,f.stars!.seed)} · {clock(v.left)}</button>)}
      {f.outer&&<article>
        <header>Argo<b>{argo?clock(argo.left):"Ready"}</b></header>
        <button onClick={()=>{notify("");showOuter(true)}}>{argo?jobs[argo.job].name:f.outer.landed?"Visit Callisto":"Open asteroid belt"}</button>
      </article>}
      {ships.map((name,i)=>{
        const t=f.fleet[i];
        return <article key={name}>
          <header>{name}<b>{t?routes[t.route].name:"Ready"}</b></header>
          {t?<><p>{status(t)} · {t.count} {t.count===1?"trip":"trips"} left</p>
            {t.phase!=="docked" && <progress aria-label={name+" leg progress"} max={1} value={1-t.remaining/(t.phase==="ascent"?20:t.phase==="return"?30:routes[t.route].seconds)}/>}</>
            :<small>{i===0?"Earth tanker":"Lunar carrier"}</small>}
        </article>;
      })}
      {(!next || (mars.ore>=next.ore && mars.ice>=next.ice) || (surveying && !supply) || (!supply && f.fleet.slice(1).every(Boolean))) ?
        <button onClick={()=>{select("Mars");notify("")}}>{next && mars.ore>=next.ore?"Build "+next.name:"View Mars"}</button> :
        <button onClick={()=>pick(recommended)}>{supply?"Supply depot":mars.surveyed?"Plan freight":"Plan survey"}</button>}
      <small>Docked carriers refuel automatically. Kestrel takes priority if both request fuel at the same instant.</small>
    </>}
    {tab==="Mars" && <>
      <article>
        <header><Radio size={17}/> {mars.station?stations[mars.station-1].name:mars.surveyed?"Landing site mapped":"Survey required"}</header>
        <p>{worlds.mars.gravity} g · {mars.pathfinder?.climate?"Sealed habitats":worlds.mars.air} · {worlds.mars.resource}</p>
        <small>{f.deliveries} freight deliveries · {mars.pathfinder?.crew?"4 settlers":"Robotic operations"}</small>
      </article>
      {!!mars.station && <button className="primary" onClick={()=>{notify("");showFlight(true)}}>{mars.pathfinder?.stage==="surface"?"Visit Mars settlement":mars.pathfinder?"Resume Pathfinder":"Fly Pathfinder to Mars"}</button>}
      {unlocked(f)&&<button onClick={()=>showOuter(true)}>Outer system · {f.outer?.landed?"Callisto":f.outer?"Argo":"Build Argo"}</button>}
      {!!mars.station && <button onClick={()=>notify(m.runExpedition("collect")||"Research transferred to Earth.")} disabled={mars.data<1}>
        Collect {Math.floor(mars.data)}/{dataCap} RD · +{scienceRate(f)}/h</button>}
      {next && <article>
        <header>{next.name}<b>+{next.rate} RD/h</b></header>
        <p>Ore {mars.ore}/{next.ore} · Ice {mars.ice}/{next.ice}</p>
        <progress aria-label="Station materials" max={1} value={Math.min(1,mars.ore/next.ore,mars.ice/next.ice)}/>
        {mars.ore>=next.ore && mars.ice>=next.ice?
          <button className="primary" onClick={()=>notify(m.runExpedition("station")||next.name+" online.")}>Build for {next.ore} ore + {next.ice} ice</button>:
          surveying?<p>Survey underway. Check Fleet for arrival time.</p>:
          <button onClick={()=>pick(mars.surveyed?"freight":"survey")}>{mars.surveyed?"Send freight":"Plan Mars survey"}</button>}
      </article>}
      <small>Earth supplies orbital fuel. The Moon sends a survey probe, then ore and ice for the first station. Research continues offline until storage fills.</small>
    </>}
    </div>
  </section>
}
