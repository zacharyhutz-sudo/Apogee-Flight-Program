import type { Program } from "./program.ts";
import type { Frontier } from "./expeditions.ts";
import { projects } from "./climate.ts";

export const jobs = {
  metal:{name:"Mine Psyche",seconds:60,metal:50,ice:10},
  ice:{name:"Mine Ceres",seconds:90,metal:10,ice:50},
  transfer:{name:"Fly to Callisto",seconds:180,metal:0,ice:0},
  crew:{name:"Bring six settlers",seconds:120,metal:0,ice:0},
  samples:{name:"Send samples",seconds:120,metal:0,ice:0},
  fuel:{name:"Supply lunar depot",seconds:180,metal:0,ice:0}
} as const;
export const facilities = {
  forge:{name:"Foundry",metal:40,ice:10,benefit:"Boost metal from 6 to 18/min."},
  well:{name:"Ice works",metal:20,ice:30,benefit:"Boost ice from 6 to 18/min."},
  dome:{name:"Garden habitat",metal:60,ice:50,benefit:"Recycle air and grow food for six settlers."}
} as const;
export type Job=keyof typeof jobs;
export type Facility=keyof typeof facilities;
export type Order=Job|Facility|"ship"|"collect";
export interface Outer {
  metal:number;ice:number;landed:boolean;forge:boolean;well:boolean;dome:boolean;crew:boolean;
  data:number;trip:null|{job:Job;left:number};
}
export const capacity=180;
export const blankOuter=():Outer=>({metal:0,ice:0,landed:false,forge:false,well:false,dome:false,crew:false,data:0,trip:null});
export function unlocked(f:Frontier){
  return f.mars.pathfinder?.climate?.completed===projects.length;
}
export function reserved(f:Frontier){
  const t=f.fleet[0];
  return (t?120*(t.count-Number(t.phase==="return")):0)+(f.outer?.trip?.job==="fuel"?60:0);
}
export function issue(f:Frontier,k:Order){
  if(!unlocked(f))return "Establish the Utopia forest first.";
  const d=f.mars.pathfinder!,o=f.outer;
  if(k==="ship")return o?"Argo already built.":d.ore<80||d.water<42?"Gather 80 ore and 42 water on Mars.":"";
  if(!o)return "Build Argo first.";
  if(k==="collect")return o.data?"":"No samples ready.";
  if(k==="forge"||k==="well"||k==="dome"){
    if(!o.landed||o[k])return "Facility unavailable.";
    if(k==="dome"&&(!o.forge||!o.well))return "Build both industries first.";
    return o.metal<facilities[k].metal||o.ice<facilities[k].ice?"Waiting for local production.":"";
  }
  if(o.trip)return "Argo is in flight.";
  if(k==="metal"||k==="ice"){
    if(o.landed)return "Argo is based on Callisto.";
    if(d.water<32)return "Wait for 32 water on Mars.";
    if(o.metal+jobs[k].metal>capacity || o.ice+jobs[k].ice>capacity)return "Cargo hold full.";
    return "";
  }
  if(k==="transfer")return o.landed||o.metal<60||o.ice<60?"Load at least 60 metal and 60 ice.":"";
  if(k==="crew")return !o.dome||o.crew?"Prepare the habitat first.":o.ice<40?"Store 40 ice for transport.":"";
  if(!o.crew)return "Settle Callisto first.";
  if(k==="samples")return o.data>=72?"Collect research first.":o.metal<60||o.ice<20?"Waiting for 60 metal and 20 ice.":"";
  if(k==="fuel")return f.depot+reserved(f)>300?"Free 60 depot space including incoming fuel.":o.ice<80?"Waiting for 80 ice.":"";
  return "Unknown order.";
}

export function order(p:Program,k:Order){
  const f=p.frontier;
  if(!f)return "Establish the Utopia forest first.";
  const error=issue(f,k);
  if(error)return error;
  const d=f.mars.pathfinder!;
  if(k==="ship"){
    d.ore-=80;d.water-=30;
    f.outer=blankOuter();
    return "";
  }
  const o=f.outer!;
  if(k==="collect"){p.research+=o.data;o.data=0;}
  else if(k==="forge"||k==="well"||k==="dome"){
    o.metal-=facilities[k].metal;o.ice-=facilities[k].ice;o[k]=true;
  }else{
    if(k==="metal"||k==="ice")d.water-=20;
    if(k==="crew")o.ice-=40;
    if(k==="fuel")o.ice-=80;
    if(k==="samples"){o.metal-=60;o.ice-=20;}
    o.trip={job:k,left:jobs[k].seconds};
  }
  return "";
}

export function advanceOuter(f:Frontier,seconds:number){
  const o=f.outer;
  if(!o)return;
  const t=o.trip;
  let production=o.landed?seconds:0;
  if(t){
    t.left-=seconds;
    if(t.left<=0){
      const j=jobs[t.job];
      o.metal+=j.metal;o.ice+=j.ice;
      if(t.job==="transfer"){o.landed=true;production=-t.left;o.metal-=40;o.ice-=40;}
      if(t.job==="crew")o.crew=true;
      if(t.job==="samples")o.data+=24;
      if(t.job==="fuel")f.depot+=60;
      o.trip=null;
    }
  }
  o.metal=Math.min(capacity,o.metal+production*(o.forge?0.3:0.1));
  o.ice=Math.min(capacity,o.ice+production*(o.well?0.3:0.1));
}

export function validOuter(f:Frontier){
  const o=f.outer;
  if(!o||!unlocked(f)||![o.ice,o.metal].every(n=>Number.isFinite(n)&&n>=0&&n<=capacity)||
    ![o.landed,o.forge,o.well,o.dome,o.crew].every(b=>typeof b==="boolean")||
    ![0,24,48,72].includes(o.data)||(!o.crew&&o.data)||(!o.landed&&(o.forge||o.well))||
    (o.dome&&(!o.well||!o.forge))||(o.crew&&!o.dome))return false;
  const t=o.trip;
  if(t===null)return true;
  if(!t||typeof t.job!=="string"||!Object.hasOwn(jobs,t.job)||!Number.isFinite(t.left)||t.left<=0||t.left>jobs[t.job].seconds)return false;
  if(t.job==="transfer")return !o.landed&&o.metal>=60&&o.ice>=60;
  if(t.job==="metal"||t.job==="ice")return !o.landed&&o.metal+jobs[t.job].metal<=capacity&&o.ice+jobs[t.job].ice<=capacity;
  if(t.job==="crew")return o.dome&&!o.crew;
  return o.crew&&(t.job!=="samples"||o.data<72);
}
