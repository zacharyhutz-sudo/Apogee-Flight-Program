import {test} from "node:test";
import assert from "node:assert/strict";
import {fresh, validate} from "../src/persistence/save.ts";
import {applyOfflineProgress,tickEconomy} from "../src/program/program.ts";
import {unlockLunarColony} from "../src/program/lunar.ts";
import {advanceFrontier, expedition, frontier, quote, validFrontier} from "../src/program/expeditions.ts";

function ready(){
  const s=fresh(), p=s.program;
  unlockLunarColony(p.lunar);
  p.lunar.buildings=[{kind:"hub",level:2},{kind:"solar",level:2},{kind:"refuel",level:1},{kind:"isru",level:1}];
  Object.assign(p.lunar,{exoticOre:1000,waterIce:900,propellant:500});
  return s;
}
test("legacy saves remain valid and failed launches never debit resources",()=>{
  const s=fresh();
  assert.equal(validate(s).program.frontier,undefined);
  const before=structuredClone(s);
  assert.match(expedition(s.program,{route:"tanker",count:1}),/Moon/);
  assert.deepEqual(s,before);
  const p=ready().program;
  assert.ok(expedition(p,{route:"freight",count:1}));
  assert.ok(expedition(p,{route:"tanker",count:5}));
  assert.equal(p.frontier,undefined);
  assert.equal(p.lunar.propellant,500);
});
test("carriers wait without consuming fuel twice and a tanker rescues them across reload",()=>{
  const s=ready(),p=s.program;
  const flight=structuredClone(s.flight);
  assert.equal(expedition(p,{route:"survey",count:1}),"");
  assert.ok(expedition(p,{route:"survey",count:1}));
  tickEconomy(p,30);
  assert.equal(p.frontier.fleet[1].phase,"docked");
  assert.equal(p.frontier.depot,0);
  assert.equal(p.lunar.propellant,480);
  assert.equal(expedition(p,{route:"tanker",count:2}),"");
  assert.equal(p.propellant,240);
  const restored=validate(s).program;
  advanceFrontier(restored.frontier,60);
  assert.equal(restored.frontier.depot,80);
  assert.equal(restored.frontier.fleet[1].phase,"outbound");
  advanceFrontier(restored.frontier,120);
  assert.equal(restored.frontier.mars.surveyed,true);
  assert.equal(restored.frontier.depot,200);
  assert.deepEqual(s.flight,flight);
});
test("simultaneous shipments, multi-leg offline progression and station yields are deterministic",()=>{
  const p=ready().program;
  p.lastRealTimestampMs=1000;
  p.frontier=frontier();
  p.frontier.mars.surveyed=true;
  assert.equal(expedition(p,{route:"tanker",count:2}),"");
  assert.equal(expedition(p,{route:"freight",count:2}),"");
  assert.equal(expedition(p,{route:"freight",count:1}),"");
  assert.ok(quote(p,{route:"freight",count:1}).issue);
  const expected=structuredClone(p.frontier);
  for(let i=0;i<800;i++) advanceFrontier(expected,1);
  const {state}=applyOfflineProgress(p,801000);
  assert.deepEqual(state.frontier,expected);
  assert.equal(p.frontier.deliveries,0);
  assert.equal(state.frontier.deliveries,3);
  assert.equal(state.frontier.depot,0);
  assert.equal(state.frontier.mars.ore,180);
  assert.equal(state.frontier.mars.ice,90);
  assert.deepEqual(applyOfflineProgress(state,801000).state.frontier,expected);
  assert.equal(expedition(state,"station"),"");
  assert.ok(expedition(state,"station"));
  advanceFrontier(state.frontier,3600);
  assert.equal(expedition(state,"collect"),"");
  assert.equal(state.research,12);
  assert.ok(expedition(state,"collect"));
  assert.equal(state.research,12);
});
test("malformed timers, impossible routes and depot overbooking are blocked",()=>{
  const s=ready(),p=s.program;
  p.frontier=frontier();
  p.frontier.depot=320;
  assert.ok(expedition(p,{route:"tanker",count:1}));
  p.frontier.fleet[1]={route:"tanker",count:1,phase:"outbound",remaining:10};
  assert.equal(validFrontier(p.frontier),false);
  p.frontier.fleet[1]={route:"survey",count:1,phase:"ascent",remaining:-1};
  assert.throws(()=>validate(s));
});

function marsReady(){
  const s=ready(),f=s.program.frontier=frontier();
  Object.assign(f.mars,{surveyed:true,station:1});
  f.depot=240;
  return s;
}
test("Pathfinder transfer, skip, heat, hard landing and retries preserve depot and pilot",()=>{
  const s=marsReady(),p=s.program,f=p.frontier,flight=structuredClone(s.flight);
  const cmd=(mars,value)=>expedition(p,{mars,fast:true,value});
  assert.equal(cmd("depart"),"");
  assert.ok(cmd("depart"));assert.ok(cmd("coast"));
  advanceFrontier(f,30);
  assert.equal(cmd("coast"),"");
  for(const angle of [8,20,13]){
    assert.equal(cmd("enter",angle),"");
    if(angle===13)assert.equal(cmd("burn",300),"");
    assert.equal(f.mars.pathfinder.stage,"lost");
    assert.equal(cmd("retry"),"");
  }
  assert.ok(cmd("enter",NaN));
  assert.equal(cmd("enter",12),"");
  assert.equal(cmd("burn",400),"");
  assert.equal(validate(s).program.frontier.mars.pathfinder.stage,"surface");
  assert.equal(f.depot,80);
  assert.deepEqual(s.flight,flight);
  f.mars.pathfinder.water=-1;
  assert.throws(()=>validate(s));
});
test("Mars colony keeps a storm reserve and produces the same water offline",()=>{
  const s=marsReady(),p=s.program,f=p.frontier;
  const cmd=(mars,value)=>expedition(p,{mars,fast:false,value});
  assert.equal(cmd("depart"),"");
  advanceFrontier(f,180);
  for(const [action,value] of [["coast"],["enter",13],["burn",400],["array"],["drill"]])assert.equal(cmd(action,value),"");
  assert.ok(cmd("habitat"));
  advanceFrontier(f,121);
  assert.equal(cmd("habitat"),"");
  assert.ok(cmd("crew"));
  advanceFrontier(f,9);
  assert.equal(cmd("crew"),"");
  assert.ok(cmd("crew"));
  assert.equal(f.depot,40);
  const online=structuredClone(f);
  for(let i=0;i<2260;i++)advanceFrontier(online,1);
  advanceFrontier(f,2260);
  assert.ok(Math.abs(f.mars.pathfinder.water-online.mars.pathfinder.water)<1e-7);
  assert.equal(f.mars.pathfinder.water,109);
  assert.equal(validate(s).program.frontier.mars.pathfinder.crew,true);
});

test("terraforming protects water and credits only time after forest maturity",()=>{
  const s=marsReady(),p=s.program,f=p.frontier;
  const order=index=>expedition(p,{mars:"terraform",index,rapid:true});
  assert.ok(order(0));
  const d=f.mars.pathfinder={stage:"surface",remaining:0,fast:false,speed:62,heat:80,angle:12,impact:2,
    ore:120,water:41,time:0,array:true,drill:true,habitat:true,crew:true};
  assert.ok(order(0));
  assert.equal(d.ore,120);
  d.water=42;
  for(let i=0;i<5;i++){
    assert.ok(order(i+1));
    assert.equal(order(i),"");
    assert.ok(order(i));
    if(!i)assert.equal(d.water,12);
    assert.equal(validate(s).program.frontier.mars.pathfinder.climate.completed,i);
    if(i<4)advanceFrontier(f,600);
  }
  f.mars.data=0;
  const live=structuredClone(f);
  for(let i=0;i<360;i++)advanceFrontier(live,1);
  p.lastRealTimestampMs=1000;
  const offline=applyOfflineProgress(p,361000).state.frontier;
  assert.equal(offline.mars.data,4.8);
  assert.ok(Math.abs(live.mars.data-offline.mars.data)<1e-8);
  assert.equal(offline.mars.pathfinder.climate.completed,5);
  d.climate.remaining=-1;
  assert.throws(()=>validate(s));
});

function restoredMars(){
  const s=marsReady();
  s.program.frontier.mars.pathfinder={stage:"surface",remaining:0,fast:false,speed:62,heat:80,angle:12,impact:2,
    ore:120,water:120,time:0,array:true,drill:true,habitat:true,crew:true,climate:{completed:5,remaining:0,rapid:false}};
  return s;
}
test("Argo preserves the storm reserve and only mines locally after landing",()=>{
  const s=restoredMars(),p=s.program,f=p.frontier,d=f.mars.pathfinder;
  const cmd=outer=>expedition(p,{outer});
  d.climate.completed=4;
  assert.ok(cmd("ship"));assert.equal(f.outer,undefined);
  d.climate.completed=5;d.water=42;
  assert.equal(cmd("ship"),"");assert.equal(d.water,12);
  assert.ok(cmd("ship"));assert.ok(cmd("metal"));assert.ok(cmd("transfer"));
  advanceFrontier(f,60);
  for(const job of ["metal","ice"]){
    assert.equal(cmd(job),"");assert.ok(cmd(job));
    assert.ok(validate(s).program.frontier.outer.trip);
    advanceFrontier(f,100);
  }
  assert.equal(cmd("transfer"),"");
  advanceFrontier(f,240);
  assert.equal(f.outer.metal,26);assert.equal(f.outer.ice,26);
  assert.ok(cmd("metal"));assert.ok(cmd("dome"));
  advanceFrontier(f,600);
  for(const k of ["well","forge"])assert.equal(cmd(k),"");
  advanceFrontier(f,300);
  assert.equal(cmd("dome"),"");assert.equal(cmd("crew"),"");
  advanceFrontier(f,120);
  assert.equal(cmd("samples"),"");
  advanceFrontier(f,120);
  assert.equal(cmd("collect"),"");assert.ok(cmd("collect"));
  assert.equal(p.research,24);
  assert.ok(validate(s).program.frontier.outer.crew);
  f.outer.trip={job:"transfer",left:30};
  assert.throws(()=>validate(s));
});
test("Callisto exports reserve space and a docked ship waits until actual delivery",()=>{
  const s=restoredMars(),p=s.program,f=p.frontier;
  f.outer={metal:180,ice:180,landed:true,forge:true,well:true,dome:true,crew:true,data:0,trip:null};
  f.depot=200;
  assert.equal(expedition(p,{outer:"fuel"}),"");
  assert.ok(expedition(p,{route:"tanker",count:1}));
  f.depot=20;
  assert.equal(expedition(p,{route:"freight",count:1}),"");
  const online=structuredClone(f);
  for(let i=0;i<200;i++)advanceFrontier(online,1);
  advanceFrontier(f,200);
  assert.equal(f.depot,0);
  assert.equal(f.fleet[1].remaining,160);
  assert.deepEqual(f.fleet,online.fleet);
  assert.ok(validate(s).program.frontier.outer.crew);
});

test("Atlas and Argo can fill the last 180 depot space at the same instant",()=>{
  const s=restoredMars(),p=s.program,f=p.frontier;
  f.outer={metal:180,ice:180,landed:true,forge:true,well:true,dome:true,crew:true,data:0,trip:null};
  f.depot=180;
  assert.equal(expedition(p,{outer:"fuel"}),"");
  advanceFrontier(f,120);
  assert.equal(expedition(p,{route:"tanker",count:1}),"");
  assert.ok(validate(s).program.frontier.outer.trip);
  advanceFrontier(f,60);
  assert.equal(f.depot,360);
  assert.ok(expedition(p,{outer:"fuel"}));
  assert.ok(validate(s).program.frontier.outer.crew);
});

import { planet, validNetwork, travel, yard, buildTime, archive, home, worldCount, colony } from "../src/program/stars.ts";
function callisto(){
  const s=restoredMars();
  s.program.frontier.outer={metal:180,ice:180,landed:true,forge:true,well:true,dome:true,crew:true,data:0,trip:null};
  return s;
}
const yardOrder={star:"yard",id:home};
const launchStar=(id,from=home)=>({star:"launch",from,id,kit:"foundry"});
test("only independent Callisto unlocks a persistent chart and failed orders are atomic",()=>{
  const s=callisto(),p=s.program,f=p.frontier;
  assert.equal(validate(s).program.frontier.stars,undefined);
  f.outer.crew=false;
  assert.ok(expedition(p,yardOrder));
  f.outer.crew=true;
  assert.equal(expedition(p,yardOrder),"");
  assert.equal(f.outer.metal,180-yard.metal);
  const before=structuredClone(p);
  for(const a of [yardOrder,launchStar(0),launchStar(0,3),launchStar(15),launchStar(-1),{...launchStar(0),kit:"invalid"}]){
    assert.ok(expedition(p,a));
    assert.deepEqual(p,before);
  }
  const reloaded=validate(s).program.frontier.stars;
  for(let i=0;i<worldCount;i++)assert.deepEqual(planet(reloaded.seed,i),planet(f.stars.seed,i));
});
test("generated planets vary by save, siblings differ, and every chart includes all five environments",()=>{
  for(let seed=0;seed<250;seed++){
    const types=Array.from({length:15},(_,i)=>planet(seed,i).kind);
    assert.equal(new Set(types).size,5);
    for(let i=0;i<15;i+=3)assert.equal(new Set(types.slice(i,i+3)).size,3);
  }
  assert.notDeepEqual(planet(17,1),planet(99,1));
});
test("interstellar arrival, local project and research match active time across saves",()=>{
  const s=callisto(),p=s.program,f=p.frontier;
  expedition(p,yardOrder);
  advanceFrontier(f,300);
  assert.equal(expedition(p,launchStar(0)),"");
  const online=structuredClone(f);
  const elapsed=buildTime+travel(home,0)+120;
  for(let t=0;t<elapsed;t++)advanceFrontier(online,1);
  p.lastRealTimestampMs=1000;
  const copy=applyOfflineProgress(p,1000+elapsed*1000).state;
  const b=colony(copy.frontier.stars,0);
  assert.equal(b.metal,80+planet(f.stars.seed,0).metal*2);
  assert.equal(b.ice,30+planet(f.stars.seed,0).ice*2);
  for(const k of ["metal","ice","data"])assert.ok(Math.abs(colony(online.stars,0)[k]-b[k])<1e-7);
  assert.ok(f.stars.sites[0].flight);
  advanceFrontier(copy.frontier,1000);
  const work={star:"project",id:0};
  for(const level of [1,2]){
    assert.equal(expedition(copy,work),"");
    assert.ok(expedition(copy,work));
    const live=structuredClone(copy.frontier);
    for(let i=0;i<1200;i++)advanceFrontier(live,1);
    advanceFrontier(copy.frontier,1200);
    assert.equal(b.level,level);
    assert.ok(Math.abs(b.data-colony(live.stars,0).data)<1e-6);
  }
  assert.ok(expedition(copy,work));
  advanceFrontier(copy.frontier,86400);
  assert.equal(b.data,archive);
  assert.equal(expedition(copy,{star:"download"}),"");
  assert.equal(copy.research,archive);
  assert.ok(expedition(copy,{star:"download"}));
});
test("independent shipyards launch concurrently, reject duplicate destinations and validate origins",()=>{
  const s=callisto(),p=s.program,f=p.frontier;
  expedition(p,yardOrder);advanceFrontier(f,600);
  function send(id,from=home){assert.equal(expedition(p,launchStar(id,from)),"")}
  assert.equal(expedition(p,{star:"probe",id:14}),"");
  send(0);
  assert.ok(expedition(p,launchStar(1)));
  advanceFrontier(f,1600);
  assert.equal(expedition(p,{star:"yard",id:0}),"");
  advanceFrontier(f,600);
  send(1,0);
  assert.ok(expedition(p,launchStar(1)));
  send(14);
  assert.ok(validate(s).program.frontier.stars);
  const n=f.stars;
  for(const change of [
    v=>v.sites[1].flight.from=1, v=>v.sites[1].flight.left=Infinity,
    v=>v.sites[0].base.yard=false,v=>v.sites[0].base.level=3,v=>v.sites[0].base.work=-1,
    v=>v.sites[14].flight.kit="bad",v=>v.sites.pop(),v=>v.seed=-1,
    v=>v.sites[1].base={},v=>v.sites[0]=false,
  ]){
    const clone=structuredClone(n);change(clone);
    assert.equal(validNetwork(clone),false);
  }
  advanceFrontier(f,buildTime+travel(0,1));
  assert.ok(colony(n,1));assert.ok(n.sites[14].flight);
  advanceFrontier(f,600);
  assert.ok(colony(n,14));
});
test("all 180 worlds can be surveyed, settled and developed with renewable local resources",()=>{
  const s=callisto(),p=s.program,f=p.frontier;
  expedition(p,yardOrder);
  f.stars.seed=43;
  for(let i=0;i<limit;i++){
    if(i&&i%3===0)assert.equal(expedition(p,{star:"probe",id:i}),"");
    advanceFrontier(f,600);
    assert.equal(expedition(p,launchStar(i)),"");
    advanceFrontier(f,buildTime+travel(home,i,f.stars.seed)+1200);
    for(let j=0;j<2;j++){
      assert.equal(expedition(p,{star:"project",id:i}),"");
      advanceFrontier(f,900);
    }
    assert.equal(expedition(p,{star:"yard",id:i}),"");
  }
  assert.equal(f.stars.atlas.charted.length,60);
  assert.ok(validate(s).program.frontier.stars.sites.every(s=>s.base.level===2&&s.base.yard));
});

import { landscape, advanceStars } from "../src/program/stars.ts";
test("a project's production increase starts at completion and a basalt city stays sealed",()=>{
  const seed=43;
  for(let id=0;id<worldCount;id++){
    const n={seed,sites:Array(worldCount).fill(null)};
    const b={level:0,metal:0,ice:0,work:30,data:0,yard:false};
    n.sites[id]={base:b};
    const before=landscape(seed,id,0),after=landscape(seed,id,1);
    advanceStars(n,90);
    assert.equal(b.metal,before.metal/2+after.metal);
    assert.equal(b.ice,before.ice/2+after.ice);
    assert.ok(after.metal>before.metal&&after.ice>before.ice);
    assert.equal(b.level,1);
    if(before.kind==="Basalt"){
      assert.equal(after.pressure,0);
      assert.equal(after.temperature,before.temperature);
    }else assert.ok(after.pressure>before.pressure);
  }
});

import { founding, season, safe, industry, labs, outlook } from "../src/program/society.ts";
function civilization(){
  const s=callisto(),p=s.program;
  expedition(p,yardOrder);
  const n=p.frontier.stars;
  delete n.atlas; // Phase 17 save with all five local stars already surveyed.
  n.seed=43;
  for(let i=0;i<4;i++)n.sites[i]={base:{metal:120,ice:120,level:0,work:0,data:0,yard:false}};
  return {s,p,n,cmd:(id,action,args={})=>expedition(p,{star:"civic",id,action,...args})};
}
test("legacy settlements keep projects and unlock local food production and housing",()=>{
  const {s,p,n,cmd}=civilization();
  const b=colony(n,0);
  assert.equal(validate(s).program.frontier.stars.sites[0].base.society,undefined);
  assert.equal(cmd(0,"farm"),"");
  assert.equal(b.metal,85);assert.equal(b.ice,95);
  assert.equal(b.society.people,12);
  assert.equal(cmd(0,"farm"),"");
  const before=structuredClone(p);
  for(const bad of [cmd(0,"farm"),cmd(8,"farm"),cmd(0,"focus",{focus:"toString"}),cmd(0,"route",{to:0,cargo:"food"}),cmd(0,"route",{to:5,cargo:"ice"})])assert.ok(bad);
  assert.deepEqual(p,before);
  advanceStars(n,239);
  assert.equal(b.society.people,12);
  advanceStars(n,1);
  assert.equal(b.society.people,16);
  assert.equal(labs(b),1);
  advanceStars(n,3000);
  assert.equal(b.society.people,36);
  assert.ok(validate(s).program.frontier.stars);
});
test("farming and restoration recover from shortage and ecological stress",()=>{
  const {n,cmd}=civilization();
  const b=colony(n,0);
  b.society={...founding(),people:20,food:0,stability:41};
  cmd(0,"focus",{focus:"industry"});
  assert.equal(industry(b),8);
  advanceStars(n,240);
  assert.equal(b.society.shortage,true);
  assert.equal(industry(b),0);
  assert.equal(b.society.people,20);
  cmd(0,"focus",{focus:"ecology"});
  advanceStars(n,240);
  assert.ok(b.society.stability>=40);
  cmd(0,"focus",{focus:"farming"});
  advanceStars(n,480);
  assert.ok(safe(b));assert.ok(b.society.food>=20);
  cmd(0,"focus",{focus:"science"});
  assert.equal(labs(b),14);
});
test("trade protects reserves, shares limited room and never forwards new deliveries",()=>{
  const {n,cmd,s}=civilization();
  const bases=n.sites.slice(0,4).map(site=>site.base);
  for(const b of bases)b.society=founding();
  bases[0].metal=45;bases[1].metal=31;bases[2].metal=170;
  for(const id of [0,1])assert.equal(cmd(id,"route",{to:2,cargo:"metal"}),"");
  assert.ok(cmd(0,"route",{to:3,cargo:"metal"}));
  season(n,Array(4).fill("Prairie"),180);
  assert.deepEqual(bases.map(b=>b.metal),[35,31,180,120]);
  assert.equal(cmd(1,"stop"),"");
  bases[0].metal=100;bases[2].metal=30;
  cmd(2,"route",{to:3,cargo:"metal"});
  season(n,Array(4).fill("Prairie"),180);
  assert.deepEqual(bases.map(b=>b.metal),[80,31,50,120]);
  cmd(0,"stop");cmd(0,"route",{to:1,cargo:"food"});
  bases[0].society.food=22;bases[1].society.food=94;
  season(n,Array(4).fill("Desert"),180);
  assert.equal(bases[0].society.people,16);
  assert.equal(bases[0].society.food,20);
  assert.equal(bases[1].society.food,96);
  assert.equal(bases[0].society.route.last,2);
  assert.ok(validate(s).program.frontier.stars);
});
test("season timing, trade, project progress and specializations survive offline catch-up",()=>{
  const {p,n,cmd,s}=civilization();
  cmd(0,"focus",{focus:"farming"});
  cmd(0,"route",{to:1,cargo:"food"});
  cmd(1,"focus",{focus:"science"});
  cmd(2,"focus",{focus:"industry"});
  cmd(2,"route",{to:0,cargo:"ice"});
  expedition(p,{star:"project",id:0});
  advanceStars(n,57);
  p.lastRealTimestampMs=1000;
  const loaded=validate(s).program;
  const off=applyOfflineProgress(loaded,5401000).state.frontier.stars;
  for(let i=0;i<5400;i++)advanceStars(n,1);
  for(let i=0;i<4;i++){
    const a=colony(n,i),b=colony(off,i);
    assert.deepEqual(a.society,b.society);
    for(const key of ["metal","ice","data"])assert.ok(Math.abs(a[key]-b[key])<1e-7);
  }
  assert.equal(off.elapsed,57);
  assert.ok(colony(off,0).society.route.total>0);
  const bad=structuredClone(off);
  bad.sites[0].base.society.route.to=14;assert.equal(validNetwork(bad),false);
  for(const patch of [{people:999},{food:-1},{growth:5},{farms:3},{stability:102},{focus:"oops"},{route:false}]){
    const copy=structuredClone(off);
    Object.assign(colony(copy,0).society,patch);
    assert.equal(validNetwork(copy),false);
  }
});

test("pausing growth holds population while harvest and research continue",()=>{
  const {n,cmd,s}=civilization();
  const b=colony(n,0);
  cmd(0,"farm");
  assert.equal(cmd(0,"growth"),"");
  advanceStars(n,720);
  assert.equal(b.society.people,12);
  assert.ok(b.society.food>36&&b.data>0);
  assert.equal(validate(s).program.frontier.stars.sites[0].base.society.paused,true);
  cmd(0,"growth");advanceStars(n,240);
  assert.equal(b.society.people,16);
});

import { known, limit, probeTime, sectorPoint } from "../src/program/galaxy.ts";
import { starAt, label, project, distance } from "../src/program/stars.ts";
test("exploration generates a reproducible catalog with unique names and reachable systems",()=>{
  for(const seed of [0,1,939377,0xffffffff]){
    const names=new Set(),types=new Set();
    for(let id=0;id<limit;id++){
      const c=planet(seed,id);
      if(id%3===0)assert.equal(new Set([0,1,2].map(j=>planet(seed,id+j).kind)).size,3);
      assert.ok(!names.has(label(id,seed)));names.add(label(id,seed));types.add(c.trait);
      assert.ok(c.cost[0]<=180&&c.cost[1]<=180);
      assert.ok(distance(-1,id,seed)>0);
      assert.deepEqual(starAt(1+Math.floor(id/3),seed),starAt(1+Math.floor(id/3),seed));
    }
    assert.equal(names.size,180);assert.ok(types.size>=6);
    assert.equal(new Set(Array.from({length:12},(_,i)=>JSON.stringify(sectorPoint(seed,i)))).size,12);
  }
  assert.notDeepEqual(starAt(6,1),starAt(6,2));
  assert.equal(distance(-1,14,1),distance(-1,14,2));
});
test("a probe reveals exactly one system, persists and blocks duplicate spending",()=>{
  const s=callisto(),p=s.program,f=p.frontier;
  expedition(p,yardOrder);advanceFrontier(f,600);
  const n=f.stars,cmd=(star,id)=>expedition(p,{star,id});
  assert.equal(known(n,0),true);assert.equal(known(n,14),false);
  assert.ok(expedition(p,launchStar(16)));assert.ok(cmd("pin",16));
  assert.equal(cmd("probe",16),"");assert.ok(cmd("probe",17));
  assert.equal(cmd("probe",179),"");assert.ok(cmd("probe",7));
  assert.equal(f.outer.metal,150);assert.equal(f.outer.ice,156);
  assert.equal(n.sites.length,180);
  advanceFrontier(f,59);
  assert.ok(expedition(p,launchStar(16)));
  p.lastRealTimestampMs=1000;
  const loaded=validate(s).program;
  const resumed=applyOfflineProgress(loaded,2000).state;
  const chart=resumed.frontier.stars;
  assert.equal(known(chart,15),true);assert.equal(known(chart,17),true);assert.equal(known(chart,18),false);
  assert.equal(known(chart,179),false);
  assert.equal(expedition(resumed,launchStar(16)),"");
  assert.ok(validNetwork(chart));
  advanceStars(chart,5000);
  assert.ok(colony(chart,16));assert.ok(known(chart,179));
  assert.ok(project(chart,16).metal<=180);
  assert.ok(validNetwork(chart));
  for(const id of [0,1,2])assert.equal(cmd("pin",id),"");
  advanceStars(n,500);
  assert.ok(cmd("pin",16));assert.equal(cmd("pin",0),"");assert.equal(cmd("pin",16),"");
  assert.deepEqual(validate(s).program.frontier.stars.atlas.pins,[1,2,16]);
  for(const patch of [{pins:[1,1]},{charted:[1,60,61]},{charted:[1,1]},{probes:[{id:9,left:Infinity}]},{pins:[100]},{probes:[{id:0,left:5}]}]){
    const broken=structuredClone(n);Object.assign(broken.atlas,patch);assert.equal(validNetwork(broken),false);
  }
});
test("an old chart expands without disturbing voyages, residents or exports",()=>{
  const {s,p,n,cmd}=civilization();
  cmd(0,"route",{to:2,cargo:"ice"});
  advanceStars(n,300);advanceFrontier(p.frontier,600);
  assert.equal(expedition(p,launchStar(14)),"");
  const old=structuredClone(n);
  assert.equal(expedition(p,{star:"probe",id:166}),"");
  assert.deepEqual(n.sites.slice(0,15),old.sites);
  assert.ok(known(n,13));
  assert.ok(validate(s).program.frontier.stars);
  advanceStars(n,probeTime(166));assert.ok(known(n,167));
});

test("recent surveys stay in arrival order when both return offline",()=>{
  const p=callisto().program;
  expedition(p,yardOrder);
  for(const id of [165,15])assert.equal(expedition(p,{star:"probe",id}),"");
  const n=p.frontier.stars,online=structuredClone(n);
  advanceStars(n,250);
  for(let i=0;i<250;i++)advanceStars(online,1);
  assert.deepEqual(n,online);
  assert.deepEqual(n.atlas.charted,[1,6,56]);
});

import {potential,plan,baseline,habitability,install,ecoIssue,living,evolve,validEcosystem} from "../src/program/ecology.ts";
import {science} from "../src/program/stars.ts";
const construct=(p,id,build)=>expedition(p,{star:"ecosystem",id,build});
test("survey budgets sustain a living world across wet and dry seasons for every open biome",()=>{
  const totals=new Set();
  for(const seed of [0,1,43,72091,0xffffffff]){
    for(let id=0;id<limit;id++){
      const kind=planet(seed,id).kind,terrain=potential(seed,id,kind),budget=plan(terrain);
      const b={metal:180,ice:180,level:2,work:0,data:0,yard:false};
      if(kind==="Basalt"){
        assert.deepEqual(budget.order,[]);
        assert.equal(habitability(terrain),0);
        assert.ok(ecoIssue(b,terrain,"air"));
        continue;
      }
      assert.ok(habitability(baseline(terrain,0))<habitability(terrain));
      totals.add(budget.order.length);
      let metal=0,ice=0;
      for(const key of budget.order){
        for(let j=0;j<12&&ecoIssue(b,terrain,key)&&b.ecosystem;j++)evolve(b.ecosystem,terrain,"balanced");
        assert.equal(ecoIssue(b,terrain,key),"",seed+" · "+id+" · "+key);
        b.metal=b.ice=180;
        install(b,terrain,key);
        metal+=180-b.metal;ice+=180-b.ice;
        assert.ok(validEcosystem(b,kind));
      }
      assert.equal(metal,budget.metal);
      assert.equal(ice,budget.ice);
      for(let j=0;j<32;j++){
        evolve(b.ecosystem,terrain,"balanced");
        assert.ok(validEcosystem(b,kind));
        if(j>=20){
          assert.ok(living(b),seed+" · "+id);
          assert.equal(habitability(b.ecosystem),100);
        }
      }
    }
  }
  assert.deepEqual([...totals].sort(),[1,2,3,4]);
});

test("biosphere construction respects resources, project gates and airless worlds",()=>{
  const {s,p,n}=civilization(),b=colony(n,0);
  for(const id of [0,1,2,3,12,14,95,-1])assert.ok(construct(p,id,"basin"));
  b.level=2;colony(n,2).level=2;
  const before=structuredClone(n);
  for(const key of ["reserve","bogus","toString",null])assert.ok(construct(p,0,key));
  assert.ok(construct(p,2,"air"));assert.deepEqual(n,before);
  assert.equal(construct(p,0,"basin"),"");
  assert.equal(b.metal,85);assert.equal(b.ice,55);
  assert.ok(construct(p,0,"basin"));assert.equal(construct(p,0,"air"),"");
  assert.ok(construct(p,0,"soil"));assert.equal(b.metal,5);assert.equal(b.ice,20);
  assert.ok(validate(s).program.frontier.stars);
  for(const patch of [null,{spent:21},{irrigating:1},{water:101},{oxygen:-1},{carbon:Infinity},{life:65},{soil:1.1},{streak:2},{phase:4},{built:[]},{built:["air","air"]},{built:["bogus"]}]){
    const bad=structuredClone(n);
    const base=colony(bad,0);
    base.ecosystem=patch===null?null:{...base.ecosystem,...patch};
    assert.equal(validNetwork(bad),false);
  }
  colony(n,2).ecosystem=structuredClone(b.ecosystem);assert.equal(validNetwork(n),false);
});
test("a mature colony earns, loses and recovers bonuses without losing its investments",()=>{
  const {s,p,n,cmd}=civilization(),b=colony(n,0);b.level=2;b.metal=b.ice=180;
  const initial=outlook(b,"Desert").harvest;
  for(const key of ["basin","air","soil"])assert.equal(construct(p,0,key),"");
  advanceStars(n,600);assert.equal(construct(p,0,"reserve"),"");
  p.lastRealTimestampMs=1000;
  const loaded=validate(s).program;
  const offline=applyOfflineProgress(loaded,1921000).state.frontier.stars;
  for(let i=0;i<1920;i++)advanceStars(n,1);
  const e=b.ecosystem,off=colony(offline,0);
  assert.deepEqual(e,off.ecosystem);assert.deepEqual(b.society,off.society);
  assert.ok(Math.abs(b.data-off.data)<1e-8);assert.ok(living(b));
  const dry=structuredClone(b);delete dry.ecosystem;
  assert.equal(science(b,0,n.seed)-science(dry,0,n.seed),10);
  assert.equal(outlook(b,"Desert").harvest,initial+4);
  cmd(0,"focus",{focus:"industry"});advanceStars(n,1200);
  assert.ok(!living(b));assert.equal(e.streak,0);
  assert.equal(science(b,0,n.seed)-labs(b),planet(n.seed,0).rd);
  cmd(0,"focus",{focus:"ecology"});advanceStars(n,1200);
  assert.ok(living(b));assert.equal(e.built.length,4);assert.ok(validNetwork(n));
});
test("a prairie with suitable air and water can start directly with a reserve",()=>{
  const {p,n}=civilization();
  n.sites[5]={base:{level:2,metal:45,ice:40,work:0,yard:false,data:0}};
  assert.equal(construct(p,5,"reserve"),"");
  advanceStars(n,240);assert.equal(colony(n,5).ecosystem.streak,1);
  advanceStars(n,239);assert.equal(living(colony(n,5)),false);
  advanceStars(n,1);assert.equal(living(colony(n,5)),true);
});

test("ice irrigation can replace a catchment, protects reserves and spends before trade",()=>{
  const {p,n,s,cmd}=civilization(),b=colony(n,0),target=colony(n,1);
  b.level=2;b.ice=b.metal=180;
  const irrigate=enabled=>expedition(p,{star:"irrigate",id:0,enabled});
  assert.ok(irrigate(true));
  assert.equal(construct(p,0,"soil"),"");
  assert.equal(construct(p,0,"air"),"");
  assert.ok(irrigate("yes"));
  assert.equal(irrigate(true),"");
  assert.equal(cmd(0,"route",{cargo:"ice",to:1}),"");
  target.ice=0; b.ice=44;n.elapsed=119;
  const live=structuredClone(n);
  advanceStars(n,1);
  for(let i=0;i<8;i++)advanceStars(live,.125);
  assert.deepEqual(colony(live,0).ecosystem,b.ecosystem);
  assert.equal(b.ecosystem.spent,14);
  assert.equal(b.society.route.last,0);
  assert.ok(b.ice>=30&&b.ice<31);
  assert.equal(cmd(0,"stop"),"");
  assert.equal(validate(s).program.frontier.stars.sites[0].base.ecosystem.irrigating,true);
  advanceStars(n,720);
  assert.equal(construct(p,0,"reserve"),"");
  advanceStars(n,1800);
  assert.ok(living(b));
  assert.equal(irrigate(false),"");
  advanceStars(n,960);
  assert.equal(b.ecosystem.spent,0);assert.ok(!living(b));
  assert.equal(construct(p,0,"basin"),"");
  advanceStars(n,1920);
  assert.ok(living(b));assert.equal(b.ecosystem.spent,0);
});
