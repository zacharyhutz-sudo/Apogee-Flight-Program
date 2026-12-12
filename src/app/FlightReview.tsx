import { useState } from "react";
import type { Sample } from "../sim/recorder";
import { AIR, CHUTE_MAX_SPEED, MU, R, initial, orbit, stable, toggleChute } from "../sim/flight";
import { Attitude } from "./Instruments";
import "./review.css";

export const clock = (t: number) =>
  [Math.floor(t / 3600), Math.floor(t / 60) % 60, Math.floor(t) % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");

export function FlightReview({trace}: {trace: Sample[]}) {
  const [selected, select] = useState(trace.length - 1);
  if (trace.length < 2) return <p>Fly for a few seconds to record your first altitude profile.</p>;
  const index = Math.max(0, Math.min(selected, trace.length - 1));
  const [t, alt, speed, pitch, stage, lunar] = trace[index];
  const peak = Math.max(...trace.map(row => row[1]));
  const stops = [0, Math.max(0,trace.findIndex(r=>r[1]>=peak)),trace.length-1];
  const x = (n:number) => 6 + 308 * n / trace.at(-1)![0];
  const y = (n:number) => 94 - 86 * n / Math.max(1,peak);
  const path = trace.map(([time,h,,,,body],i) =>
    (body === trace[i-1]?.[5] ? "L" : "M") + x(time) + " " + y(h)).join(" ");
  return <section className="review" aria-label="Flight recorder">
    <header>Latest launch <b>{lunar ? "Moon" : "Earth"} · T+ {clock(t)}</b></header>
    <header>Altitude <span>Peak {peak.toLocaleString("en-US")} m</span></header>
    <svg viewBox="0 0 320 100" role="img" aria-label="Altitude over mission time">
      <path d="M6 8H314M6 51H314M6 94H314" stroke="#36526b" strokeDasharray="3 4"/>
      <path d={path} stroke="var(--teal)" strokeWidth="2" fill="none"/>
      <path d={`M${x(t)} 4V96`} stroke="var(--amber)"/>
      <circle cx={x(t)} cy={y(alt)} r="4" fill="var(--amber)"/>
    </svg>
    <input aria-label="Review flight time" aria-valuetext={clock(t)} type="range" min="0" max={trace.length-1} value={index} onChange={e=>select(+e.target.value)}/>
    <output>{alt.toLocaleString("en-US")} m · {speed} m/s · {pitch}° · S{stage+1}</output>
    <div>{["Launch","Peak","Latest"].map((label,i)=><button key={label} onClick={()=>select(stops[i])}>{label}</button>)}</div>
  </section>;
}

const lessons = ["Pitch", "Orbit", "Chute"];
export function Academy(){
  const [lesson, choose] = useState(0);
  const [values, set] = useState([0,0,260]);
  const [passed, mark] = useState([false,false,false]);
  const value = values[lesson];
  const craft = initial();
  craft.status = "flying";
  craft.throttle = 0;
  craft.x = R + [5000, 80000, 4000][lesson];
  craft.pitch = values[0];
  craft.vx = [200,0,-value][lesson];
  craft.vy = [200, Math.sqrt(MU/craft.x)-100+value, 0][lesson];
  const {pe,a,e} = orbit(craft);
  const ok = [Math.abs(value-45)<=3, stable(craft), lesson===2 && toggleChute(craft)==="deployed"][lesson];
  const hint = [
    "Match the amber nose to the green velocity marker. Turn east from vertical.",
    "At 80 km, add horizontal speed until the whole orbit clears the 30 km atmosphere.",
    "You’re descending at 4 km. Slow down until the standard chute can open safely."
  ][lesson];
  const unit = lesson===0 ? "°" : " m/s";
  const label = ["Pitch angle","Prograde burn","Descent speed"][lesson];
  const result = [ok?"Aligned":value<45?"Turn right":"Turn left", "Pe "+(pe/1000).toFixed(1)+" km",ok?"Chute opens":"Chute tears"][lesson];
  return <section className="review academy">
    <header>Practice · No cost <b>{passed.filter((v,i)=>v||(i===lesson&&ok)).length}/3 cleared</b></header>
    <div>{lessons.map((name,i)=><button key={name} aria-pressed={lesson===i} onClick={()=>choose(i)}>{passed[i]?"✓ ":""}{name}</button>)}</div>
    <p>{hint}</p>
    <article>
      {lesson===0 ? <Attitude s={craft}/> : lesson===1 ?
        <svg viewBox="-105 -105 210 210" aria-label="Orbit and atmospheric boundary" role="img">
          <circle r={(R+AIR)/4000} fill="#225067" stroke="#70dedd" strokeDasharray="4 5"/>
          <circle r={R/4000} fill="#163753"/>
          <ellipse cx={a*e/4000} rx={a/4000} ry={Math.sqrt((R+pe)*craft.x)/4000} fill="none" stroke="var(--amber)" strokeWidth="4"/>
          <circle cx={craft.x/4000} r="5" fill="white"/>
        </svg> :
        <svg viewBox="0 0 100 100" role="img" aria-label="Practice parachute">
          <path d={ok?"M12 40Q50 -21 88 40Q70 31 50 40Q30 31 12 40Z":"M12 40Q22 5 42 17L32 40Z M58 17Q78 5 88 40L73 36Z"} fill="var(--amber)"/>
          <path d="M12 40L50 80L88 40M50 40V80" stroke="#bbd3df" fill="none" strokeWidth="2"/>
          <rect x="41" y="76" width="18" height="15" fill="var(--teal)"/>
        </svg>}
      <div>{label}<br/>{value}{unit}<output data-ok={ok}>{result}</output></div>
    </article>
    <input type="range" min="0" max={[90,100,300][lesson]} aria-label={label} value={value} onChange={e=>set(values.map((v,i)=>i===lesson?+e.target.value:v))}/>
    <p aria-live="polite">{ok ? ["Hold this heading to build speed along your path.","Orbit secure. Cut thrust and coast.", "Safe deployment. The canopy will slow your descent."][lesson] :
      ["Aim for 45°.", "Raise periapsis (Pe) with a prograde burn.", "Target "+CHUTE_MAX_SPEED+" m/s or less."][lesson]}</p>
    <button className="primary" disabled={!ok} onClick={()=>{
      const done=passed.map((p,i)=>p||i===lesson);
      mark(done);
      if(done.every(Boolean)) {choose(0);set([0,0,260]);mark([false,false,false]);}
      else choose(done.indexOf(false));
    }}>{passed.every((v,i)=>v||i===lesson)&&ok?"All clear · Practice again":"Next exercise"}</button>
  </section>
}
