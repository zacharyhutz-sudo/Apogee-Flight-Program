import {useLayoutEffect, useRef, useState} from "react";
import {Check, Orbit, Radio, Rocket, Satellite, Users} from "lucide-react";
import {berths, canBoard, canResume, canService, modules, residents, satellite, type Fleet, type Module, type Order} from "../program/fleet";
import {PILOT_BY_ID} from "../program/pilots";
import {distress} from "../sim/navigation";
import type {useMission} from "./useMission";
import "./fleet.css";

export const callsign=(id:string)=>id==="aurora"?"Aurora":PILOT_BY_ID[id].callsign;

function Station({fleet}:{fleet?:Fleet}) {
  const has=(part:Module)=>fleet?.built.includes(part);
  return <svg className="meridian" viewBox="0 0 360 130" role="img" aria-label={"Meridian · "+(fleet?.built.length??0)+" of 5 modules"}>
    <defs>
      <linearGradient id="orbit-glow" x2="0" y2="1">
        <stop stopColor="#c6f3ff"/><stop offset=".1" stopColor="#529ddd"/><stop offset=".3" stopColor="#2d689b"/><stop offset="1" stopColor="#0d335d"/>
      </linearGradient>
      <pattern id="wing" width="8" height="5" patternUnits="userSpaceOnUse">
        <rect width="8" height="5" fill="#3658a0" stroke="#8fbaff" strokeWidth=".8"/>
      </pattern>
    </defs>
    {Array.from({length:68},(_,i)=><circle key={i} cx={i*137%360} cy={i*i*11%129} r={i%7?.5:1.2} fill="#cedeef"/>)}
    <circle cx="260" cy="760" r="660" fill="url(#orbit-glow)"/>
    <path d="M90 128l72-13 28 4 48-9-16 8-31 7zM268 109l49-3 39 8-47-2z" fill="#91d8eb" opacity=".65"/>
    <g transform="translate(172 62) rotate(-10)" shapeRendering="crispEdges">
      <g opacity={has("solar")?1:.19}>
        <rect x="-128" y="-4" width="256" height="8" fill="#7895b2"/>
        {[-1,1].map(sign=><g key={sign} transform={`scale(${sign} 1)`}>
          {[68,108].map(x=><g key={x}>
            <rect x={x} y="-34" width="32" height="68" fill="url(#wing)" stroke="#afc7f0"/>
            <path d={`M${x} 0h32M${x+16} -34v68`} stroke="#8ab6f0" strokeWidth="2"/>
          </g>)}
        </g>)}
      </g>
      <g opacity={has("core")?1:.42}>
        <path d="M-42-5H42V5H-42zM-5-30H5V34H-5z" fill="#7092a7"/>
        <rect x="-20" y="-12" width="40" height="24" fill="#879eb4"/>
        <rect x="-20" y="-12" width="40" height="16" fill="#ecf3f4"/>
        <path d="M-16-12h5v24h-5zM11-12h5v24h-5z" fill="#ffae53"/>
        <path d="M-7-7H7v6H-7z" fill="#244362"/>
        <path d="M-7 33H7" stroke="#6bffdc" strokeWidth="3"/>
      </g>
      <g opacity={has("hab")?1:.15}>
        <rect x="-57" y="-14" width="28" height="28" rx="6" fill="#7392a9"/>
        <rect x="-57" y="-14" width="28" height="18" rx="5" fill="#e1ebf1"/>
        <path d="M-51-8h6v6h-6zM-41-8h6v6h-6z" fill="#35708f"/>
      </g>
      <g opacity={has("lab")?1:.17}>
        <rect x="28" y="-12" width="27" height="24" fill="#70bdb8"/>
        <path d="M31-8h21v12H31z" fill="#d6f6f0"/>
        <path d="M40-13v-9m-10-7q10 17 20 0z" stroke="#daeaff" fill="#a9c9ea"/>
      </g>
      <g opacity={has("yard")?1:.15}>
        <path d="M-46 15v17h92V15" stroke="#94a8bd" strokeWidth="5" fill="none"/>
        <path d="M-52 33h12m80 0h12" stroke="#69ffdf" strokeWidth="3"/>
      </g>
      {fleet?.ships.map((s,i)=><g key={s.id} transform={`translate(${[0,-46,46][i]} 34)`}>
        <path fill="#eef3fc" d="M-3 1H3L7 9V26H-7V9Z"/><path fill="#d67743" d="M-7 17H7v5H-7Z"/>
        <path fill="#1b3b58" d="M-3 7H3V12H-3Z"/>
      </g>)}
    </g>
    <text x="12" y="18" letterSpacing="2" fill="#aff5e7" fontSize="10">MERIDIAN</text>
    <rect x="256" y="106" width="96" height="18" rx="4" fill="#092336" opacity=".85"/>
    <text x="346" y="119" textAnchor="end" fill="white" fontSize="10">90 KM · EARTH</text>
  </svg>;
}

const sections=["Station","Ships","Crew","Survey"] as const;
export function FleetPanel({m,close,back}:{m:ReturnType<typeof useMission>; close:()=>void; back?:()=>void}) {
  const data=m.mission,p=data.program,f=data.flight, fleet=p.fleet;
  const atPort=canService(p,f), crew=residents(p), signal=distress(p);
  const [tab,select]=useState<typeof sections[number]>(!back && fleet?.ships.length?"Ships":"Station");
  const [message,say]=useState("");
  const wrap=useRef<HTMLElement>(null);
  useLayoutEffect(()=>{
    const d=wrap.current?.closest("dialog");
    if(d)d.scrollTop=0;
  },[tab]);
  function run(order:Order) {
    const result=m.manageFleet(order);
    if("error" in result){say(result.error);return}
    if(result.switched){close();return}
    say(result.log);
  }
  const canPost=!!p.activePilotId && atPort && p.rewarded && crew.length<2;
  const canPark=atPort && p.rewarded && p.sortie!=="rotating" && !p.activePilotId && fleet && fleet.ships.length<berths(fleet);
  return <section className="fleet" ref={wrap}>
    <div className="fleet-rail">
    {back && <button className="return-port" onClick={back}>‹ Back to docking controls</button>}
    <Station fleet={fleet}/>
    <header><b>Meridian Station</b><small>{p.credits.toLocaleString("en-US")} C · {p.research} RD</small></header>
    <div className="fleet-tabs">{sections.map((name,i)=>{
      const Icon=[Orbit,Rocket,Users,Satellite][i];
      return <button key={name} aria-pressed={tab===name} onClick={()=>{select(name);say("")}}><Icon size={15}/>{name}</button>
    })}</div>
    </div>
    <div className="fleet-work">
    {message && <div role="status">{message}</div>}
    {tab==="Station" && <>
      <p>{!atPort?"Dock a paid flight at Kepler to build your station. Open Plan from the orbital map after reaching stable Earth orbit.":"Install modules here, then open Ships to park your vehicle."}</p>
      <header><b>Construction · {fleet?.built.length??0}/5</b><small>{fleet?.built.length===5?"800 C paid":"Finish all five · +800 C"}</small></header>
      {(Object.keys(modules) as Module[]).map(part=>{
        const item=modules[part], built=fleet?.built.includes(part);
        return <article key={part}><div><b>{item.name}</b><small>{item.effect}{!built && " · +"+item.rd+" RD"}</small></div>
          {built?<span><Check size={14}/> Built</span>:<button disabled={!atPort || (!fleet && part!=="core") || p.credits<item.cost}
            aria-label={"Build "+item.name} onClick={()=>run({kind:"build",part})}>{item.cost} C</button>}</article>
      })}
      {signal && <p className="signal"><Radio size={15}/> {callsign(signal)} · 115 km. {atPort?"Undock and select SOS to intercept.":"Tap SOS on the map during a paid flight."}</p>}
    </>}
    {tab==="Ships" && <>
      {fleet ? <>
        <header><b>Berths · {fleet.ships.length}/{berths(fleet)}</b><small>{fleet.supplies} deliveries</small></header>
        {atPort && <>
          <article><div><b>{f.vehicleName??"Pioneer"} · active</b><small>{Math.floor(f.fuel[f.stage])} kg aboard</small></div>
            <button className="primary" disabled={!canPark} onClick={()=>run({kind:"park"})}>Park ship</button></article>
          <p>{p.activePilotId?"Transfer the pilot to the habitat under Crew before parking.":!p.rewarded||p.sortie==="rotating"?"Parking requires a completed fixed contract.":!canPark?"No free berths. Add a service truss to expand.":"Parking saves this ship and returns you to Earth. Take command again from More → Fleet."}</p>
          <article><div><b>Supply fuel cells</b><small>Once per ship · +250 C · +{5+5*crew.length} RD</small></div>
            <button disabled={f.supplied || f.fuel[f.stage]<500} onClick={()=>run({kind:"supply"})}>{f.supplied?"Delivered":"Give 500 kg"}</button></article>
        </>}
        {!atPort && !fleet.ships.length && <p>Park a ship at Meridian after completing a fixed contract.</p>}
        {fleet.ships.map(s=><article key={s.id}>
          <div><b>#{s.id} · {s.flight.vehicleName??"Pioneer"}</b><small>{Math.floor(s.flight.fuel[s.flight.stage])} kg · secured</small></div>
          <button disabled={!canResume(data)} onClick={()=>run({kind:"resume",id:s.id})}>Take command</button>
        </article>)}
        {!!fleet.ships.length && !canResume(data) && <p>Finish or park the active flight before taking command.</p>}
      </>:<p>Install the docking hub to park a completed ship and accept supply contracts.</p>}
    </>}
    {tab==="Crew" && <>
      <header><b>Habitat · {crew.length}/2</b><small>+5 RD per pilot on supply</small></header>
      {fleet?.built.includes("hab")?<>
        {atPort && p.activePilotId && <article><b>{callsign(p.activePilotId)} · flying</b><button disabled={!canPost}
          onClick={()=>run({kind:"post",id:p.activePilotId!})}>Transfer to station</button></article>}
        {crew.map(c=><article key={c.id}><b>{callsign(c.id)} · aboard</b>
          {atPort && <button disabled={!!p.activePilotId||!p.rewarded||!canBoard(f)} onClick={()=>run({kind:"board",id:c.id})}>Board ship</button>}
          <button onClick={()=>run({kind:"return",id:c.id})}>To Earth</button></article>)}
        <p>Send off-duty pilots by shuttle for 50 propellant. Return trips are free. Boarding requires a completed contract and an empty pod.</p>
        {p.crew?.pilots.filter(c=>c.status==="ready"&&!c.duty&&c.id!==p.activePilotId).map(c=>
          <article key={c.id}><b>{callsign(c.id)} · Earth</b><button disabled={crew.length>=2||p.propellant<50} onClick={()=>run({kind:"shuttle",id:c.id})}>Shuttle · 50</button></article>)}
      </>:<p>Install the habitat to accept crews from Earth or a docked ship.</p>}
      {signal && <p className="signal">SOS · {callsign(signal)} is awaiting recovery. Choose SOS in orbit on a paid flight.</p>}
    </>}
    {tab==="Survey" && <>
      <p>Deploy satellites from Meridian. Each returns one survey after a full orbit. Use flight warp to advance their orbits.</p>
      {!fleet?.built.includes("solar")?<p>Install the solar wings to power the launch rack.</p>:<>
        {fleet.sats.map((s,id)=>{
          const o=satellite(fleet,id);
          return <article key={id}><div><b>Survey {id+1} · {130+30*id} km</b>
            <small>{o.laps} orbits · {Math.floor(o.angle*180/Math.PI)}°</small></div>
            <button disabled={s.collected || o.left>0} onClick={()=>run({kind:"collect",id})}>
              {s.collected?"Received":o.left?Math.ceil(o.left/60)+" min":"Get "+o.rd+" RD"}</button></article>
        })}
        {fleet.sats.length<3 && <button className="primary" disabled={!atPort||p.credits<150} onClick={()=>run({kind:"deploy"})}>Deploy Survey {fleet.sats.length+1} · 150 C</button>}
        {!atPort && fleet.sats.length<3 && <p>Dock at Kepler to launch a satellite.</p>}
      </>}
    </>}
    </div>
  </section>;
}
