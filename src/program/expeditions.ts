import {fieldOrder, type SurfaceOrder} from "./traverse.ts";
import {advanceStars, starOrder, validNetwork, type Network, type StarAction} from "./stars.ts";
import { order, advanceOuter, reserved, validOuter, type Order, type Outer } from "./outer.ts";
import { advanceClimate, projects } from "./climate.ts";
import { advanceSurface, marsMission, validPathfinder, type MarsAction, type Pathfinder } from "./mars.ts";
import type { Program } from "./program.ts";
import { lunarLaunchIssue, lunarLevel } from "./lunar.ts";

export const worlds = {
  earth: { name: "Earth", gravity: 1, air: "Breathable", resource: "Manufacturing" },
  moon: { name: "Moon", gravity: 0.166, air: "Vacuum", resource: "Ore & ice" },
  mars: { name: "Mars", gravity: 0.38, air: "Thin CO₂", resource: "Polar ice" },
} as const;

export const routes = {
  tanker: { name:"Earth tanker", seconds:60, ore:0, ice:0, prop:180, fuel:0, payload:"120 depot fuel" },
  survey: { name:"Mars survey", seconds:120, ore:10, ice:0, prop:20, fuel:40, payload:"Landing site scan" },
  freight: { name:"Mars freight", seconds:180, ore:60, ice:30, prop:30, fuel:80, payload:"60 ore · 30 ice" },
} as const;
export type Route = keyof typeof routes;
export type Dispatch = {route:Route; count:number};
export type ExpeditionAction = SurfaceOrder | StarAction | {outer:Order} | Dispatch | MarsAction | "station" | "collect";
type Phase = "ascent" | "docked" | "outbound" | "return";
export interface Trip extends Dispatch {phase:Phase; remaining:number}
export const ships = ["Atlas", "Kestrel", "Meridian"] as const;
export interface Frontier {
  stars?:Network;
  outer?:Outer;
  depot:number;
  fleet: (Trip|null)[];
  mars:{pathfinder?:Pathfinder;surveyed:boolean; ore:number; ice:number; station:number; data:number};
  deliveries:number;
}
export function frontier(): Frontier {
  return {depot:0, fleet:ships.map(()=>null), mars:{surveyed:false, ore:0, ice:0, station:0, data:0}, deliveries:0};
}
export const stations = [
  {name:"Survey station", ore:120, ice:60, rate:12},
  {name:"Ice observatory", ore:180, ice:90, rate:24},
  {name:"Climate laboratory", ore:240, ice:120, rate:36},
] as const;
function baseRate(f:Frontier){return (stations[f.mars.station-1]?.rate ?? 0)+(f.mars.pathfinder?.crew?24:0)}
export function scienceRate(f:Frontier){
  return baseRate(f)+(f.mars.pathfinder?.climate?.completed===projects.length?24:0);
}
export const depotCap = 360;
export const dataCap = 72;

const ascent = 20, turnaround = 30;

// Tanker occupies slot zero so a pair of stranded carriers cannot block refueling.
export function quote(p: Program, {route,count}: Dispatch) {
  const state=p.frontier ?? frontier();
  const c=p.lunar;
  const slot=route==="tanker" ? 0 : state.fleet.findIndex((t,i)=>i>0 && !t);
  const r=routes[route];
  const cost={ore:r.ore*count, ice:r.ice*count, prop:r.prop*count};
  let issue="";
  if (!Number.isInteger(count) || count<1 || count>3 || (route==="survey" && count!==1)) issue="Invalid delivery count.";
  else if (!c.unlocked) issue="Land on the Moon to unlock expeditions.";
  else if(route==="tanker") {
    if(state.fleet[0]) issue="Atlas is already in flight.";
    else if(state.depot+reserved(state)+120*count>depotCap) issue="Reduce deliveries or use depot fuel first.";
    else if(p.propellant<cost.prop) issue="Collect more Earth propellant.";
  } else {
    issue=lunarLaunchIssue(c);
    if(!issue && route==="survey" && (state.mars.surveyed || state.fleet.some(t=>t?.route==="survey")))
      issue=state.mars.surveyed?"Survey complete.":"Survey underway.";
    if(!issue && route==="freight" && !state.mars.surveyed) issue="Complete the Mars survey first.";
    if(!issue && route==="freight" && !lunarLevel(c,"isru")) issue="Build the lunar propellant plant.";
    if(!issue && route==="survey" && !lunarLevel(c,"isru") && c.propellant<cost.prop) issue="Build the lunar propellant plant and collect fuel.";
    if(!issue && route==="freight") {
      const needed=stations.slice(state.mars.station).reduce((n,s)=>n+s.ore,0);
      const booked=state.fleet.reduce((n,t)=>n+(t?.route==="freight"?t.count-Number(t.phase==="return"):0),0);
      if(state.mars.ore+(booked+count)*r.ore>needed) issue="This order exceeds remaining station needs.";
    }
    if(!issue && slot<0) issue="Both carriers are assigned.";
    if(!issue && (c.exoticOre<cost.ore || c.waterIce<cost.ice || c.propellant<cost.prop)) issue="Collect more lunar supplies.";
  }
  return {issue,cost,slot};
}

export function expedition(p:Program, action:ExpeditionAction):string {
  if(typeof action==="object" && "field" in action)return fieldOrder(p,action);
  if(typeof action==="object" && "star" in action)return starOrder(p,action);
  if(typeof action==="object" && "outer" in action)return order(p,action.outer);
  if(typeof action==="object" && "mars" in action)return marsMission(p,action);
  const state=p.frontier ?? frontier();
  const m=state.mars;
  if(action==="station"){
    const stationCost=stations[m.station];
    if(!m.surveyed || !stationCost || m.ore<stationCost.ore || m.ice<stationCost.ice) return "Station requirements not met.";
    m.ore-=stationCost.ore; m.ice-=stationCost.ice; m.station++;
  } else if(action==="collect"){
    const amount=Math.floor(m.data);
    if(!m.station || !amount) return "No research ready.";
    p.research+=amount; m.data-=amount;
  } else {
    const {issue,cost,slot}=quote(p,action);
    if(issue) return issue;
    if(action.route==="tanker") p.propellant-=cost.prop;
    else {
      p.lunar.exoticOre-=cost.ore; p.lunar.waterIce-=cost.ice; p.lunar.propellant-=cost.prop;
    }
    state.fleet[slot]={route:action.route,count:action.count,phase:action.route==="tanker"?"outbound":"ascent",
      remaining:action.route==="tanker"?routes.tanker.seconds:ascent};
  }
  p.frontier=state;
  return "";
}

function resolve(f:Frontier){
  f.fleet.forEach((t,i)=>{
    if(!t || t.remaining>0 || t.phase==="docked") return;
    if(t.phase==="ascent") t.phase="docked";
    else if(t.phase==="return"){
      if(--t.count===0) f.fleet[i]=null;
      else {
        t.phase=t.route==="tanker"?"outbound":"ascent";
        t.remaining=t.route==="tanker"?routes.tanker.seconds:ascent;
      }
    } else {
      if(t.route==="tanker") f.depot+=120;
      if(t.route==="survey") f.mars.surveyed=true;
      if(t.route==="freight") {
        f.mars.ore+=routes.freight.ore; f.mars.ice+=routes.freight.ice;
        f.deliveries++;
      }
      t.phase="return"; t.remaining=turnaround;
    }
  });
  for(const t of f.fleet) {
    if(!t || t.phase!=="docked" || f.depot<routes[t.route].fuel) continue;
    f.depot-=routes[t.route].fuel;
    t.phase="outbound"; t.remaining=routes[t.route].seconds;
  }
}

// Step to the next shared event, never past a tanker arrival or a docking.
export function advanceFrontier(f:Frontier|undefined, seconds:number){
  if(!f || !Number.isFinite(seconds) || seconds<=0) return;
  advanceStars(f.stars,seconds);
  advanceSurface(f.mars.pathfinder,seconds);
  const mature=advanceClimate(f.mars.pathfinder?.climate,seconds);
  if(f.mars.station) f.mars.data=Math.min(dataCap,f.mars.data+(seconds*baseRate(f)+24*mature)/3600);
  const arrival=f.outer?.trip;
  if(arrival?.job==="fuel" && arrival.left<=seconds){
    const first=arrival.left;
    advanceFleet(f,first,false);
    advanceOuter(f,seconds);
    resolve(f);
    advanceFleet(f,seconds-first,true);
  }else{
    advanceOuter(f,seconds);
    advanceFleet(f,seconds,true);
  }
}
function advanceFleet(f:Frontier,seconds:number,finish:boolean){
  if(!f.fleet.some(Boolean)) return;
  while(seconds>0){
    let dt=seconds;
    for(const t of f.fleet) if(t && t.phase!=="docked") dt=Math.min(dt,t.remaining);
    for(const t of f.fleet) if(t && t.phase!=="docked") t.remaining-=dt;
    seconds-=dt;
    if(seconds || finish)resolve(f);
  }
}

export function validFrontier(f:Frontier):boolean {
  if(!f || !Array.isArray(f.fleet) || f.fleet.length!==ships.length || !f.mars) return false;
  const m=f.mars;
  if(m.pathfinder!==undefined && (!m.station || !validPathfinder(m.pathfinder)))return false;
  const natural=(n:number)=>Number.isSafeInteger(n) && n>=0;
  if(!natural(f.depot)||f.depot>depotCap||!natural(f.deliveries)||!natural(m.ore)||!natural(m.ice)||
    typeof m.surveyed!=="boolean"||!natural(m.station)||m.station>stations.length||!Number.isFinite(m.data)||m.data<0||m.data>dataCap||
    (m.station&&!m.surveyed)||(!m.station&&m.data!==0)) return false;
  if(f.outer!==undefined&&!validOuter(f))return false;
  if(f.stars!==undefined && (!f.outer?.crew || !validNetwork(f.stars)))return false;
  const tanker=f.fleet[0];
  if(tanker && (!natural(tanker.count) || f.depot+120*(tanker.count-Number(tanker.phase==="return"))>depotCap)) return false;
  if(f.depot+reserved(f)>depotCap)return false;
  return f.fleet.every((t,i)=>t===null || (t && typeof t.route==="string" && Object.hasOwn(routes,t.route) &&
    (i===0)===(t.route==="tanker") && natural(t.count) && t.count>=1 && t.count<=3 &&
    (t.route!=="survey" || t.count===1) && (t.route!=="freight" || m.surveyed) &&
    ["ascent","docked","outbound","return"].includes(t.phase) &&
    (i!==0 || t.phase==="return" || t.phase==="outbound") &&
    Number.isFinite(t.remaining) && t.remaining>=0 && t.remaining<=routes[t.route].seconds &&
    (t.phase!=="docked" || t.remaining===0)));
}
