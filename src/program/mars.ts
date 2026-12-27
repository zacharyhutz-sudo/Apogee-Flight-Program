import {plot,validPlan,release,validPulse,pulse,validLander,landingIssue,type Pulse,type Lander,type WindowPlan} from "./piloting.ts";
import { commission, validClimate, type Climate, type ClimateOrder } from "./climate.ts";
import type { Program } from "./program.ts";
import { lunarLaunchIssue } from "./lunar.ts";

export type Stage = "cruise"|"entry"|"descent"|"lost"|"surface";
export interface Pathfinder {
  climate?:Climate;
  course?:WindowPlan;
  controls?:Lander;
  stage:Stage;
  fast:boolean;
  remaining:number;
  speed:number;
  heat:number;
  angle:number;
  impact:number;
  ore:number;
  water:number;
  time:number;
  array:boolean;
  drill:boolean;
  habitat:boolean;
  crew:boolean;
}
export const modules = {
  array:{name:"Solar field",ore:20,water:0},
  drill:{name:"Ice drill",ore:30,water:0},
  habitat:{name:"Sealed habitat",ore:40,water:20},
  crew:{name:"Four settlers",ore:0,water:30},
} as const;
export type Module = keyof typeof modules;
export type MarsAction = ClimateOrder | ({mars:"pilot"} & WindowPlan) | ({mars:"pulse"} & Pulse) | {mars:"reset"} | {mars:"depart";fast:boolean}|{mars:"coast"|"retry"|Module}|{mars:"enter"|"burn";value:number};

// The mission clock compresses an alignment cycle to two minutes.
export function transfer(t:number,fast:boolean){
  const wait=fast?0:(120-t%120)%120;
  return {wait,seconds:wait+(fast?30:60)};
}
export function launchIssue(p:Program,fast:boolean) {
  if(!p.frontier?.mars.station)return "Build the survey station on Mars.";
  if(p.frontier.mars.pathfinder)return "Pathfinder already launched.";
  return lunarLaunchIssue(p.lunar) || (p.frontier.depot<(fast?160:120)?"Send an Earth tanker to the depot.":"");
}

// Fixed flight-path angle through an exponential atmosphere. Integrate drag
// in altitude slices. The aeroshell separates at 8 km for chute descent.
export function entry(fast:boolean,angle:number){
  let v=fast?5850:5500, heat=0;
  const slope=Math.sin(angle*Math.PI/180);
  for(let h=80000;h>1000;h-=25){
    const density=.020*Math.exp(-h/10800);
    const beta=h>8000?120:9;
    const drag=density*v*v/(2*beta);
    heat=Math.max(heat,Math.sqrt(density)*Math.pow(v/1000,3)*27);
    v=Math.sqrt(Math.max(1,v*v+50*(3.71-drag/(h>8000?slope:1))));
  }
  return {speed:v,heat};
}

// Vertical descent from chute release at 1 km. Full thrust until
// the guidance computer can hold a 2 m/s terminal descent.
export function braking(speed:number,height:number){
  const ignition=Math.sqrt(speed*speed+2*3.71*(1000-height));
  const distance=(ignition*ignition-4)/(2*(15-3.71));
  const fuel=15*(ignition-2)/(15-3.71);
  const hover=Math.max(0,height-distance);
  const used=fuel+3.71*hover/2;
  const impact=height<distance?Math.sqrt(ignition*ignition-2*(15-3.71)*height):
    Math.sqrt(4+2*3.71*Math.max(0,hover-(260-fuel)*2/3.71));
  return {impact,used,distance};
}
export function grid(d:Pathfinder){
  const storm=d.time%600>=480;
  const power=2+(d.array?(storm?3:8):0);
  const demand=(d.drill?3:0)+(d.habitat?4:0);
  return {storm,power,demand,change:Math.ceil((storm?600:480)-d.time%600)};
}
export function advanceSurface(d:Pathfinder|undefined,seconds:number){
  if(d?.stage==="cruise")d.remaining=Math.max(0,d.remaining-seconds);
  if(d?.stage!=="surface")return;
  if(d.crew){
    // One full clear interval always fills the tank. For long absences
    // only the final storm and current cycle can affect the ending balance.
    const end=d.time+seconds;
    if(seconds>=1200){
      d.time=end-end%600;
      d.water=108;
    }
    while(d.time<end){
      const phase=d.time%600;
      const dt=Math.min(end-d.time,(phase<480?480:600)-phase);
      d.water=Math.max(0,Math.min(120,d.water+dt*(phase < 480 ? 0.4 : -0.1)));
      if(d.time+dt===d.time)break;
      d.time+=dt;
    }
    d.ore=Math.min(120,d.ore+seconds/3);
    return;
  }
  // Cumulative storm duration keeps offline production independent of frame rate.
  const dusty=(t:number)=>120*Math.floor(t/600)+Math.max(0,t%600-480);
  const storm=dusty(d.time+seconds)-dusty(d.time);
  d.time+=seconds;
  d.ore=Math.min(120,d.ore+seconds/3);
  const running=d.drill?seconds-(d.habitat?storm:0):0;
  d.water=Math.min(120,Math.max(0,d.water+running/2));
}
export function moduleIssue(d:Pathfinder,k:Module){
  if(d.stage!=="surface"||d[k])return "Unavailable.";
  if(k==="drill"&&!d.array)return "Build the solar field first.";
  if(k==="habitat"&&!d.drill)return "Install the ice drill first.";
  if(k==="crew"&&!d.habitat)return "Seal the habitat first.";
  if(k==="crew"&&d.water<42)return "Store 42 water to leave a 12-unit storm reserve.";
  if(d.ore<modules[k].ore||d.water<modules[k].water)return "Waiting for local supplies.";
  return "";
}
export function marsMission(p:Program,a:MarsAction):string{
  const m=p.frontier?.mars;
  if(!m?.station)return "Build the survey station first.";
  const d=m.pathfinder;
  if(a.mars==="depart"||a.mars==="pilot"){
    const course=a.mars==="pilot"?{boost:a.boost,lead:a.lead}:undefined;
    if(course&&!validPlan(course))return "Align the transfer with Mars first.";
    const route=course?plot(p.simTimeSec,course):null;
    const fast=a.mars==="depart"?a.fast:route!.fast;
    const issue=launchIssue(p,route?false:fast);
    if(issue)return issue;
    const fuel=route?route.fuel:fast?160:120;
    if(p.frontier!.depot<fuel)return "Send an Earth tanker to the depot.";
    p.frontier!.depot-=fuel;
    m.pathfinder={stage:"cruise",remaining:route?route.wait+route.duration:transfer(p.simTimeSec,fast).seconds,...(course?{course}:{}),fast,speed:0,heat:0,angle:0,impact:0,ore:0,water:0,time:0,array:false,drill:false,habitat:false,crew:false};
    return "";
  }
  if(!d)return "Launch Pathfinder first.";
  if(a.mars==="terraform")return commission(d,a);
  if((a.mars==="coast"&&d.stage==="cruise"&&d.remaining===0)||(a.mars==="retry"&&d.stage==="lost")){
    delete d.controls;
    Object.assign(d,{stage:"entry",angle:0,heat:0,speed:0,impact:0});
  }else if(a.mars==="enter"&&d.stage==="entry"&&Number.isInteger(a.value)&&a.value>=8&&a.value<=20){
    Object.assign(d,entry(d.fast,a.value),{angle:a.value});
    d.stage=d.angle<10||d.heat>100?"lost":"descent";
  }else if(a.mars==="reset"&&d.stage==="descent"&&d.controls){
    delete d.controls;
  }else if(a.mars==="pulse"&&d.stage==="descent"&&validPulse(a)){
    const l=pulse(d.controls??release(d.speed),a);
    if(!validLander(l))return "Outside flight limits. Reset descent.";
    d.controls=l;
    if(l.h===0){
      d.impact=Math.max(0,l.down);
      d.stage=landingIssue(l)?"lost":"surface";
      if(d.stage==="surface")d.ore=50;
    }
  }else if(a.mars==="burn"&&d.stage==="descent"&&!d.controls&&Number.isInteger(a.value)&&a.value>=150&&a.value<=450){
    d.impact=braking(d.speed,a.value).impact;
    d.stage=d.impact<=5?"surface":"lost";
    if(d.stage==="surface")d.ore=50;
  }else if(Object.hasOwn(modules,a.mars)){
    const k=a.mars as Module;
    const issue=moduleIssue(d,k);
    if(issue)return issue;
    if(k==="crew"){
      if(p.frontier!.depot<80)return "Send a tanker for the crew transfer.";
      p.frontier!.depot-=80;
    }
    d.ore-=modules[k].ore;d.water-=modules[k].water;d[k]=true;
  }else return "Command unavailable.";
  return "";
}

export function validPathfinder(d:Pathfinder){
  if(!d)return false;
  if(d.course!==undefined&&(!validPlan(d.course)||plot(0,d.course).fast!==d.fast))return false;
  if(d.controls!==undefined){
    const l=d.controls;
    if(!validLander(l))return false;
    if(l.h>0 ? d.stage!=="descent" : d.stage!==(landingIssue(l)?"lost":"surface")||l.down!==d.impact)return false;
  }
  return (d.climate===undefined || (d.crew && validClimate(d.climate))) && ["cruise","entry","descent","lost","surface"].includes(d.stage) &&
    [d.fast,d.array,d.drill,d.habitat,d.crew].every(b=>typeof b==="boolean") &&
    [d.remaining,d.speed,d.heat,d.angle,d.impact,d.ore,d.water,d.time].every(n=>Number.isFinite(n)&&n>=0) &&
    d.remaining<=180&&d.speed<1000&&d.heat<500&&d.angle<=20&&d.impact<1000&&d.ore<=120&&d.water<=120&&
    (!d.array||d.stage==="surface")&&(!d.drill||d.array)&&(!d.habitat||d.drill)&&(!d.crew||d.habitat);
}
