import {useState} from "react";
import {bodyParams,orbit,speed,surfaceVelocity,type Flight} from "../sim/flight";
import {apsisTime} from "../sim/coast";

export function Attitude({s}:{s:Flight}){
 const {vr,vt}=surfaceVelocity(s);
 const bearing=Math.atan2(vt,vr)*180/Math.PI;
 return <svg className="attitude" viewBox="-42 -42 84 84" aria-label="Attitude indicator" role="img">
  <circle r="40" fill="#091523" stroke="#61819d" strokeWidth="2"/>
  <circle r="33" fill="#246283"/>
  <path d="M-33 0A33 33 0 0 0 33 0Z" fill="#724938"/>
  <path d="M-33 0H33M-8-12H8M-8 12H8" stroke="#c8e4e9" strokeWidth="1.5"/>
  {Array.from({length:24},(_,i)=><path key={i} transform={`rotate(${i*15})`} d={i%3?"M0 -38v3":"M0 -39v7"} stroke="#d7edff" strokeWidth={i%3?1:2}/>)}
  {speed(s)>1&&<g transform={`rotate(${bearing})`}>
    <path d="M-8 -24H8M0 -31v7" stroke="#8cf6bc" strokeWidth="2"/>
    <circle cy="-24" r="4" stroke="#8cf6bc" fill="#092331" strokeWidth="2"/>
    <path d="m-4 20 8 8m-8 0 8-8" stroke="#ff9887" strokeWidth="2.5"/>
  </g>}
  <path transform={`rotate(${s.pitch})`} d="M0-19 7 8 0 4 -7 8Z" fill="#ffcb52" stroke="#392b13" strokeWidth="1.5"/>
 </svg>
}
const km=(m:number)=>Number.isFinite(m)?(m/1000).toFixed(1)+" km":"Escape";
export function OrbitTools({s,paused,go,selected}:{s:Flight;paused:boolean;go:(a:"Ap"|"Pe")=>void;selected:"Ap"|"Pe"|null}){
 const [burn,setBurn]=useState(0);
 const o=orbit(s),bp=bodyParams(s.body);
 const scale=1+burn/Math.max(speed(s),1);
 const predicted=orbit({...s,vx:s.vx*scale,vy:s.vy*scale});
 const size=49/Math.max(bp.R,...[o,predicted].map(v=>Number.isFinite(v.ap)?bp.R+v.ap:0));
 return <section className="orbit-tools">
   <div className="apsides">{(["Ap","Pe"] as const).map(a=>{
     const t=apsisTime(s,a);
     return <button key={a} data-picked={a===selected} disabled={paused||t===null} onClick={()=>go(a)}>
       <strong>{a==="Ap"?"Apoapsis":"Periapsis"}</strong>
       <span>{km(a==="Ap"?o.ap:o.pe)}</span>
       <small>{t===null?"Coast unavailable":`Warp · ${Math.floor(t/60)}m ${Math.floor(t%60)}s`}</small>
     </button>;
   })}</div>
   <p>Warp pauses at the selected point. Atmospheric entry or a change of body ends warp early.</p>
   {speed(s)>1 && <details><summary>Preview a velocity change</summary>
   <div className="burn-preview">
     <svg viewBox="-52 -52 104 104" aria-label="Current and predicted orbits">
       <circle r={bp.R*size} fill="#256681"/>
       {[o,predicted].map((v,i)=>v.a>0&&v.e<1&&<ellipse key={i} transform={`rotate(${v.arg*180/Math.PI})`} cx={-v.a*v.e*size} rx={v.a*size} ry={Math.sqrt(1-v.e**2)*v.a*size} fill="none" stroke={i?"#ffcb55":"#73dcd6"} strokeDasharray={i?"3 2":undefined} strokeWidth="1.5"/>)}
     </svg>
     <div><strong>{burn<0?"Retrograde":"Prograde"} {Math.abs(burn)} m/s</strong><br/>Ap {km(predicted.ap)}<br/>Pe {km(predicted.pe)}</div>
   </div>
   <input aria-label="Preview velocity change" type="range" min={-Math.min(300,Math.floor(speed(s)))} max="300" step="1" value={burn} onChange={e=>setBurn(+e.target.value)}/>
   <p>Teal shows your orbit. Gold estimates an instant burn now, ignoring drag and fuel limits. Preview only.</p>
   </details>}
 </section>
}
