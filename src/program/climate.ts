import type { Pathfinder } from "./mars.ts";

export const projects = [
  {name:"Atmosphere processors",goal:"Raise pressure to 60 kPa and trap heat.",ore:50,water:10,seconds:180},
  {name:"Orbital mirrors",goal:"Warm the basin above freezing to thaw buried ice.",ore:60,water:10,seconds:240},
  {name:"Watershed",goal:"Route meltwater into lakes across the plain.",ore:40,water:50,seconds:240},
  {name:"Living soil",goal:"Restore fertile ground along the shoreline.",ore:50,water:40,seconds:300},
  {name:"Pioneer forest",goal:"Establish a woodland and expand the research program.",ore:60,water:60,seconds:360},
] as const;

export type Climate = { completed:number; remaining:number; rapid:boolean };
export type ClimateOrder = {mars:"terraform"; index:number; rapid:boolean};

export function validClimate(c:Climate){
  return !!c && Number.isInteger(c.completed) && c.completed>=0 && c.completed<=projects.length &&
    typeof c.rapid==="boolean" && Number.isFinite(c.remaining) && c.remaining>=0 &&
    c.remaining<=(projects[c.completed]?.seconds??0)/(c.rapid?2:1);
}

export function conditions(c?:Climate){
  const index=c?.completed??0;
  const duration=(projects[index]?.seconds??0)/(c?.rapid?2:1);
  const progress=c?.remaining?1-c.remaining/duration:0;
  const fraction=(i:number)=>Math.max(0,Math.min(1,index+progress-i));
  const pressure=0.6+59.4*fraction(0);
  const temperature=-60+35*fraction(0)+33*fraction(1)+4*fraction(4);
  const lake=temperature>0 && pressure>=59?fraction(2):0;
  const soil=lake*fraction(3);
  const forest=soil*fraction(4);
  return {index,progress,pressure,temperature,lake,soil,forest,air:fraction(0)};
}

export function plan(d:Pathfinder,index:number,rapid:boolean){
  const project=projects[index];
  const ore=(project?.ore??0)+(rapid?30:0);
  const water=(project?.water??0)+(rapid?20:0);
  const seconds=(project?.seconds??0)/(rapid?2:1);
  let issue="";
  if(!d.crew || d.stage!=="surface")issue="Settle Utopia first.";
  else if(!project || index!==(d.climate?.completed??0) || d.climate?.remaining)issue="Project unavailable.";
  else if(d.ore<ore || d.water<water+12)issue="Need "+Math.max(0,ore-Math.floor(d.ore))+" more ore and "+Math.max(0,water+12-Math.floor(d.water))+" more water.";
  return {ore,water,seconds,issue};
}

export function commission(d:Pathfinder,a:ClimateOrder){
  const {ore,water,seconds,issue}=plan(d,a.index,a.rapid);
  if(issue)return issue;
  d.ore-=ore;
  d.water-=water;
  d.climate={completed:a.index,remaining:seconds,rapid:a.rapid};
  return "";
}

// Return only the portion of this interval spent with a mature forest.
export function advanceClimate(c:Climate|undefined,seconds:number){
  if(!c)return 0;
  const elapsed=Math.min(seconds,c.remaining);
  if(c.remaining){
    c.remaining-=elapsed;
    if(!c.remaining)c.completed++;
  }
  return c.completed===projects.length?seconds-elapsed:0;
}
