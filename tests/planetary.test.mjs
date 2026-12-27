import {test} from "node:test";
import assert from "node:assert/strict";
import {fresh,validate} from "../src/persistence/save.ts";
import {unlockLunarColony} from "../src/program/lunar.ts";
import {expedition,frontier,advanceFrontier} from "../src/program/expeditions.ts";
import {terrain,home,routes,charge} from "../src/program/traverse.ts";
import {plot,pulse,release,landingIssue} from "../src/program/piloting.ts";

function ready(){
  const s=fresh(),p=s.program;
  unlockLunarColony(p.lunar);
  p.lunar.buildings=[{kind:"hub",level:2},{kind:"solar",level:2},{kind:"refuel",level:1},{kind:"isru",level:1}];
  Object.assign(p.lunar,{exoticOre:500,waterIce:500,propellant:200});
  const f=p.frontier=frontier();
  Object.assign(f.mars,{surveyed:true,station:1});
  f.depot=240;
  return s;
}
const reload=s=>validate(JSON.parse(JSON.stringify(s)));
const send=(p,a)=>assert.equal(expedition(p,a),"");
const scout=(p,world="moon")=>(field,to)=>send(p,{world,field,to,seed:84,kit:to});
test("each generated sector has six distinct reachable sites with enough charge for a round trip",()=>{
  for(const w of ["moon","mars"])for(let zone=0;zone<3;zone++)for(let seed=0;seed<32;seed++){
    const tiles=terrain(seed,w,zone), from=routes(tiles,home);
    const sites=tiles.filter(t=>t.deposit);
    assert.deepEqual(sites.map(t=>t.deposit).sort(),["ice","ice","ore","ore","science","science"]);
    for(const t of sites)assert.ok(from.cost[t.id]+routes(tiles,t.id).cost[home]<=charge);
    for(const t of tiles)if(t.terrain==="crater")assert.equal(from.cost[t.id],Infinity);
  }
});
test("old saves and locked worlds, duplicates, capacity and corrupted cargo",()=>{
  assert.equal(reload(fresh()).program.traverses,undefined);
  const s=ready(),p=s.program,doIt=scout(p);
  assert.ok(expedition(fresh().program,{world:"moon",field:"start"}));
  assert.ok(expedition(p,{world:"mars",field:"start"}));
  doIt("start");doIt("move",22);doIt("sample");
  assert.ok(expedition(p,{world:"moon",field:"sample"}));
  assert.ok(expedition(p,{world:"moon",field:"start"}));
  doIt("move",28);doIt("sample");doIt("move",29);
  assert.ok(expedition(p,{world:"moon",field:"sample"}));
  assert.deepEqual(reload(s).program.traverses.moon.cargo,[22,28]);
  p.traverses.moon.cargo=[22,22];
  assert.throws(()=>reload(s));
});
test("sector modules, payout, local journal, unlocks and one-time research",()=>{
  const s=ready(),p=s.program,go=scout(p),rd=p.research;
  go("start");
  assert.ok(expedition(p,{world:"moon",field:"zone",to:1}));
  for(const [tile,k] of [[41,"rack"],[39,"solar"],[31,"lab"]]){
    go("move",tile);go("install",k);
    if(k==="solar")assert.equal(p.traverses.moon.energy,charge);
  }
  assert.equal(p.lunar.exoticOre,455);
  for(const id of [22,28,29,60,62,69]){
    go("move",id);go("sample");go("move",home);
  }
  assert.equal(p.lunar.exoticOre,503);
  assert.equal(p.lunar.waterIce,536);
  assert.equal(p.research,rd+46);
  go("zone",1);go("zone",0);go("move",22);
  assert.ok(expedition(p,{world:"moon",field:"sample"}));
  go("move",home);
  assert.equal(reload(s).program.research,rd+46);
});
test("out of battery, tow leaves the sample available for another trip",()=>{
  const p=ready().program,go=scout(p);
  go("start");go("move",22);go("sample");
  for(let i=0;i<22;i++)go("move",i%2?22:13);
  assert.ok(expedition(p,{world:"moon",field:"move",to:home}));
  go("tow");assert.equal(p.lunar.exoticOre,500);
  go("move",22);go("sample");go("move",home);assert.equal(p.lunar.exoticOre,524);
});

const launch={mars:"pilot",boost:3000,lead:45};
function descent(){
  const s=ready(),p=s.program;
  send(p,launch);
  assert.ok(expedition(p,launch));
  assert.equal(p.frontier.depot,120);
  advanceFrontier(p.frontier,181);
  send(p,{mars:"coast"});send(p,{mars:"enter",value:12});
  return reload(s);
}
test("missed planetary intercepts and underfunded fast routes never debit the depot",()=>{
  const p=ready().program;
  assert.equal(plot(0,{boost:2600,lead:45}).reaches,false);
  assert.ok(expedition(p,{...launch,lead:0}));
  assert.equal(p.frontier.depot,240);
  p.frontier.depot=159;
  const course={boost:4000,lead:0};
  course.lead=Math.round(plot(0,course).aim);
  assert.ok(plot(0,course).safe);
  assert.ok(expedition(p,{mars:"pilot",...course}));
  assert.equal(p.frontier.depot,159);
});
const fly=(p,seconds,power,trim=0)=>send(p,{mars:"pulse",seconds,power,trim});
test("touch down manually after reload and return Mars ice to the local settlement",()=>{
  let s=descent();
  fly(s.program,5,0);fly(s.program,3,0);
  s=reload(s);
  const p=s.program,d=p.frontier.mars.pathfinder;
  assert.ok(expedition(p,{mars:"burn",value:400}));
  fly(p,5,100);fly(p,3,100);fly(p,5,23,-2);fly(p,1,23);
  assert.equal(d.stage,"surface");assert.ok(d.impact<3);
  const go=scout(p,"mars");
  go("start");go("move",terrain(84,"mars",0).find(t=>t.deposit==="ice").id);go("sample");go("move",home);
  assert.equal(reload(s).program.frontier.mars.pathfinder.water,18);
  assert.equal(p.lunar.waterIce,500);
  d.controls.fuel=-1;
  assert.throws(()=>reload(s));
});
test("crash recovery and guidance reset keep the same paid transfer",()=>{
  const s=descent(),p=s.program,d=p.frontier.mars.pathfinder;
  assert.ok(expedition(p,{mars:"pulse",seconds:100,power:500,trim:7}));
  fly(p,5,0);fly(p,5,0);fly(p,5,0);
  assert.equal(reload(s).program.frontier.mars.pathfinder.stage,"lost");
  send(p,{mars:"retry"});send(p,{mars:"enter",value:12});fly(p,1,0);
  send(p,{mars:"reset"});send(p,{mars:"burn",value:400});
  assert.equal(d.stage,"surface");assert.equal(p.frontier.depot,120);
});
test("fuel exhaustion causes free fall and the first surface crossing stops a burn",()=>{
  const l=pulse({...release(60),fuel:15},{seconds:5,power:100,trim:0});
  assert.equal(l.fuel,0);assert.ok(Math.abs(l.down-63.55)<1e-6);
  const end=pulse({...release(10),h:1},{seconds:5,power:100,trim:0});
  assert.equal(end.h,0);assert.ok(end.elapsed<.2);assert.match(landingIssue(end),/impact/);
  assert.match(landingIssue({...end,down:2}),/drift/);
  assert.match(landingIssue({...end,down:2,vx:0}),/pad/);
});
