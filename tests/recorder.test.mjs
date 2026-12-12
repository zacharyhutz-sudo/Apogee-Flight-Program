import {test} from "node:test";
import assert from "node:assert/strict";
import {fresh,validate} from "../src/persistence/save.ts";
import {recordFlight} from "../src/sim/recorder.ts";
test("long flights retain ignition and the final sample across a save",()=>{
  const data=fresh();
  const s={...data.flight};
  data.trace=[];
  for(let i=0;i<20000;i++){
    s.t=i;
    recordFlight(data.trace,s,i===19999);
  }
  assert.ok(data.trace.length<=256);
  assert.equal(data.trace[0][0],0);
  assert.equal(data.trace.at(-1)[0],19999);
  assert.deepEqual(validate(data).trace,data.trace);
});
test("legacy or malformed recorder data never blocks mission recovery",()=>{
  for(const trace of [undefined,{},[[0,0,0,0,0,0],[0,0,0,0,0,0]],[[1,-1,0,0,0,0]],Array(257).fill([])]){
    assert.deepEqual(validate({...fresh(),trace}).trace,[]);
  }
});
