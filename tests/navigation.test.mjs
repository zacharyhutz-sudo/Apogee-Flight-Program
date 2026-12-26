import {coast} from "../src/sim/coast.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { fresh, validate } from "../src/persistence/save.ts";
import { G0, MOON_MU, MOON_R, mass, orbit, stagesOf } from "../src/sim/flight.ts";
import { trainer, capacity, command, depotRadius, preview, stationAngle, stock } from "../src/sim/navigation.ts";

const route={kind:"meet",laps:6};
const burn={kind:"burn",at:"Now",along:15,radial:0};
const save=()=>({...fresh(),flight:trainer(),view:"map"});
const go=(s,input)=>assert.ok(command(s.program,s.flight,input).log,JSON.stringify(input));
const fail=(s,input)=>{
  const before=structuredClone(s);
  assert.ok(command(s.program,s.flight,input).error);
  assert.deepEqual(s,before);
};

test("preview is nonmutating, charges active stage rocket equation and circularizes at apogee",()=>{
  const s=save(),f=s.flight,before=structuredClone(f);
  const r=preview(f,burn);
  assert.deepEqual(f,before);
  assert.ok(Math.abs(r.fuel-mass(f)*(1-Math.exp(-15/(G0*stagesOf(f)[1].isp))))<1e-6);
  go(s,burn);
  assert.deepEqual(f,r.flight);
  const ap=orbit(f).ap;
  go(s,{...burn,at:"Ap",circular:true});
  assert.ok(f.t>500 && Math.abs(orbit(f).pe-ap)<.001);
  assert.equal(validate(s).flight.throttle,0);
});

test("Moon nodes obey lunar gravity and sphere of influence",()=>{
  const s=save(),f=s.flight;
  Object.assign(f,{body:"moon",x:MOON_R+18000,vy:Math.sqrt(MOON_MU/(MOON_R+18000))});
  fail(s,route);
  fail(s,{...burn,along:200});
  go(s,burn);
  assert.ok(coast(f,60));
  go(s,{...burn,at:"Pe",circular:true});
  assert.ok(orbit(f).e<1e-8);
});

test("failed burns and intercepts roll back including late fuel exhaustion",()=>{
  const s=save();
  fail(s,{...burn,along:-190});
  fail(s,{...burn,radial:NaN});
  s.flight.fuel[1]=155;
  fail(s,route);
  s.flight.vy*=-1;
  fail(s,route);
});

test("phasing intercepts a moving port from different epochs, no passive production",()=>{
  for (const t of [0,215,731,9033]) {
    const s=save(),f=s.flight;
    f.t=t;
    const fast=preview(f,{kind:"meet",laps:1}), slow=preview(f,route);
    assert.ok(fast.seconds<slow.seconds && slow.fuel<=fast.fuel+.01);
    const time=s.program.simTimeSec;
    go(s,route);
    const target=stationAngle(f.t)-90/depotRadius;
    assert.ok(Math.abs(f.x-(depotRadius+4)*Math.cos(target))<1e-5);
    assert.equal(s.program.simTimeSec,time);
    assert.ok(validate(s).flight.approach);
  }
});

test("approach interlocks, save and reload, finite practice transfer and release",()=>{
  let s=save();
  s.program.stationFuel=713;
  go(s,route);
  fail(s,"dock");fail(s,"fill");fail(s,burn);
  for(let i=0;i<4;i++) go(s,"fast");
  fail(s,"fast");
  go(s,"slow");fail(s,"slow");
  s=validate(JSON.parse(JSON.stringify(s)));
  go(s,"down");go(s,"down");go(s,"slow");go(s,"dock");
  s=validate(s);
  const {program:p,flight:f}=s;
  const before=f.fuel[1];
  go(s,"fill");
  assert.ok(Math.abs(f.fuel[1]-before+stock(p,f)-capacity)<1e-6);
  assert.equal(p.stationFuel,713);
  fail(s,"fill");fail(s,"supply");
  go(s,"leave");
  assert.equal(validate(s).flight.approach,undefined);
  fail(s,"fill");
});

test("corrupt station positions, tank levels and hidden approaches cannot load",()=>{
  const s=save();
  go(s,route);
  for(const mutate of [v=>v.flight.x++,v=>v.flight.approach.docked=true,
    v=>v.program.stationFuel=6001,v=>v.view="site",v=>v.flight.practiceStock=-1]) {
    const v=structuredClone(s); mutate(v); assert.throws(()=>validate(v));
  }
  s.flight.fuel[1]=0;
  fail(s,"down");go(s,"leave");
});
