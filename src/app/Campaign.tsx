import { useState } from "react";
import { ArrowRight, Check, Flag, Radio } from "lucide-react";
import { achieved, chapters, nextPlan, type Plan } from "../program/campaign";
import { label } from "../program/stars";
import type { useMission } from "./useMission";
import { Honors } from "./Honors";
import { honors } from "../program/honors";
import { cue } from "./sound";
import "./campaign.css";

const colors = ["#ffb563","#f59576","#59baff","#c7d4e5","#dfc894","#f1794a","#96cc69","#dfab83","#abafff","#50dabc"];
// Each expedition adds a different embroidered silhouette to the flight jacket.
export function Insignia({index:i}:{index:number}) {
  const color=colors[i];
  return <svg className="chapter-mark" viewBox="0 0 64 68" aria-hidden="true">
    <path d="M32 2 60 16V46L32 65 4 46V16Z" stroke={color} strokeWidth="3" fill="#081528"/>
    <path d="M32 7 55 19V43L32 59 9 43V19Z" stroke={color} strokeDasharray="2 1" fill="#172c46"/>
    <path d="M16 22h3v3h-3zm28 4h2v2h-2zm-5-11h2v2h-2zM13 35h2v2h-2z" fill="white"/>
    {i===8?<g><path d="M10 43 42 21 35 43 30 35Z" fill="#d9efff"/><path d="M18 47 31 37 34 43Z" fill="#ffbe52"/><path d="M45 12l2 6 6 2-6 2-2 6-2-6-6-2 6-2Z" fill={color}/></g>:
    i===1?<g><path d="M15 30a17 17 0 0 1 34 0l-8-3-9 4-9-4Z" fill={color}/><path d="m16 30 16 14 16-14M23 27l9 17 9-17" fill="none" stroke="#d8e8ef"/><path d="M27 42h10v7H27Z" fill="#fff3ce"/></g>:
    i===0?<g><path d="M32 12 38 24V34L43 41 32 37 21 41 26 34V24Z" fill="#f9efd8"/><path d="M27 39h10l-5 13Z" fill={color}/><circle cx="32" cy="26" r="3" fill="#224165"/></g>:
    <g><circle cx="32" cy="33" r="16" fill={color}/><path d="M22 20q-6 24 25 18A16 16 0 0 1 22 20" fill="#0a1a37" opacity=".47"/>
    {i===2&&<ellipse cx="32" cy="33" rx="23" ry="6" fill="none" stroke="#eefafa" strokeWidth="2" transform="rotate(-27 32 33)"/>}
    {(i===3||i===5)&&<g fill="#142036" opacity=".4"><circle cx="26" cy="26" r="5"/><circle cx="38" cy="38" r="4"/><circle cx="22" cy="37" r="2"/></g>}
    {i===4&&<path d="M17 41h30M24 41V30h6v11M36 41V21h9l-3 4 3 3h-9" stroke="#13283a" fill="#fff0c9" strokeWidth="2"/>}
    {(i===6||i===9)&&<path d={i===6?"M22 40 32 19 42 40H34V46H30V40Z":"M32 46Q24 40 21 25Q37 26 32 46M32 39Q29 20 45 24Q43 36 32 39"} fill="#103d3e"/>}
    {i===7&&<path d="M18 26h28M16 33h32M20 41h24" stroke="#8d4933" strokeWidth="4"/>}</g>}
  </svg>;
}

type Mission = ReturnType<typeof useMission>;
export function Campaign({m,go}:{m:Mission;go:(plan:Plan)=>void}) {
  const p=m.mission.program, book=p.campaign, plan=nextPlan(p);
  const current=achieved(p).map((done,i)=>done||!!book?.earned.includes(i));
  const pending=current.findIndex((yes,i)=>yes&&!book?.claimed.includes(i));
  const focus=current.indexOf(false);
  const [selected,select]=useState(pending>=0?pending:focus>=0?focus:9);
  const [receipt,mark]=useState<number>();
  const [tab,show]=useState<"chapters"|"archive"|"medals">("chapters");
  const archive=tab==="archive";
  const medals=honors(p);
  const ready=medals.filter(m=>m.earned&&!book?.medals?.includes(m.id)).length;
  function showMedals() {
    show("medals");
    document.querySelector('dialog[aria-label="Space Program"]')?.scrollTo(0,0);
  }
  const quiet=book?.quiet ?? (m.mission.tutorial.status==="off");
  const [num,title,goal,headline,credits,rd]=chapters[selected];
  const claimed=book?.claimed.includes(selected);
  const done=current[selected];
  const earned=current.filter(Boolean).length;
  const network=p.frontier?.stars;
  const payout=(credits?credits.toLocaleString("en-US")+" C + ":"")+rd+" RD";
  const list=archive ? [...(book?.earned??[])].reverse() : chapters.map((_,i)=>i);
  const open=(i:number)=>{
    select(i);mark(undefined);
    document.querySelector('dialog[aria-label="Space Program"]')?.scrollTo(0,0);
  };
  const next=current.findIndex((yes,i)=>yes&&!book?.claimed.includes(i) && i!==selected);
  return <section className="campaign">
    <div className="program-tabs">
      <button aria-pressed={tab==="chapters"} onClick={()=>show("chapters")}>Chapters · {earned}/10</button>
      <button aria-pressed={tab==="medals"} onClick={showMedals}>Medals{ready>0 && <b>+{ready}</b>}</button>
      <button aria-pressed={archive} onClick={()=>{show("archive");if(book?.earned.length)open(book.earned.at(-1)!)}}>Flight museum</button>
    </div>
    {tab==="medals"?<Honors m={m} list={medals} earned={earned}/>:<>
    {!archive && earned===chapters.length && <button onClick={showMedals}>{book?.finale?"View constellation":"Optional finale · "+(book?.medals?.length??0)+"/12 medals"} <ArrowRight size={16}/></button>}
    <div key={selected} className={'chapter-wrap'+(receipt===selected?' stamped':'')} style={{borderColor:colors[selected]}}>
      <div className="chapter-heading">
        <Insignia index={selected}/>
        <div><small style={{color:colors[selected]}}>CHAPTER {num} · {done?"COMPLETE":selected===focus?"IN PROGRESS":"PREVIEW"}</small>
        <h3>{title}</h3></div>
      </div>
      <p>{done?headline:goal}</p>
      {selected===9 && done && network?.firstLiving!==undefined && <p>First living world · {label(network.firstLiving,network.seed)}</p>}
      {selected===1&&!done&&<p>{p.completed.hop?"✓":"○"} Booster separation  ·  {p.completed.recovery?"✓":"○"} Safe return</p>}
      {done&&!claimed?<button className="primary" onClick={()=>{if(m.claim(selected)){cue([440,554,659,880],.15);mark(selected)}}}>Collect {payout}</button>:
        <small role="status">{claimed?"Grant collected":"Chapter grant"} · {payout}</small>}
      {receipt===selected && <strong role="status">Patch added to your collection</strong>}
      {done&&claimed && next>=0 && <button onClick={()=>open(next)}>Next grant · {chapters[next][1]} <ArrowRight size={15}/></button>}
    </div>
    {!archive && <div className="director">
      <header><Flag size={15}/> Next objective
        <button aria-pressed={!quiet} onClick={m.toggleDirector}><Radio size={14}/> Milo {quiet?"off":"on"}</button>
      </header>
      {!quiet&&<div><span className="milo-face" aria-hidden="true"/><p>{plan.tip}</p></div>}
      <button className="primary" onClick={()=>plan.action==="program"?open(book?.claimed.includes(1)?2:1):go(plan)}>{plan.label}<ArrowRight size={16}/></button>
    </div>}
    {archive && !earned && <p>Complete your first chapter to display a mission patch here.</p>}
    <div className="chapter-list">{list.map(i=><button key={i} aria-pressed={i===selected} onClick={()=>open(i)}>
      <Insignia index={i}/><span>{chapters[i][0]} · {chapters[i][1]}
      <small>{archive?chapters[i][3]:chapters[i][2]}</small></span>
      {current[i] && (book?.claimed.includes(i)?<Check size={17}/>:<b>Claim</b>)}
    </button>)}</div>
    </>}
  </section>;
}
