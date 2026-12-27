// Build a completed program from real surveys and ecology cycles. No medal flags.
import {fresh, validate} from "../src/persistence/save.ts";
import {unlockLunarColony} from "../src/program/lunar.ts";
import {frontier} from "../src/program/expeditions.ts";
import {startTraverse, terrain, routes, home} from "../src/program/traverse.ts";
import {advanceStars, planet} from "../src/program/stars.ts";
import {potential, plan, install, ecoIssue, evolve} from "../src/program/ecology.ts";
import {CONTRACT_JOBS} from "../src/program/program.ts";

export function lateProgram() {
  const s=fresh(), p=s.program;
  s.tutorial.status="complete";
  for(const job of CONTRACT_JOBS) p.completed[job]=1;
  Object.assign(p.milestones,{firstSounding:true,firstKarman:true,firstOrbit:true});
  unlockLunarColony(p.lunar);
  p.lunar.buildings=["hub","solar","refuel","isru","habitat"].map(kind=>({kind,level:1}));
  p.fleet={time:1,built:["core","solar","hab","yard","lab"],next:1,ships:[],sats:[],rescued:true,supplies:0};
  const f=p.frontier=frontier();
  Object.assign(f.mars,{surveyed:true,station:1,pathfinder:{stage:"surface",remaining:0,fast:false,
    speed:62,heat:80,angle:12,impact:2,ore:120,water:120,time:0,array:true,drill:true,habitat:true,crew:true,
    climate:{completed:5,remaining:0,rapid:false}}});
  f.outer={metal:180,ice:180,landed:true,forge:true,well:true,dome:true,crew:true,data:0,trip:null};
  p.traverses={};
  for (const world of ["moon","mars"]) {
    const r=p.traverses[world]=startTraverse(43);
    r.maps=[0,1,2].map(i=>{
      const tiles=terrain(r.seed,world,i),cost=routes(tiles,home).cost;
      const [solar,rack,lab]=tiles.filter(t=>!t.deposit && t.id!==home && isFinite(cost[t.id])).map(t=>t.id);
      return {posts:{solar,rack,lab},banked:tiles.filter(t=>t.deposit).map(t=>t.id)};
    });
  }
  const n=f.stars={seed:43,sites:Array(30).fill(null),atlas:{charted:[1,2,6],pins:[],probes:[]}};
  for (const id of [0,5,15,16,17]) {
    const kind=planet(n.seed,id).kind;
    if (kind==="Basalt") continue;
    const base={metal:180,ice:180,level:2,work:0,data:0,yard:id===0};
    n.sites[id]={base};
    const readings=potential(n.seed,id,kind);
    for (const key of plan(readings).order) {
      for(let j=0;j<12&&ecoIssue(base,readings,key)&&base.ecosystem;j++)evolve(base.ecosystem,readings,"balanced");
      base.metal=base.ice=180;
      install(base,readings,key);
    }
  }
  advanceStars(n,4800);
  return validate(s);
}
