import { useState } from "react";
import { conditions, plan, projects, type ClimateOrder } from "../program/climate";
import type { Pathfinder } from "../program/mars";

export function Terraform({d,act}:{d:Pathfinder;act:(a:ClimateOrder)=>void}){
  const [rapid,setRapid]=useState(false);
  const c=d.climate;
  const {index,pressure,temperature,lake,soil,forest,progress}=conditions(c);
  const project=projects[index];
  const {ore,water,seconds,issue}=plan(d,index,rapid);
  const left=Math.ceil(c?.remaining??0);
  return <>
    <article className="climate">
      <header>Terraforming <b>{index} / {projects.length}</b></header>
      <div className="readings">
        <span>Pressure<strong>{pressure.toFixed(1)} kPa</strong></span>
        <span>Surface<strong>{temperature.toFixed(1)} °C</strong></span>
        <span>Water<strong>{Math.floor(lake*100)}%</strong></span>
        <span>Soil<strong>{Math.floor(soil*100)}%</strong></span>
        <span>Forest<strong>{Math.floor(forest*100)}%</strong></span>
        <span>Settlers<strong>4</strong></span>
      </div>
      <small>Percentages track restoration targets for Utopia. Habitats stay sealed.</small>
    </article>
    {project?<article>
      <header>{project.name}</header>
      <p>{project.goal}</p>
      {left ? <>
        <progress aria-label="Terraforming progress" max={1} value={progress}/>
        <p>{Math.floor(left/60)}m {left%60}s left · Continues offline</p>
      </>:<>
        <div className="exp-tabs">
          <button aria-pressed={!rapid} onClick={()=>setRapid(false)}>Standard</button>
          <button aria-pressed={rapid} onClick={()=>setRapid(true)}>Double speed</button>
        </div>
        <p>{ore} ore · {water} water · {seconds/60} min</p>
        <small>Stores hold {Math.floor(d.ore)} ore and {Math.floor(d.water)} water. The crew keeps 12 water for storms.</small>
        {issue&&<small className="exp-issue">{issue}</small>}
        <button className="primary" disabled={!!issue} onClick={()=>act({mars:"terraform",index,rapid})}>Start project</button>
      </>}
    </article>:<article><header>Utopia forest established</header><p>The new field station adds 24 RD/h. Open Outer system from Mars overview to build Argo.</p></article>}
  </>;
}
