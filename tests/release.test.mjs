import test from "node:test";
import assert from "node:assert/strict";
import {fresh,validate} from "../src/persistence/save.ts";
import {claimMedal} from "../src/program/campaign.ts";
import {honors} from "../src/program/honors.ts";
import {expedition} from "../src/program/expeditions.ts";
import {advanceStars} from "../src/program/stars.ts";
import {step,stage,MU,R} from "../src/sim/flight.ts";
import {contractVehicle,flightBudget,inspectContractBlueprint,payLaunch,prepare,prepareContractBlueprint,
        reliefNeeded,settle} from "../src/program/program.ts";
import {lateProgram} from "./late-program.mjs";

test("first payout above capacity is protected, a repeat pays only remaining room",()=>{
  for(const repeat of [false,true]) {
    const data=fresh(), p=data.program;
    p.credits=1998;
    p.milestones.firstSounding=repeat;
    p.completed.sounding=Number(repeat);
    const q=flightBudget(p,"sounding",contractVehicle(p,"sounding"));
    assert.equal(q.capped,repeat);
    assert.equal(q.payout,repeat?2:450);
    const f=data.flight=prepare(p,"sounding");
    assert.equal(payLaunch(p),"");
    Object.assign(f,{status:"flying",maxAlt:15000});
    assert.ok(settle(p,f));
    const restored=validate(data);
    assert.equal(restored.flight.completion.credits,q.payout);
    assert.equal(restored.program.credits,1998+q.net);
    assert.equal(settle(restored.program,restored.flight),"");
  }
});

test("repeat forecasts match settlement including hardware and fuel",()=>{
  for(const [job,bp,net,fuel] of [["hop","bp_pioneer_orbiter",130,-220],
    ["recovery","bp_sparrow",250,-60],["orbit","bp_pioneer_orbiter",430,-220]]) {
    const p=fresh().program;
    p.completed[job]=1;
    p.milestones.firstOrbit=job==="orbit";
    const before=[p.credits,p.propellant];
    const vehicle=inspectContractBlueprint(p,job,bp).vehicle;
    const q=flightBudget(p,job,vehicle);
    assert.equal(q.net,net);
    assert.equal(q.fuel,fuel);
    const {flight:f,error}=prepareContractBlueprint(p,job,bp);
    assert.ok(f,error);
    assert.equal(payLaunch(p),"");
    f.status="flying";
    if(job==="hop") {
      for(let i=0;i<30000&&!f.completion;i++) {
        if(!f.stage&&f.fuel[0]<=0)stage(f);
        step(f);
        settle(p,f);
      }
    } else {
      if(job==="recovery") Object.assign(f,{status:"landed",maxAlt:21000});
      else Object.assign(f,{x:R+60000,y:0,vx:0,vy:Math.sqrt(MU/(R+60000)),orbitEarned:true});
      assert.ok(settle(p,f));
    }
    assert.equal(f.completion.credits,q.payout);
    assert.deepEqual([p.credits,p.propellant],[before[0]+net,before[1]+fuel]);
    assert.equal(settle(p,f),"");
  }
});

test("a sponsored repeat restores a stranded post-orbit crew to lunar launch funds",()=>{
  for(const [credits,fuel] of [[0,0],[680,440],[689,0],[690,439]]) {
    const p=fresh().program;
    Object.assign(p.completed,{sounding:1,orbit:1});
    p.credits=credits;p.propellant=fuel;
    assert.equal(reliefNeeded(p),true);
    const q=flightBudget(p,"sounding",contractVehicle(p,"sounding"));
    const f=prepare(p,"sounding");
    assert.equal(payLaunch(p),"");
    Object.assign(f,{status:"flying",maxAlt:15000});
    assert.ok(settle(p,f));
    assert.equal(p.credits,credits+q.net);
    assert.equal(p.propellant,fuel+q.fuel);
    assert.equal(reliefNeeded(p),false);
    assert.ok(p.credits>=690 && p.propellant>=440);
  }
});

test("legacy saves unlock medals from permanent records, never cargo or in-flight ships",()=>{
  const s=lateProgram(),p=s.program,n=p.frontier.stars;
  delete p.campaign;
  delete n.gardens;
  const r=p.traverses.mars;
  const id=r.maps[0].banked.pop();
  r.cargo=[id];r.pos=id;
  const loaded=validate(s).program;
  const progress=id=>honors(loaded).find(m=>m.id===id).progress;
  assert.equal(progress("atlas"),35);
  assert.equal(claimMedal(loaded,"atlas"),false);
  assert.equal(progress("gardens"),3);
  assert.equal(loaded.campaign.medals,undefined);
  assert.equal(claimMedal(loaded,"wings"),true);
  assert.equal(claimMedal(loaded,"wings"),false);
  loaded.frontier.stars.sites=Array(30).fill(null);
  loaded.frontier.stars.sites[16]={flight:{left:123,kit:"foundry",from:-1}};
  assert.equal(progress("veil"),0);
  assert.equal(progress("settle"),0);
});

test("offline harvests register each living world once and preserve earlier seasons",()=>{
  const s=lateProgram(),n=s.program.frontier.stars;
  const ids=n.gardens.slice().sort();
  delete n.gardens;
  delete n.firstLiving;
  advanceStars(n,4800);
  assert.deepEqual([...n.gardens].sort(),ids);
  const first=n.firstLiving;
  advanceStars(n,4800);
  assert.deepEqual([...n.gardens].sort(),ids);
  assert.equal(n.firstLiving,first);
  for (const id of n.gardens) {
    assert.equal(expedition(s.program,{star:"civic",id,action:"focus",focus:"industry"}),"");
  }
  advanceStars(n,1800);
  assert.ok(n.gardens.every(id=>n.sites[id].base.ecosystem.streak===0));
  const old=validate(s);
  assert.equal(claimMedal(old.program,"gardens"),true);
  assert.equal(claimMedal(validate(old).program,"gardens"),false);
});

test("ten chapters and twelve distinct medals unlock a single finale without resetting play",()=>{
  const s=lateProgram(),p=s.program;
  assert.equal(p.campaign.earned.length,10);
  const before=p.research;
  let sum=0;
  const list=honors(p);
  assert.equal(list.length,12);
  assert.equal(claimMedal(p,"toString"),false);
  for(const item of list) {
    assert.equal(claimMedal(p,"finale"),false);
    assert.equal(claimMedal(p,item.id),true);
    sum+=item.rd;
    assert.equal(claimMedal(p,item.id),false);
  }
  const missing=structuredClone(p);
  missing.campaign.earned.splice(4,1);
  missing.lunar.buildings=missing.lunar.buildings.filter(b=>b.kind!=="habitat");
  assert.equal(claimMedal(missing,"finale"),false);
  assert.equal(claimMedal(p,"finale"),true);
  const loaded=validate(s).program;
  assert.equal(claimMedal(loaded,"finale"),false);
  assert.equal(loaded.research,before+sum+500);
  assert.deepEqual(loaded.traverses,p.traverses);
  assert.deepEqual(loaded.frontier,p.frontier);
});

test("bad achievement data fails validation and an overflowing grant cannot be claimed",()=>{
  const s=lateProgram(),p=s.program;
  p.research=Number.MAX_SAFE_INTEGER;
  assert.equal(claimMedal(p,"wings"),false);
  p.research=0;
  for(const patch of [{medals:["wings","wings"]},{medals:["ghost"]},{medals:{}},{medals:[] ,finale:true},{finale:"yes"}]){
    const b=structuredClone(s);
    Object.assign(b.program.campaign,patch);
    assert.throws(()=>validate(b));
  }
  for(const ids of [[0,0],[5,5],[5,18],[5,999],null,[]]){
    const b=structuredClone(s);
    b.program.frontier.stars.gardens=ids;
    assert.throws(()=>validate(b));
  }
  const initial=fresh();
  initial.program.campaign.medals=["wings"];
  assert.throws(()=>validate(initial));
});
