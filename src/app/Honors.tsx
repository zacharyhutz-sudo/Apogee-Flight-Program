import { useRef, useState } from "react";
import { Award, Check, Compass, Leaf, Orbit, Star } from "lucide-react";
import { chapters } from "../program/campaign";
import { finaleResearch, type Medal } from "../program/honors";
import { label } from "../program/stars";
import type { useMission } from "./useMission";
import { cue } from "./sound";

// Each collected medal lights a star. The finale closes the orbit.
const lights = [[26,69],[42,45],[68,47],[88,21],[116,32],[146,17],
  [170,38],[206,28],[241,41],[267,29],[301,42],[324,67]];
function Sky({lit,finale}:{lit:boolean[];finale:boolean}) {
  return <svg className="honor-sky" viewBox="0 0 350 110" aria-hidden="true">
    <defs>
      <linearGradient id="night" x2="0" y2="1"><stop stopColor="#071023"/><stop offset=".58" stopColor="#19375b"/><stop offset="1" stopColor="#397d9f"/></linearGradient>
      <linearGradient id="planet-rise" x2="0" y2="1"><stop stopColor={finale?"#77f2bf":"#86dbff"}/><stop offset=".2" stopColor="#297896"/><stop offset=".59" stopColor="#13456a"/><stop offset="1" stopColor="#0d1e34"/></linearGradient>
    </defs>
    <rect width="350" height="110" fill="url(#night)"/>
    {Array.from({length:77},(_,i)=><rect key={i} x={i*41%350} y={i*i*29%97} width={i%11?1:2} height={i%11?1:2} opacity={i%3?.45:.8} fill="#e6efff"/>)}
    <path d="M0 106Q170 24 350 103V110H0Z" fill="url(#planet-rise)" strokeWidth="2.5" stroke="#beffff"/>
    <path d="M0 108Q170 26 350 105V111H0Z" fill="url(#planet-rise)"/>
    <g fill={finale?"#6bd890":"#8bc6da"} opacity=".65">
      <path d="m68 84 38-11 27-3 8 4 20-1-3 4-19 2-6 5-19 1-5 6-14-3-6-5ZM189 68l43 3 3 3 18 1-6 3-24-2-10 7-4-2-5-6Z"/>
      <path d="m231 81 16-1 26 4 4 4 20 4-10 3-34-6-24-2ZM42 96l20-5 20 3-37 4Z"/>
    </g>
    <polyline points={lights.join(" ")} fill="none" stroke="#a0c2dd" strokeWidth=".9" strokeDasharray="2.5 3" opacity=".6"/>
    {lights.map(([x,y],i)=><g key={i} transform={`translate(${x} ${y})`}>
      {!!i&&lit[i-1]&&lit[i]&&<line x1={lights[i-1][0]-x} y1={lights[i-1][1]-y} stroke="#ffdc84" strokeWidth="1.3"/>}
      {lit[i]?<g className="honor-star" style={{animationDelay:i*.065+"s"}}>
        <circle r="8" fill="#ffc654" opacity=".15"/>
        <path d="M0-7 2-2 6 0 2 2 0 7-2 2-6 0-2-2Z" fill="#ffe195"/>
        <rect x="-1.5" y="-1.5" width="3" height="3" fill="white"/>
      </g>:<circle r="3.1" stroke="#a2c0da" fill="#0f2034"/>}
    </g>)}
    {finale&&<path d="M26 69Q174 130 324 67" fill="none" stroke="#ffdc84" strokeWidth="1.4" strokeDasharray="4 2"/>}
  </svg>;
}

const groups = [["Flight & orbit", Orbit], ["Surface exploration", Compass], ["Beyond Sol", Leaf]] as const;
export function Honors({m,list,earned}:{m:ReturnType<typeof useMission>;list:Medal[];earned:number}) {
  const p=m.mission.program, book=p.campaign, n=p.frontier?.stars;
  const lit=list.map(item=>!!book?.medals?.includes(item.id));
  const count=lit.filter(Boolean).length;
  const done=!!book?.finale;
  const ready=!done && count===list.length && earned===chapters.length;
  const world=n?.firstLiving!==undefined?label(n.firstLiving,n.seed):"your first living world";
  const [receipt,setReceipt]=useState("");
  const header=useRef<HTMLElement>(null);
  function claim(id:string) {
    if (!m.collectMedal(id)) return;
    setReceipt(id);
    cue(id==="finale"?[392,494,587,784,988,1175]:[523,784,1047],id==="finale" ? .24 : .14);
    if (id==="finale" || count+1===list.length) header.current?.scrollIntoView({block:"center"});
  }
  return <>
    <section className={"constellation"+(done?" complete":"")} ref={header}>
      <Sky key={done?"lit":"sky"} lit={lit} finale={done}/>
      <div>
        <small>{done?"PROGRAM COMPLETE":"OPTIONAL FINALE"}<br/>{earned}/{chapters.length} chapters · {count}/{list.length} medals</small>
        <h3>{done?"A sky full of life":"Constellation"}</h3>
        {done?<p role="status">From a single launchpad on Earth to the first harvests on {world}, your crews have brought life to three worlds. The charts are yours to keep exploring.</p>:
          <p>{ready?"All twelve lights are shining. Close the orbit to finish your program.":"Complete ten chapters and collect every medal to light the constellation."}</p>}
        {ready?<button className="primary" onClick={()=>claim("finale")}><Star size={16}/> Finish program · +{finaleResearch} RD</button>:
          <small>{done?"Final grant collected · +"+finaleResearch+" RD":"Final grant · "+finaleResearch+" RD. Keep playing after the finale."}</small>}
      </div>
    </section>
    {groups.map(([name,Icon],i)=><section key={name} className="medal-group">
      <h4><Icon size={17}/>{name}</h4>
      {list.slice(4*i,4*i+4).map(item=>{
        const {id,title,goal,progress,total,rd}=item;
        const claimed=book?.medals?.includes(id);
        return <article key={id} className={claimed?"collected":item.earned?"available":""}>
          <div className="medal-copy">
            <Award size={22}/>
            <div><strong>{title}</strong><p>{goal}</p></div>
            {claimed?<span role={receipt===id?"status":undefined}><Check size={14}/> +{rd} RD</span>:<span>{progress}/{total}</span>}
          </div>
          {!claimed && (item.earned?<button className="primary" aria-label={"Collect "+title} onClick={()=>claim(id)}>Collect +{rd} RD</button>:
            <div className="medal-track"><progress aria-label={title} value={progress} max={total}/><small>+{rd} RD</small></div>)}
        </article>;
      })}
    </section>)}
  </>;
}
