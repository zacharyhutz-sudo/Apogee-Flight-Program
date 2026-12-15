import { useState } from "react";
import { Check, ChevronRight, Lock, Users } from "lucide-react";
import { ensureCrew, PILOT_BY_ID } from "../program/program";
import { MOON_DUTIES, moonDuty, type MoonDuty } from "../program/pilots";
import {
  berths, colonyTier, colonyTiers, lunarBonus, lunarDutyIssue, lunarLevel,
  lunarPosts, lunarProduction, lunarPowerBalance, LUNAR_FACILITIES, type LunarKind,
} from "../program/lunar";
import type { useMission } from "./useMission";
import "./colony.css";

export function ColonyPanel({m, inspect}: {
  m: ReturnType<typeof useMission>; inspect: (kind: LunarKind)=>void;
}) {
  const program = m.mission.program;
  const c = program.lunar;
  const crew = ensureCrew(program);
  const tier = colonyTier(c);
  const next = colonyTiers[tier+1];
  const [tab, setTab] = useState<"progress"|"crew">("progress");
  const [post, setPost] = useState<MoonDuty>("mining");
  const [note, setNote] = useState("");
  const staffed = crew.pilots.filter(p=>moonDuty(p.duty));
  const rates = lunarProduction(c,crew);
  const rateLabel = post==="mining" ? rates.ore.hourly+" ore · "+rates.ice.hourly+" ice"
    : post==="refining" ? rates.propellant.hourly+" propellant" : rates.research.hourly+" RD";
  const current = staffed.find(p=>p.duty===post);
  const facility = c.buildings.find(b=>b.kind===lunarPosts[post].kind);
  const unavailable = lunarPowerBalance(c).net<0 || facility?.standby;
  function assign(id:string, duty?:MoonDuty) {
    const err = m.setPilotDuty(id,duty);
    setNote(err || PILOT_BY_ID[id].callsign + (duty ? " assigned to "+duty+"." : " released from duty."));
  }
  return <section className="colony-panel">
    <div className="colony-banner">
      <span>MOON · {tier+1} / 5</span><strong>{colonyTiers[tier].name}</strong>
      <span><Users size={15}/> {staffed.length}/{berths(c)} berths</span>
    </div>
    <div className="colony-nav">{(["progress","crew"] as const).map(key=>
      <button key={key} aria-pressed={tab===key} onClick={()=>setTab(key)}>{key==="progress"?"Milestones":"Lunar crew"}</button>)}</div>
    {tab==="progress" ? <>
      <ol className="tier-list">{colonyTiers.map((t,i)=>
        <li key={t.name} data-state={i<=tier?"done":i===tier+1?"next":"locked"}>
          {i<=tier?<Check size={17}/>:i===tier+1?<ChevronRight size={17}/>:<Lock size={14}/>}
          <strong>{t.name}</strong><span>{t.reward}</span>
        </li>)}</ol>
      {next ? <><h3>Reach {next.name}</h3>
        {next.requirements.map(([kind,level])=>{
          const now=lunarLevel(c,kind);
          return <button className="tier-goal" key={kind} onClick={()=>inspect(kind)}>
            {LUNAR_FACILITIES[kind].shortName}
            <span>{now>=level?"✓ Complete":now?"Upgrade to Lv "+level:"Build"+(level>1?" to Lv "+level:"")}</span>
          </button>;
        })}</> : <p>Spaceport complete. Every staffed facility gets 10 extra percentage points of output.</p>}
    </> : <>
      <div className="colony-nav">{MOON_DUTIES.map(d=>
        <button key={d} aria-pressed={d===post} onClick={()=>{setPost(d);setNote("")}}>{lunarPosts[d].label}</button>)}</div>
      <p>Boost {lunarPosts[post].output}. Assigning a pilot ends their previous duty. Flight takes priority.</p>
      {tier >= lunarPosts[post].tier && <div className="moon-benefit">Current output · {rateLabel} per hour</div>}
      {current && <button className="tier-goal" onClick={()=>assign(current.id)}>
        {PILOT_BY_ID[current.id].callsign} · {unavailable?"Paused":"+"+ +(lunarBonus(c,crew,post)*100).toFixed(2)+"%"}<span>Release</span>
      </button>}
      {note && <p role="status">{note}</p>}
      {tier < lunarPosts[post].tier ? <button onClick={()=>setTab("progress")}>
        Unlock at {colonyTiers[lunarPosts[post].tier].name} ›
      </button> : <>
        {unavailable && <p>Production paused. Check power and standby at the facility.</p>}
        {crew.pilots.filter(p=>p!==current).map(p=>{
          const issue=p.status!=="ready"?p.status:lunarDutyIssue(c,crew,p.id,post);
          const bonus=lunarBonus(c,{...crew,pilots:[{...p,duty:post}]},post);
          const def=PILOT_BY_ID[p.id];
          return <div className="moon-pilot" key={p.id}>
            <div><strong>{def.callsign} · Lv {p.level}</strong>
              <small>{issue || (p.duty?"Leaves "+p.duty:"Available")}</small></div>
            <button disabled={!!issue} onClick={()=>assign(p.id,post)}>
              {current?"Replace "+PILOT_BY_ID[current.id].callsign:"Assign"}{!issue && " +"+ +(bonus*100).toFixed(2)+"%"}
            </button>
          </div>;
        })}
        {crew.pilots.length===staffed.length && <p>Recruit additional pilots in Crew at Earth Range.</p>}
      </>}
      <button onClick={()=>inspect("habitat")}>{berths(c)?"Inspect":"Build"} Habitat</button>
    </>}
  </section>;
}
