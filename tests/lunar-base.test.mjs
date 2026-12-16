import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildOrUpgradeLunar, collectAllLunar, lunarProduction, collectLunar, initialLunarColony, lunarLaunchIssue,
  lunarNeedsSurvey, lunarPowerBalance, lunarRecoveryLoad, lunarUpgradePreview,
  moveLunar, setLunarStandby, tickLunarColony, unlockLunarColony,
} from "../src/program/lunar.ts";
import { fresh, validate } from "../src/persistence/save.ts";
import { applyOfflineProgress } from "../src/program/program.ts";

function stalledColony() {
  const c = initialLunarColony();
  unlockLunarColony(c);
  c.buildings.push({ kind: "extractor", level: 1 }, { kind: "refuel", level: 1 });
  Object.assign(c, { exoticOre: 109, waterIce: 233 });
  return c;
}

test("screenshot save recovers with pad standby, Hub II and Solar II", () => {
  const c = stalledColony();
  assert.deepEqual(lunarPowerBalance(c), { produced: 35, consumed: 36, net: -1 });
  assert.deepEqual(lunarUpgradePreview(c, "solar").issues, ["Requires Hub Lv 2", "11 more ore"]);
  tickLunarColony(c, 3600);
  assert.equal(c.hoppers.ore, 0);
  assert.equal(lunarRecoveryLoad(c).kind, "refuel");
  assert.equal(setLunarStandby(c, "refuel", true), "");
  assert.equal(lunarPowerBalance(c).net, 7);
  assert.match(lunarLaunchIssue(c), /Power on/);
  tickLunarColony(c, 71 * 60);
  collectLunar(c, "extractor");
  assert.equal(c.exoticOre, 180);
  assert.equal(buildOrUpgradeLunar(c, "hub"), "");
  assert.equal(lunarPowerBalance(c).net, 1);
  assert.match(setLunarStandby(c, "refuel", false), /More power/);
  tickLunarColony(c, 120 * 60);
  collectLunar(c, "extractor");
  assert.equal(c.exoticOre, 120);
  assert.equal(buildOrUpgradeLunar(c, "solar"), "");
  assert.equal(lunarPowerBalance(c).net, 41);
  assert.equal(setLunarStandby(c, "refuel", false), "");
  assert.equal(lunarPowerBalance(c).net, 33);
  assert.equal(lunarLaunchIssue(c), "");
});

test("locked and new colonies produce no survey; stranded colonies mine enough to rebuild", () => {
  const c = initialLunarColony();
  c.exoticOre = 0;
  tickLunarColony(c, 3600);
  assert.equal(c.hoppers.ore, 0);
  unlockLunarColony(c);
  assert.equal(c.buildings.length, 2);
  assert.equal(lunarNeedsSurvey(c), true);
  tickLunarColony(c, 4 * 3600);
  assert.equal(collectLunar(c, "extractor").text, "+60 Ore · +80 Ice");
  assert.equal(collectLunar(c, "extractor").text, "");
  assert.equal(lunarNeedsSurvey(c), false);
  assert.equal(buildOrUpgradeLunar(c, "extractor"), "");
  c.buildings.find(b => b.kind === "hub").level = 3;
  assert.equal(lunarNeedsSurvey(c), true);
  tickLunarColony(c, 3600);
  assert.equal(c.hoppers.ore, 15);
  assert.equal(c.hoppers.ice, 20);
});

test("optional loads build on standby, keep hoppers, and stop consuming ice", () => {
  const c = stalledColony();
  setLunarStandby(c, "refuel", true);
  assert.equal(buildOrUpgradeLunar(c, "isru"), "");
  assert.equal(c.buildings.find(b => b.kind === "isru").standby, true);
  c.hoppers.propellant = 5;
  const iceBefore = c.waterIce;
  tickLunarColony(c, 3600);
  assert.equal(c.waterIce, iceBefore);
  assert.equal(c.hoppers.propellant, 5);
  assert.equal(collectLunar(c, "isru").text, "+5 Lunar Prop");
  c.hoppers.research = 8;
  assert.equal(collectLunar(c, "science").researchGained, 8);
  assert.equal(collectLunar(c, "science").researchGained, 0);
});

test("old saves preserve balances and fractional hoppers and allocate stable distinct plots", () => {
  const save = fresh();
  save.view = "lunar";
  save.program.lunar = stalledColony();
  const c = save.program.lunar;
  c.buildings[0].tile = { x: 3, y: 1 }; // Overlap with solar's default, preserve the valid position.
  c.hoppers.ore = 5.75;
  setLunarStandby(c, "refuel", true);
  const restored = validate(save);
  const next = restored.program.lunar;
  assert.deepEqual(validate(restored), restored);
  assert.equal(new Set(next.buildings.map(b => JSON.stringify(b.tile))).size, 4);
  assert.equal(next.buildings.find(b => b.kind === "refuel").standby, true);
  assert.deepEqual(next.buildings[0].tile, c.buildings[0].tile);
  assert.equal(next.hoppers.ore, 5.75);
  assert.equal(next.exoticOre, 109);

  const pad = next.buildings.find(b => b.kind === "refuel");
  const from = { ...pad.tile };
  assert.match(moveLunar(next, "refuel", { x: 0, y: 1 }, from), /clear tile/);
  assert.equal(moveLunar(next, "refuel", { x: 7, y: 7 }, from), "");
  assert.equal(pad.standby, true);
  assert.match(moveLunar(next, "refuel", { x: 7, y: 7 }, from), /already moved/);
  assert.equal(next.exoticOre, 109);
  assert.equal(validate({ ...fresh(), view: "lunar" }).view, "site");
});

test("offline catchup and the live clock award the same ore once", () => {
  const save = fresh();
  save.program.lunar = stalledColony();
  setLunarStandby(save.program.lunar, "refuel", true);
  save.program.lastRealTimestampMs = 1000;
  const live = structuredClone(save.program.lunar);
  tickLunarColony(live, 3600);
  const offline = applyOfflineProgress(save.program, 3_601_000);
  assert.deepEqual(offline.state.lunar, live);
  assert.deepEqual(applyOfflineProgress(offline.state, 3_601_000).state.lunar, live);
});

test("bulk collection preserves overflow and fractions and awards research only once", () => {
  const c = stalledColony();
  Object.assign(c, {exoticOre:798,waterIce:1000,propellant:1199});
  c.hoppers = {ore:10.5,ice:5.5,propellant:7,research:3.75};
  assert.equal(collectAllLunar(c).researchGained,3);
  assert.deepEqual(c.hoppers,{ore:8.5,ice:5.5,propellant:6,research:.75});
  assert.deepEqual(collectAllLunar(c),{text:"",researchGained:0});
});

test("displayed rates respect power recovery, storage and ice supply",()=>{
  const c = stalledColony();
  assert.equal(lunarProduction(c).ore.hourly,0);
  setLunarStandby(c,"refuel",true);
  assert.equal(lunarProduction(c).ore.hourly,60);
  c.hoppers.ore=180;
  assert.equal(lunarProduction(c).ore.hourly,0);
  c.buildings.find(b=>b.kind==="solar").level=2;
  c.buildings.push({kind:"isru",level:1});
  assert.equal(lunarProduction(c).propellant.hourly,120);
  c.waterIce=0;
  assert.equal(lunarProduction(c).propellant.hourly,0);
});

import {dispatchRover,roverCache} from "../src/program/lunar.ts";
test("rover kits sustain the starter route in 62 minutes with ordinary mining",()=>{
  const s=fresh(), c=s.program.lunar;
  unlockLunarColony(c);
  assert.ok(dispatchRover(c,"hub"));
  assert.equal(buildOrUpgradeLunar(c,"extractor"),"");
  let minutes=0;
  for(const kind of ["hub","solar","habitat","isru","refuel"]){
    const kit=roverCache(c,kind);
    assert.equal(dispatchRover(c,kind),"");
    assert.ok(dispatchRover(c,kind));
    const original=lunarUpgradePreview(c,kind).cost;
    tickLunarColony(c,kit.minutes*60-1);
    assert.deepEqual(lunarUpgradePreview(c,kind).cost,original);
    s.program.lastRealTimestampMs=1000;
    const offline=applyOfflineProgress(validate(s).program,2000).state.lunar;
    tickLunarColony(c,1);
    assert.deepEqual(offline.rover,c.rover);
    assert.equal(c.rover.left,0);
    collectAllLunar(c);
    assert.equal(buildOrUpgradeLunar(c,kind),"");
    assert.ok(dispatchRover(c,kind));
    minutes+=kit.minutes;
    assert.ok(lunarPowerBalance(c).net>=0);
  }
  assert.equal(minutes,62);
  assert.equal(lunarLaunchIssue(c),"");
  assert.ok(c.propellant>=20);
});
test("building early retires a rover kit and invalid timers cannot be loaded",()=>{
  const s=fresh(),c=s.program.lunar;
  unlockLunarColony(c);buildOrUpgradeLunar(c,"extractor");
  dispatchRover(c,"hub");
  c.exoticOre=200;c.waterIce=200;
  const invalid=structuredClone(s);invalid.program.lunar.rover.left=-1;
  assert.throws(()=>validate(invalid));
  assert.equal(buildOrUpgradeLunar(c,"hub"),"");
  assert.equal(c.exoticOre,20);
  assert.equal(c.rover,undefined);
});
