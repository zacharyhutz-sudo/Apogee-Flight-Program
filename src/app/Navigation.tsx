import { FleetPanel, callsign } from "./FleetPanel";
import { useLayoutEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Crosshair, Fuel, Orbit, Satellite } from "lucide-react";
import { bodyParams, orbit, stagesOf, type Flight } from "../sim/flight";
import { capacity, command, distress, preview, stock, trainer, type Command, type NodeTime, type Plan } from "../sim/navigation";
import { clock } from "./FlightReview";
import type { useMission } from "./useMission";
import "./navigation.css";

const kg = (n:number) => n.toLocaleString("en-US",{maximumFractionDigits:1})+" kg";
const km = (n:number) => Number.isFinite(n) ? (n/1000).toFixed(1)+" km" : "Escape";

function Port({approach:a, pod}: {approach?: Flight["approach"]; pod?:boolean}) {
  const gap = a ? 2 * a.range : 155;
  return <svg className="port" viewBox="0 0 340 142" role="img" aria-label={pod?"Rescue capsule":a?.docked?"Docked at Kepler":"Approaching Kepler from the left"}>
    <defs>
      <linearGradient id="horizon" x2="0" y2="1">
        <stop stopColor="#aeefff"/><stop offset=".09" stopColor="#3889b9"/><stop offset="1" stopColor="#0d294b"/>
      </linearGradient>
      <pattern id="cells" width="8" height="6" patternUnits="userSpaceOnUse">
        <rect width="8" height="6" fill="#3a62a2" stroke="#88b4ed" strokeWidth=".7"/>
      </pattern>
    </defs>
    {Array.from({length:47},(_,i)=><circle key={i} cx={(i*137)%340} cy={(i*i*31)%142} r={i%6?.6:1.1} fill="#cdedff" opacity=".7"/>)}
    <circle cx="45" cy="705" r="588" fill="url(#horizon)"/>
    <path d="M0 130l44 -5 30 3 12 5 25 -2 48 9H84l-33 -5z" fill="#7fdcce" opacity=".38"/>
    <path d="M46 70H244" stroke="#60e6ce" strokeDasharray="4 5"/>
    {pod?<g transform="translate(244 70)">
      <path fill="#8796aa" d="M0-7H10V7H0zM8-13H18L41-29H54V29H41L18 13H8Z"/>
      <path fill="#f4e9d7" d="M8-13H18L41-29H54V6H8Z"/>
      <path fill="#bd583e" d="M45-30H55V30H45ZM23-2H29V-8H35V-2H41V4H35V10H29V4H23Z"/>
      <path fill="none" stroke="#ff9464" strokeWidth="2" d="M60-13Q74 0 60 13M67-20Q89 0 67 20"/>
      <path d="M0-9V9" stroke={a?.offset?"#ffb664":"#6bffda"} strokeWidth="4"/>
    </g>:<g transform="translate(244 70)" shapeRendering="crispEdges">
      <path fill="#8eacbe" d="M0-6h20v12H0zM42-58h6V58h-6zM65-50h6V50h-6z"/>
      {[-58,16].map(y=><g key={y} transform={`translate(0 ${y})`}>
        <path d="M28 0H60V42H28zM65 6H81V36H65z" fill="url(#cells)" stroke="#95b0c8"/>
        <path d="M44 0V42" stroke="#bbcddf" strokeWidth="2"/>
      </g>)}
      <path d="M8-10H24V10H8zM23-16H63V16H23zM63-11H80V11H63z" fill="#7293ad"/>
      <path d="M8-10H24V1H8zM23-16H63V6H23zM63-11H80V2H63z" fill="#ddeaec"/>
      <path d="M28-16h5v32h-5zM54-16h5v32h-5z" fill="#eb9d50"/>
      <path d="M38-8H50V0H38zM70-6h6v5h-6z" fill="#183653"/>
      <path d="M0-9V9" stroke={a?.offset?"#ffb664":"#6bffda"} strokeWidth="4"/>
    </g>}
    <g className="tender" style={{transform:`translate(${244-gap}px,${70-6*(a?.offset??0)}px)`}}>
      <path fill="#a0b3c6" d="M-50-9l10 4V5l-10 4zM-39-17h16v34h-16z"/>
      <path fill="#547fbb" d="M-38-16h14v32h-14z"/>
      <path fill="#7494ac" d="M-42-8h23L-8-4h8v8h-8l-11 4h-23z"/>
      <path fill="#f2f6ec" d="M-42-8h23L-8-4h8v5h-42z"/>
      <path fill="#ffa550" d="M-36-8h5V8h-5zM-5-5h4V5h-4z"/>
      <rect x="-23" y="-5" width="6" height="4" fill="#173552"/>
    </g>
    <text x="12" y="18" fill="#a6d5fa" fontSize="10" letterSpacing="2">{a?.docked?"HARD DOCK":a?"PORT 01":pod?"SOS  /  115 KM":"KEPLER  /  90 KM"}</text>
  </svg>;
}

function Projection({f,next}: {f: Flight; next?: Flight}) {
  const bp=bodyParams(f.body), o=orbit(next??f);
  const paths=[orbit(f),...(next?[o]:[])];
  const scale=59/Math.max(bp.R,...paths.map(p=>Number.isFinite(p.ap)?bp.R+p.ap:0));
  return <div className="prediction">
    <svg viewBox="-64 -64 128 128" role="img" aria-label="Current orbit in teal and planned orbit in gold">
      <circle r={bp.R*scale} fill={f.body==="moon"?"#758192":"#285478"}/>
      {paths.map((p,i)=>p.e<1 && p.a>0 && <ellipse key={i} transform={`rotate(${-p.arg*180/Math.PI})`} cx={-p.a*p.e*scale}
        rx={p.a*scale} ry={p.a*Math.sqrt(1-p.e*p.e)*scale} fill="none" stroke={i?"#ffc577":"#67e6d2"}
        strokeWidth="1.6" strokeDasharray={i?"4 2":undefined}/>)}
      <circle cx={f.x*scale} cy={-f.y*scale} r="3" fill="#67e6d2"/>
      {next && <circle cx={next.x*scale} cy={-next.y*scale} r="4" fill="none" stroke="#ffc577" strokeWidth="2"/>}
    </svg>
    <div><small>{next?"Projected":"Current"} · {bp.name}</small>
      <b>Ap {km(o.ap)}</b><b>Pe {km(o.pe)}</b>
      <small>Tank · {kg(f.fuel[f.stage])}</small>
    </div>
  </div>;
}

export function Navigation({mission:m,training=false,initialRescue=false,close}: {initialRescue?:boolean; mission:ReturnType<typeof useMission>; training?:boolean; close:()=>void}) {
  const live=m.mission.flight;
  const [sim,reset]=useState(trainer);
  const practice=training || live.status!=="flying";
  const f=practice ? sim : live, p=m.mission.program, a=f.approach;
  const [showFleet,fleet]=useState(false);
  const [respond,sos]=useState(initialRescue);
  const signal=!practice && p.paid && f.body!=="moon" ? distress(p) : undefined;
  const rescue=respond ? signal : undefined;
  const [meet,tab]=useState(f.body!=="moon");
  const [laps,setLaps]=useState<1|6>(6);
  const [at,node]=useState<NodeTime>("Now");
  const [along,tangent]=useState(10), [radial,out]=useState(0), [circular,circle]=useState(false);
  const [message,say]=useState("");
  const [finished,finish]=useState(false);
  const panel=useRef<HTMLElement>(null);
  useLayoutEffect(()=>{
    const dialog=panel.current?.closest("dialog");
    if (dialog) dialog.scrollTop=0;
  },[meet,!!a,a?.docked,finished,showFleet]);
  const plan:Plan=meet?{kind:"meet",laps,rescue}:{kind:"burn",at,along,radial,circular};
  const quote=preview(f,plan);
  const available=practice ? f.practiceStock??capacity : stock(p,f);
  const max=stagesOf(f)[f.stage].fuel, tank=f.fuel[f.stage];
  const transfer=Math.min(max-tank,available);
  function run(input:Command) {
    const result=practice?command({...p,sortie:"practice"},sim,input):m.navigate(input);
    if ("error" in result) { say(result.error); return; }
    if (practice) reset({...sim});
    say(input==="fill" || input==="supply" || (typeof input!=="string" && input.kind==="burn") ? result.log : "");
    if (input==="leave") {
      if (!practice) close();
      else if (a?.docked) finish(true);
    }
    if (f.completion) close();
    if (typeof input!=="string" && input.kind==="burn") {
      tangent(0); out(0); circle(false); node("Now");
    }
  }
  function recover() {
    const result=m.manageFleet({kind:"rescue"});
    if ("error" in result) {say(result.error);return}
    sos(false); say(result.log);
    const dialog=panel.current?.closest("dialog");
    if(dialog) dialog.scrollTop=0;
  }
  if(showFleet && a?.docked && !a.rescue && !practice)
    return <FleetPanel m={m} close={close} back={()=>fleet(false)}/>;
  const tip=a && (a.offset ? "Trim "+(a.offset>0?"down":"up")+" to align the ship with the green line."
    :a.range===2?"Aligned. Engage the docking clamps."
    :a.range>22?"Use fast pulses until the gap is 22 m or less.":"Switch to slow pulses. Dock at 2 m or closer.");
  return <section ref={panel} className="nav-console">
    <header><span>{practice?"Practice · no save":p.sortie==="practice"?"Free flight":"Mission"} </span>
      <span>T+ {clock(f.t)}</span></header>
    {message && !finished && <small role="status">{message}</small>}
    {finished ? <>
      <Port/><strong>Practice complete</strong><p>You undocked with {kg(tank)}. Fly a stable Earth orbit and open Plan on the map to visit Kepler on a mission.</p>
      <button className="primary" onClick={close}>Finish practice</button>
    </> : a ? <>
      <Port approach={a} pod={!!a.rescue}/>
      {a.docked && a.rescue ? <>
        <strong>Pod secured · {callsign(a.rescue)}</strong>
        <p>{a.rescue==="aurora"?"Send the survey crew home for 600 C and 20 RD.":"The return capsule brings this pilot back to Earth without a recovery fee."}</p>
        <button className="primary" onClick={recover}>Send crew home</button>
      </> : a.docked ? <>
        <strong>Docked at Kepler</strong>
        {!practice && p.paid && <button onClick={()=>fleet(true)}>{p.fleet?"Fleet · Meridian Station":"Fleet · Build Meridian"}</button>}
        {([["Active stage",tank,max],["Kepler depot",available,capacity]] as const).map(([label,value,total])=>
          <label key={label}>{label}<b>{kg(value)} / {kg(total)}</b>
            <progress aria-label={label} value={value} max={total}/></label>)}
        <button className="primary" disabled={transfer<=0} onClick={()=>run("fill")}><Fuel size={17}/>{tank>=max?"Tank full":available>0?"Transfer "+kg(transfer):"Depot empty"}</button>
        {!practice && p.sortie!=="practice" && capacity-available>=1000 &&
          <button disabled={p.propellant<100} onClick={()=>run("supply")}>Send 1,000 kg · spend 100 propellant</button>}
      </> : <>
        <div className="nav-data" aria-live="polite">
          <span>Range<b>{a.range} m</b></span><span>Offset<b>{a.offset} m</b></span><span>Closing<b>{a.closing} m/s</b></span>
        </div>
        <p>{tip}</p>
        <div className="nav-row">
          <button disabled={a.offset>=8} onClick={()=>run("up")}><ArrowUp size={16}/>Trim up</button>
          <button disabled={a.offset<=-8} onClick={()=>run("down")}><ArrowDown size={16}/>Trim down</button>
        </div>
        <div className="nav-row">
          <button disabled={a.range<=22} onClick={()=>run("fast")}>Fast · 20 m</button>
          <button disabled={a.range<=2 || (a.range===6 && !!a.offset)} onClick={()=>run("slow")}>Slow · 4 m</button>
        </div>
        <button className="primary" disabled={!!a.offset||a.range!==2||a.closing>.25} onClick={()=>run("dock")}><Crosshair size={16}/>Dock</button>
        <small>20 s per pulse · {kg(tank)} left</small>
      </>}
      <button onClick={()=>run("leave")}>{a.docked?"Undock":"Break off approach"}</button>
    </> : <>
      <div className="nav-row">
        <button aria-pressed={!meet} onClick={()=>{tab(false);say("")}}><Orbit size={16}/>Maneuver</button>
        <button aria-pressed={meet} onClick={()=>{tab(true);say("")}}><Satellite size={16}/>Rendezvous</button>
      </div>
      {meet ? <>
        <Port pod={!!rescue}/>
        {signal && <button className="signal" aria-pressed={!!rescue} onClick={()=>{sos(!respond);say("")}}>
          {rescue?"Target Kepler instead":"SOS · Rescue "+callsign(signal)+" at 115 km"}</button>}
        {rescue ? <><header><strong>{callsign(rescue)} · Rescue</strong><span>115 km</span></header>
          <p>Match the pod and dock to send the crew home. No fuel is available at the pod.</p></> :
          <><header><strong>Kepler depot</strong><span>{kg(available)} stored</span></header>
          <p>Match the orbit, then pilot the last 90 m.</p></>}
        <div className="nav-row">{([1,6] as const).map(n=>
          <button key={n} aria-pressed={laps===n} onClick={()=>{setLaps(n);say("")}}>{n===1?"1 lap · Fast":"6 laps · Economy"}</button>)}</div>
      </> : <>
        <Projection f={f} next={"flight" in quote?quote.flight:undefined}/>
        <div className="nav-row">{(["Now","Ap","Pe"] as const).map(t=>
          <button key={t} aria-pressed={at===t} onClick={()=>{node(t);say("")}}>{t==="Now"?t:t==="Ap"?"Apoapsis":"Periapsis"}</button>)}</div>
        <button aria-pressed={circular} onClick={()=>{circle(!circular);say("")}}>Circularize {circular?"✓":""}</button>
        {!circular && ([["Along orbit",along,tangent],["Radial out",radial,out]] as const).map(([label,value,set])=>
          <label key={label}>{label}<b>{value>0?"+":""}{value} m/s</b>
            <input aria-label={label} type="range" min={-200} max={200} step={1} value={value} onChange={e=>{set(+e.target.value);say("")}}/></label>)}
      </>}
      {"error" in quote ? <p role="status">{message && quote.error.startsWith("Change a velocity")?"":quote.error}</p> : <>
        <div className="nav-data">
          <span>Δv<b>{quote.dv.toFixed(1)} m/s</b></span><span>Fuel<b>{kg(quote.fuel)}</b></span><span>Time<b>{clock(quote.seconds)}</b></span>
        </div>
        {meet && <small>{quote.burns.map(b=>b.label+" "+Math.round(b.dv)).join(" · ")} m/s</small>}
        <button className="primary" onClick={()=>run(plan)}>{meet?(rescue?"Intercept rescue pod":"Fly rendezvous"):"Execute burn"}</button>
        <small>Instant burns · throttle cuts to zero</small>
      </>}
      {practice && <p>Practice starts at 60 km. Your flight and funds are safe.</p>}
    </>}
  </section>;
}
