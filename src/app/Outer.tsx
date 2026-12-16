import { ArrowLeft } from "lucide-react";
import { facilities, issue, jobs, type Facility, type Order, type Outer } from "../program/outer";
import type { useMission } from "./useMission";
import { useState } from "react";

function Vista({o}:{o?:Outer}){
  const ground=o?.landed, trip=o?.trip;
  const progress=trip?1-trip.left/jobs[trip.job].seconds:0;
  return <svg viewBox="0 0 320 154" className="solar-chart" role="img" aria-label={ground?"Callisto settlement under Jupiter":"Argo crossing the asteroid belt"}>
    <defs>
      <linearGradient id="jove" x2="0" y2="1">
        {["#fff0ce","#eeb889","#ad635d","#ffddbe","#ce8365","#f8c68e","#7d474c"].map((color,i)=><stop key={i} offset={i/6} stopColor={color}/>)}
      </linearGradient>
      <clipPath id="jove-rim"><circle cx="242" cy="53" r="56"/></clipPath>
    </defs>
    <rect width="320" height="154" fill="#10172e"/>
    {Array.from({length:88},(_,i)=><circle key={i} cx={i*137%320} cy={i*i*3%151} r={i%6?.65:1.3} fill="#c9e8ff"/>)}
    <g clipPath="url(#jove-rim)">
      <circle cx="242" cy="53" r="56" fill="url(#jove)"/>
      <path d="M180 26Q245 44 310 27M182 47Q243 62 308 48M181 70Q248 84 301 71" fill="none" stroke="#913f39" strokeWidth="6" opacity=".47"/>
      <ellipse cx="225" cy="72" rx="14" ry="6" fill="#b64f42" stroke="#fec799" strokeWidth="3"/>
      <path d="M237 -6Q310 37 233 113H307V-8Z" fill="#1a1837" opacity=".48"/>
    </g>
    {ground?<g>
      <path fill="#556784" d="M0 82 34 64 52 75 93 63 180 98 237 84 261 89 320 53V154H0Z"/>
      <path fill="#b8d7e4" d="M0 92 84 86 158 101 320 81V154H0Z"/>
      <path fill="#6887a7" d="M0 118 114 127 164 154H0ZM184 154 233 130 320 121V154Z"/>
      <path stroke="#e4f8ff" strokeWidth="5" d="M48 107L169 120 266 105"/>
      <g stroke="#172943" strokeWidth="2">
        <path fill="#ffa74c" d="M32 114V99H58V114Z"/><path d="M36 114h22" strokeWidth="6" strokeDasharray="5 3"/>
        {o.forge&&<path fill="#cc764c" d="M73 111V83L87 92V82L100 89V68H109V111Z"/>}
        {o.well&&<path fill="#5ebdcc" d="M236 111 249 60H256L269 111H259L252 79 245 111Z"/>}
        {o.dome&&<><path fill={o.crew?"#79dca5":"#8eb5dd"} d="M126 123a42 35 0 0 1 84 0Z"/><path d="M168 88v35m-37-16h74" fill="none"/><path fill="#ffdc86" d="M155 123v-14h26v14Z"/></>}
      </g>
    </g>:<g>
      <path d="M0 130Q90 18 231 38" fill="none" stroke="#75c3d7" strokeDasharray="4 5"/>
      {Array.from({length:26},(_,i)=><g key={i} transform={'translate('+(50+i*71%120)+' '+i*41%156+') scale('+(i%5+1)/5+')'}>
        <path fill={i%3?"#927876":"#7da6bf"} d="M-12 0 -6 -9 7 -7 12 5 1 12 -10 6Z"/>
        <path fill="#433f57" d="M-10 6 3 1 7 -7 12 5 1 12Z"/>
      </g>)}
    </g>}
    {o&&(!ground||trip)&&<g transform={'translate('+(ground?220-progress*180:25+progress*(trip?.job==="transfer"?210:105))+' '+(ground?36:109-70*progress)+') rotate('+(ground?180:-20)+')'}>
      <path fill="#51ddee" d="M-13 4 -32 0 -13 -4Z"/>
      <path fill="#558ed4" stroke="#bddff7" d="M-9 -19H2V19H-9Z"/>
      <path fill="#f0e4cc" d="M-15 -6H9L20 0 9 6H-15Z"/>
      <path stroke="#ce742e" strokeWidth="5" d="M3 -6V6"/>
    </g>}
  </svg>
}

export function OuterSystem({m,back,stars}:{stars:()=>void;m:ReturnType<typeof useMission>;back:()=>void}){
  const f=m.mission.program.frontier!,d=f.mars.pathfinder!,o=f.outer;
  const [note,setNote]=useState("");
  function button(k:Order,label:string){
    const why=issue(f,k);
    return <><button disabled={!!why} onClick={()=>setNote(m.runExpedition({outer:k}))}>{label}</button>
      {why&&<small>{why}</small>}</>;
  }
  const t=o?.trip;
  const left=Math.ceil(t?.left??0);
  return <section className="expeditions outer">
    <div className="exp-nav">
      <button onClick={back}><ArrowLeft size={14}/> Mars overview</button>
      <Vista o={o}/>
      <div className="exp-summary"><span>{o?.landed?"CALLISTO":"MARS · BELT"}</span><span>{t?"In transit":o?.crew?"6 settlers":o?"Argo ready":"Shipyard"}</span></div>
      {o&&<div className="outer-stores">{(["metal","ice"] as const).map(k=><div key={k}>{Math.floor(o[k])} {k}<progress aria-label={k} max={180} value={o[k]}/></div>)}</div>}
    </div>
    <div className="exp-body">
      {note&&<p role="status">{note}</p>}
      {t&&<article><header>{jobs[t.job].name}<b>{Math.floor(left/60)}m {left%60}s</b></header>
        <progress aria-label="Argo flight" max={jobs[t.job].seconds} value={jobs[t.job].seconds-t.left}/>
        <small>Argo flies automatically, including offline.</small></article>}
      {!o?<article><header>Beyond Mars</header>
        <p>Build Argo at Utopia. Mine the belt, then carry your cargo to Callisto to establish a new colony under Jupiter.</p>
        <p>80 ore · 30 water · Leave 12 water for storms</p>
        <small>Mars stores · {Math.floor(d.ore)} ore · {Math.floor(d.water)} water</small>
        {button("ship","Build Argo")}</article>:!o.landed?<>{!t&&<>
          <article><header>Asteroid belt</header>
            <p>Each trip uses 20 Mars water. One trip to each body meets the launch minimum.</p>
            <small>{Math.floor(d.water)} water · 12 reserved · Hold limit 180 each</small>
            {(["metal","ice"] as const).map(k=><div key={k} className="outer-job">{button(k,jobs[k].name+" · "+jobs[k].seconds+"s")}<small>+{jobs[k].metal} metal · +{jobs[k].ice} ice</small></div>)}
          </article>
          <article><header>Jupiter transfer</header><p>Argo relocates permanently. Landing costs 40 of each resource. Extra cargo speeds construction.</p>
            {button("transfer","Fly to Callisto · 3 min")}</article></>}
          {t&&<p>{t.job==="transfer"?"The crew will follow once the garden habitat is ready.":"Cargo returns to Mars before your next order."}</p>}
        </>:<>
          <article><header>{o.crew?"Independent colony":"Callisto base"}</header>
            <p>Local production · {o.forge?18:6} metal and {o.well?18:6} ice/min</p>
            <small>Storage holds 180 each. {o.crew?"Habitat recycling covers crew needs.":"Rovers keep gathering while you’re away."}</small></article>
          {(Object.keys(facilities) as Facility[]).filter(k=>!o[k]&&(k!=="dome"||o.well&&o.forge)).map(k=>
            <article key={k}><header>{facilities[k].name}</header><p>{facilities[k].benefit}</p>
              {button(k,"Build · "+facilities[k].metal+" metal + "+facilities[k].ice+" ice")}</article>)}
          {o.dome&&!o.crew&&!t&&button("crew","Bring six settlers · 40 ice · 2 min")}
          {o.crew&&<button onClick={stars}>{f.stars?"Open star map":"Build orbital shipyard"}</button>}
          {o.crew&&<article><header>Exports<b>{f.depot}/360 fuel</b></header>
            {!t&&<><p>60 metal + 20 ice · 2 min</p>{button("samples","Send samples · +24 RD")}
            <p>80 ice · 3 min</p>{button("fuel","Supply lunar depot · +60 fuel")}</>}
            {o.data>0&&button("collect","Collect "+o.data+"/72 RD")}</article>}
        </>}
    </div>
  </section>
}
