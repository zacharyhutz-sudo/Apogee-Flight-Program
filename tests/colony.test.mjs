import {test} from "node:test";
import assert from "node:assert/strict";
import {fresh,validate} from "../src/persistence/save.ts";
import {applyOfflineProgress,assignPilotDuty} from "../src/program/program.ts";
import {LUNAR_KINDS,lunarPowerBalance,colonyTier,buildOrUpgradeLunar,lunarProduction,tickLunarColony,unlockLunarColony} from "../src/program/lunar.ts";

function base(){
  const s=fresh(), c=s.program.lunar;
  unlockLunarColony(c);
  c.buildings=[{kind:"hub",level:2},{kind:"solar",level:2},{kind:"extractor",level:1}];
  Object.assign(c,{exoticOre:1000,waterIce:1000});
  return s;
}
test("habitat prerequisites, capacity, transfer, replacement and release",()=>{
  const s=base(), p=s.program,c=p.lunar;
  const first=p.crew.pilots[0].id;
  p.crew.pilots.push({...p.crew.pilots[0],id:"p_c02"});
  assert.equal(colonyTier(c),0);
  assert.match(assignPilotDuty(p,first,"mining"),/Settlement/);
  assert.equal(buildOrUpgradeLunar(c,"habitat"),"");
  assert.equal(colonyTier(c),1);
  assert.equal(c.exoticOre,900);
  assert.equal(assignPilotDuty(p,first,"foundry"),"");
  assert.equal(assignPilotDuty(p,first,"mining"),"");
  assert.equal(lunarProduction(c,p.crew).ore.hourly,63);
  assert.equal(buildOrUpgradeLunar(c,"isru"),"");
  assert.equal(colonyTier(c),2);
  assert.match(assignPilotDuty(p,"p_c02","refining"),/Habitat/);
  assert.equal(assignPilotDuty(p,"p_c02","mining"),"");
  assert.equal(p.crew.pilots[0].duty,undefined);
  assert.equal(buildOrUpgradeLunar(c,"habitat"),"");
  assert.equal(assignPilotDuty(p,first,"refining"),"");
  assert.equal(lunarProduction(c,p.crew).propellant.hourly,126);
  assert.equal(assignPilotDuty(p,first),"");
  assert.equal(lunarProduction(c,p.crew).propellant.hourly,120);
});
test("staffed production matches live, restored and offline clocks",()=>{
  const s=base(), p=s.program,c=p.lunar;
  buildOrUpgradeLunar(c,"habitat");
  assignPilotDuty(p,p.crew.pilots[0].id,"mining");
  p.lastRealTimestampMs=1000;
  const restored=validate(s).program;
  assert.equal(restored.crew.pilots[0].duty,"mining");
  tickLunarColony(c,3600,p.crew);
  assert.equal(c.hoppers.ore,63);
  assert.equal(c.hoppers.ice,84);
  assert.deepEqual(applyOfflineProgress(restored,3601000).state.lunar.hoppers,c.hoppers);
  p.crew.pilots[0].status="flying";
  assert.equal(lunarProduction(c,p.crew).ice.hourly,80);
});
test("old outposts retain access, stale assignments clear and top tiers stack",()=>{
  const s=base(), p=s.program,c=p.lunar;
  p.crew.pilots[0].duty="research";
  assert.equal(validate(s).program.crew.pilots[0].duty,undefined);
  c.buildings[0].level=c.buildings[1].level=4;
  c.buildings.push({kind:"habitat",level:3},{kind:"isru",level:1},{kind:"science",level:1});
  assert.equal(colonyTier(c),3);
  assert.equal(assignPilotDuty(p,p.crew.pilots[0].id,"research"),"");
  assert.equal(lunarProduction(c,p.crew).research.hourly,18.9);
  c.buildings.push({kind:"refuel",level:2});
  assert.equal(colonyTier(c),4);
  assert.equal(lunarProduction(c,p.crew).research.hourly,20.7);
  c.buildings.find(b=>b.kind==="habitat").level=4;
  assert.equal(lunarProduction(c,p.crew).research.hourly,21.6);
  c.buildings.find(b=>b.kind==="science").standby=true;
  assert.equal(lunarProduction(c,p.crew).research.hourly,0);
});

test("all seven maximum-level facilities can stay online together",()=>{
  const c=base().program.lunar;
  c.buildings=LUNAR_KINDS.map(kind=>({kind,level:4}));
  assert.equal(colonyTier(c),4);
  assert.equal(lunarPowerBalance(c).net,2);
});
