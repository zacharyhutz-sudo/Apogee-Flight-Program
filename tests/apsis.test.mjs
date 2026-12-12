import {test} from "node:test";
import assert from "node:assert/strict";
import {fresh} from "../src/persistence/save.ts";
import {R,MU,radius,orbit} from "../src/sim/flight.ts";
import {coast,apsisTime} from "../src/sim/coast.ts";
for(const dir of [-1,1])test("apsis timing reaches both extrema in direction "+dir,()=>{
  const r=R+50000,a=R+75000;
  const s={...fresh().flight,x:r,y:0,vx:0,vy:dir*Math.sqrt(MU*(2/r-1/a)),throttle:0,status:"flying"};
  const ap=orbit(s).ap;
  const dt=apsisTime(s,"Ap");
  assert.ok(dt>0 && coast(s,dt));
  assert.ok(Math.abs(radius(s)-R-ap)<.01);
  assert.ok(coast(s,apsisTime(s,"Pe")));
  assert.ok(Math.abs(radius(s)-r)<.01);
  s.vy=dir*Math.sqrt(MU/r);
  assert.equal(apsisTime(s,"Ap"),null);
  s.vy*=.89;
  assert.equal(apsisTime(s,"Pe"),null);
});
