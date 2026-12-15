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
