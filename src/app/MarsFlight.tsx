import {TraversePanel} from "./Traverse";
import {PracticePilot,LandingPilot,Trajectory,TransferPilot} from "./MarsPilot";
import {landingIssue,plot} from "../program/piloting";
import { conditions } from "../program/climate";
import { Terraform } from "./Terraform";
import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { braking, entry, grid, launchIssue, modules, moduleIssue, transfer, type MarsAction, type Module, type Pathfinder } from "../program/mars";
import type { useMission } from "./useMission";

function Basin({d}:{d?:Pathfinder}){
  const {air,lake,soil,forest}=conditions(d?.climate);
  const landed=d?.stage==="surface", storm=landed && grid(d).storm;
  return <svg viewBox="0 0 320 150" className="solar-chart" role="img" aria-label="Pathfinder landing zone in Utopia Planitia">
    <defs><linearGradient id="ares" x2="0" y2="1"><stop stopColor="#221f41"/><stop offset=".67" stopColor="#fa9459"/></linearGradient></defs>
    <path fill="url(#ares)" d="M0 0H320V150H0Z"/>
    <path fill="#75ccda" opacity={air*.64} d="M0 0H320V90H0Z"/>
    <g opacity={lake*.7} fill="#fff4da"><path d="M11 42h90l-24-5-14-8-21 8Z M190 20h87l-16-4-22-6-15 7Z"/></g>
    <circle cx="250" cy="50" r="18" fill="#ffdb9b" opacity=".24"/><circle cx="250" cy="50" r="12" fill="#ffecbc"/>
    {Array.from({length:25},(_,i)=><rect key={i} x={i*71%315} y={i*i%44} width="1.4" height="1.4" fill="#ffe1c7"/>)}
    <path fill="#ac5143" d="M0 66 49 50 73 68 116 73 148 65 165 69 210 54 260 77 320 60V150H0Z"/>
    <path fill="#763445" d="M0 51 28 60 42 76 114 82 162 73 195 83 289 66 320 38V150H0Z"/>
    <path fill="#c56648" d="M0 90 78 85 140 91 245 82 320 88V150H0Z"/>
    <path fill="#9d463b" d="M0 102 55 90 101 102 65 105 0 133ZM191 150 239 133 299 128 320 116V150Z"/>
    <path fill="#55283b" d="M0 127 51 118 72 125 115 128 160 150H0ZM253 150 292 131 320 127V150Z"/>
    <g opacity={soil}>
      <path fill="#777143" d="M0 87L114 80 156 86 290 70 320 60V115L251 127 158 150 60 117 0 128Z"/>
      <path fill="#9ab358" d="M0 97L97 85 151 91 320 74V96L242 104 212 130 110 122 54 110 0 112Z"/>
    </g>
    <g opacity={lake}>
      <path fill="#296f89" d="M0 94L126 85 162 88 320 70V81L236 85 285 96 264 111 302 123 229 150H158L267 124 246 111 268 97 204 86 124 92 0 105Z"/>
      <path fill="none" stroke="#86e2e4" strokeWidth="2" d="M0 103L127 91M245 111L266 97 208 86M183 146L274 124"/>
    </g>
    {Array.from({length:Math.floor(forest*38)},(_,i)=>{
      const x=i%2?8+i*17%54:284+i*13%32;
      const y=86+i*11%40;
      return <g key={i} transform={'translate('+x+' '+y+') scale('+(0.5+(y-86)/65)+')'}>
        <path stroke="#453b30" strokeWidth="3" d="M0 0V-12"/>
        <path fill="#154e43" d="M0 -26 -9 -4H9Z"/><path fill="#66a956" d="M0 -26 -9 -4 0 -8Z"/>
      </g>
    })}
    <g stroke="#492536" strokeWidth="2">
      <path fill="#d4ddeb" d="M67 93V71H89V93Z"/><path fill="#ffc267" d="M67 77H89V83H67Z"/>
      <path stroke="#d9ecff" d="M78 71V58M69 58Q78 68 87 58" fill="none"/>
      {landed && <>
        <path d="M145 112 157 92H174L186 112M156 109H177" fill="none"/>
        <path fill="#eee7d8" d="M148 101V90L158 80H173L182 90V101Z"/><path fill="#24435c" d="M157 86H174V93H157Z"/>
        {d.array && <g fill="#326092">{[0,1,2].map(i=><path key={i} transform={'translate('+i*21+' 0)'} d="M77 106H96L89 118H70ZM82 118V123"/>)}</g>}
        {d.drill && <path fill="#efae54" d="M207 101 216 63H222L232 101H224L219 80 214 101ZM210 75H229V81H210Z"/>}
        {d.habitat && <><path fill="#dbdbe2" d="M185 124a33 27 0 0 1 66 0Z"/><path fill={d.crew?"#ffd271":"#344c63"} d="M192 110H244V117H192Z"/></>}
      </>}
    </g>
    {!landed && <g transform={'translate(160 '+(d?.stage==="descent"?54:25)+')'}><path d="M-50 -17 -10 -5" stroke="#ffd593" strokeDasharray="3 4"/><path fill="#fff1cf" d="M-10 -8 9 1 7 10 -12 3Z"/><path fill="#e35d36" d="M-12 -6 -28 -10 -13 1Z"/></g>}
    {storm && <><path fill="#ca743b" opacity=".55" d="M0 0H320V150H0Z"/>{Array.from({length:24},(_,i)=><path key={i} stroke="#ffc899" opacity=".5" d={'M'+i*63%320+' '+i*37%148+'l40 -4'}/>)}</>}
  </svg>
}

export function MarsFlight({m,back}:{m:ReturnType<typeof useMission>;back:()=>void}){
  const p=m.mission.program,f=p.frontier!,d=f.mars.pathfinder;
  const [manual,mode]=useState<"course"|"landing"|"rover"|"practice"|null>(null);
  const [climate,showClimate]=useState(false);
  const [fast,setFast]=useState(false),[angle,setAngle]=useState(12),[height,setHeight]=useState(300),[note,setNote]=useState("");
  function act(a:MarsAction){setNote(m.runExpedition(a))}
  const plan=transfer(p.simTimeSec,fast),issue=launchIssue(p,fast);
  const heat=entry(d?.fast??fast,angle).heat;
  const burn=braking(d?.speed??0,height);
  const next=(Object.keys(modules) as Module[]).find(k=>!d?.[k]);
  const weather=d&&grid(d);
  const reason=d&&next?(moduleIssue(d,next)||(next==="crew"&&f.depot<80?"Send a tanker for the crew transfer.":"")):"";
  if(manual==="practice" && d?.stage==="surface")return <PracticePilot p={p} back={()=>mode(null)}/>;
  if(manual==="rover" && d?.stage==="surface")return <TraversePanel w="mars" m={m} back={()=>mode(null)}/>;
  if(manual==="course" && !d)return <TransferPilot p={p} note={note} act={act} back={()=>{setNote("");mode(null)}}/>;
  if(d?.stage==="descent" && (manual==="landing" || d.controls))return <LandingPilot d={d} act={act} note={note}
    back={()=>{if(d.controls)act({mars:"reset"});mode(null)}}/>;
  return <section className="expeditions pathfinder">
    <div className="exp-nav">
      <button onClick={back}><ArrowLeft size={14}/> Mars overview</button>
      {d?.stage==="cruise" && d.course?<Trajectory course={d.course} remaining={d.remaining}/>:<Basin d={d}/>}
      <div className="exp-summary"><span>UTOPIA PLANITIA</span><span>{f.depot} depot fuel</span></div>
    </div>
    <div className="exp-body">
      {!d && <>
        <button onClick={()=>mode("course")}>Plan manual transfer</button>
        <article><header>Pathfinder · Lunar orbit to Mars</header>
          <p>Send a robotic lander to prepare a home for four settlers. Choose a departure, then guide entry and ignition.</p>
          <div className="exp-tabs"><button aria-pressed={!fast} onClick={()=>setFast(false)}>Next window</button><button aria-pressed={fast} onClick={()=>setFast(true)}>Express</button></div>
          <p>{fast?"Immediate departure · hotter entry":"Launch in "+Math.ceil(plan.wait)+"s · cooler entry"}</p>
          <small>Arrival in {Math.ceil(plan.seconds)}s · {fast?160:120} fuel · Compressed transfer</small>
        </article>
        {issue&&<p className="exp-issue">{issue}</p>}
        <button disabled={!!issue} className="primary" onClick={()=>act({mars:"depart",fast})}>Commit transfer</button>
        <small>Entry pauses for your commands. You can leave and resume at any time.</small>
      </>}
      {d?.stage==="cruise" && <>
        <article><header>{d.remaining>(d.course?plot(0,d.course).duration:60)?"Awaiting departure":d.remaining?"Mars transfer":"Entry ready"}</header>
          <p>{d.course?"Manual · "+d.course.boost+" m/s":d.fast?"Express":"Window transfer"} · {Math.ceil(d.remaining)}s to entry</p>
          <small>Arrive at 80 km and {d.fast?"5.85":"5.50"} km/s. Keep peak heating below the shield limit.</small>
        </article>
        <button disabled={d.remaining>0} className="primary" onClick={()=>act({mars:"coast"})}>Begin entry</button>
      </>}
      {d?.stage==="entry" && <>
        <article><header>01 / Atmospheric entry<b>{angle}°</b></header>
          <input aria-label="Entry angle" type="range" min={8} max={20} value={angle} onChange={e=>setAngle(+e.target.value)}/>
          <p>Peak heat {heat.toFixed(1)}% · {angle<10?"Skip risk":heat>100?"Shield overload":"Safe corridor"}</p>
          <small>Enter at 10° or more to avoid skipping. Keep heat under 100%. The chute opens at 8 km.</small>
        </article>
        <button className="primary" onClick={()=>act({mars:"enter",value:angle})}>Enter atmosphere</button>
      </>}
      {d?.stage==="descent" && <>
        <button onClick={()=>mode("landing")}>Pilot final descent</button>
        <article><header>02 / Engine ignition<b>{height} m</b></header>
          <p>Chute released at 1 km · {d.speed.toFixed(1)} m/s</p>
          <input aria-label="Ignition altitude" type="range" min={150} max={450} step={5} value={height} onChange={e=>setHeight(+e.target.value)}/>
          <p>Touchdown {burn.impact.toFixed(1)} m/s · {burn.impact<=5?"Safe":burn.used>260?"Lower ignition to save fuel":"Ignite higher to slow down"}</p>
          <small>Target ≤5 m/s. The computer holds 2 m/s after braking until the tanks run dry.</small>
        </article>
        <button className="primary" onClick={()=>act({mars:"burn",value:height})}>Execute landing burn</button>
      </>}
      {d?.stage==="lost" && <>
        <article><header>Contact lost</header><p>{d.controls?landingIssue(d.controls):d.angle<10?"Skipped out of the atmosphere. Steepen your approach.":d.heat>100?"Heat shield failed. Try a shallower entry.":"Impact at "+d.impact.toFixed(1)+" m/s. Adjust ignition until the forecast is safe."}</p></article>
        <button onClick={()=>act({mars:"retry"})}>Retry from entry · Free</button>
      </>}
      {d?.crew && <div className="exp-tabs">
        <button aria-pressed={!climate} onClick={()=>showClimate(false)}>Settlement</button>
        <button aria-pressed={climate} onClick={()=>showClimate(true)}>Terraform</button>
      </div>}
      {d?.crew && climate?<Terraform d={d} act={act}/>:d?.stage==="surface" && weather && <>
        <button onClick={()=>mode("rover")}>Drive Mars rover</button>
        <article><header>{d.crew?"Utopia · 4 settlers":"Pathfinder landed"}<b>Landing {d.impact.toFixed(1)} m/s</b></header>
          <p>{weather.storm?"Dust storm":"Clear skies"} · {weather.change}s to change · {weather.demand}/{weather.power} kW</p>
          <p>{Math.floor(d.ore)} ore · {Math.floor(d.water)} water</p>
          <small>Rover +20 ore/min{d.drill?" · Drill "+(weather.demand>weather.power?"paused":"+30 water/min"):""}{d.crew?" · Crew uses 6 water/min":""}. Local stores hold 120 each.</small>
        </article>
        {next?<><article><header>{modules[next].name}</header>
          <p>{next==="crew"?"Automated transfer · 80 depot fuel + 30 water · Keep 12 in reserve":modules[next].ore+" ore"+(modules[next].water?" + 20 water":"")}</p>
          {reason&&<small>{reason}</small>}</article>
          <button disabled={!!reason} className="primary" onClick={()=>act({mars:next})}>{next==="crew"?"Bring settlers":"Build "+modules[next].name}</button></>:
          <p role="status">Settlement operational · +24 RD/h. {d.climate?"Check Terraform for restoration progress.":"Open Terraform to start restoring the basin."}</p>}
        <button onClick={()=>mode("practice")}>Practice Pathfinder flight</button>
        <small>Dust reduces solar output for two minutes every ten minutes. The habitat gets power first. The drill resumes when skies clear.</small>
      </>}
      {note&&<p role="status">{note}</p>}
    </div>
  </section>
}
