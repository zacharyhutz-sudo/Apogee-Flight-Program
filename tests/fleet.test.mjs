import test from "node:test";
import assert from "node:assert/strict";
import {docked,rendezvous} from "./helpers/meridian.mjs";
import {fresh,validate} from "../src/persistence/save.ts";
import {fleetOrder,satellite} from "../src/program/fleet.ts";
import {applyOfflineProgress,prepare,settle,assignPilotDuty} from "../src/program/program.ts";
import {command,distress} from "../src/sim/navigation.ts";

const go=(d,kind,options={})=>{
  const r=fleetOrder(d,{kind,...options});assert.ok(r.log,r.error);
};
const fail=(d,kind,options={})=>{
  const prev=structuredClone(d);
  assert.ok(fleetOrder(d,{kind,...options}).error);
  assert.deepEqual(d,prev);
};
const build=(d,...parts)=>parts.forEach(part=>go(d,"build",{part}));
const reload=d=>validate(JSON.parse(JSON.stringify(d)));

test("completed ship survives a different sortie, offline time and a command change",()=>{
  let d=docked();
  const fuel=d.flight.fuel[1], time=d.flight.t;
  build(d,"core");
  go(d,"supply");
  fail(d,"supply");
  go(d,"park");
  assert.equal(d.view,"site");
  d=reload(d);
  d.flight=prepare(d.program,"sounding");
  fail(d,"resume",{id:1});
  d.flight=prepare(d.program,"practice");
  d.program.lastRealTimestampMs=Date.now();
  d.program=applyOfflineProgress(d.program,d.program.lastRealTimestampMs+3600000).state;
  const balance=d.program.credits;
  go(d,"resume",{id:1});
  d=reload(d);
  assert.ok(d.flight.approach.docked);
  assert.equal(d.flight.fuel[1],fuel-500);
  assert.ok(d.flight.t>=time+3599);
  assert.equal(d.program.fleet.ships.length,0);
  assert.equal(settle(d.program,d.flight),"");
  assert.equal(d.program.credits,balance);
  fail(d,"supply");
  fail(d,"resume",{id:1});
  go(d,"park");go(d,"resume",{id:2});
  assert.equal(d.program.completed.orbit,1);
});

test("modular station, assembly payout and one-shot survey downloads",()=>{
  const d=docked(), p=d.program;
  fail(d,"deploy");fail(d,"build",{part:"lab"});
  const balance=p.credits;
  build(d,"core","solar","yard","lab","hab");
  assert.equal(p.credits,balance-1800+800);
  fail(d,"build",{part:"hab"});
  for(let i=0;i<3;i++) go(d,"deploy");
  fail(d,"deploy");
  const pos=satellite(p.fleet,0);
  fail(d,"collect",{id:0});
  p.fleet.time+=pos.left+100;
  assert.notEqual(satellite(p.fleet,0).angle,pos.angle);
  const rd=p.research;
  go(d,"collect",{id:0});fail(d,"collect",{id:0});
  assert.equal(p.research,rd+20);
  assert.equal(reload(d).program.fleet.sats.length,3);
});

test("crew have one location and preserve pending XP exactly once",()=>{
  let d=docked();build(d,"core","hab");
  const pilot=d.program.crew.pilots[0],id=pilot.id;
  pilot.status="flying";d.program.activePilotId=id;d.program.pendingPilotXp=55;
  fail(d,"park");go(d,"post",{id});
  assert.equal(pilot.status,"stationed");
  assert.ok(assignPilotDuty(d.program,id,"lab"));
  assert.equal(pilot.xp,55);
  go(d,"board",{id});go(d,"post",{id});
  assert.equal(pilot.xp,55);
  go(d,"park");
  d=reload(d);
  go(d,"return",{id});
  d.program.propellant=60;go(d,"shuttle",{id});fail(d,"shuttle",{id});
  assert.equal(d.program.propellant,10);
  assert.equal(reload(d).program.crew.pilots[0].status,"stationed");
});

test("distress capsule blocks fuel and parking, recovers stranded pilots and resolves Aurora once",()=>{
  let d=docked();build(d,"core");
  const pilot=d.program.crew.pilots[0];
  pilot.status="stranded";
  for(const id of [pilot.id,"aurora"]) {
    const p=d.program;
    if(d.flight.approach) assert.ok(command(p,d.flight,"leave").log);
    assert.equal(distress(p),id);
    rendezvous(d,id);
    d=reload(d);
    const before=d.program.credits;
    assert.ok(command(d.program,d.flight,"fill").error);
    fail(d,"park"); go(d,"rescue");fail(d,"rescue");
    assert.equal(d.program.crew.pilots[0].status,"ready");
    assert.equal(d.program.credits,before+(id==="aurora"?600:0));
    assert.ok(!d.flight.approach);
  }
  assert.equal(distress(d.program),undefined);
  assert.ok(command(d.program,d.flight,{kind:"meet",rescue:"aurora",laps:6}).error);
});

test("practice, insufficient credits and forged fleet states are rejected",()=>{
  const d=docked(), mock=fresh();
  mock.flight=d.flight;mock.view="map";
  fail(mock,"build",{part:"core"});
  const c=d.program.credits;d.program.credits=0;fail(d,"build",{part:"core"});d.program.credits=c;
  build(d,"core","yard");go(d,"park");
  for (const mutate of [f=>f.ships.push(f.ships[0]),f=>f.ships[0].flight.x++,
    f=>f.ships[0].flight.fuel[1]=1e6,f=>f.built.push("yard"),f=>f.sats.push({}),f=>f.time=-1]){
    const invalid=structuredClone(d); mutate(invalid.program.fleet);assert.throws(()=>reload(invalid));
  }
});
