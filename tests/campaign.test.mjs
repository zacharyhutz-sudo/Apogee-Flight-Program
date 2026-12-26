import test from "node:test";
import assert from "node:assert/strict";
import {fresh,validate} from "../src/persistence/save.ts";
import {recordCampaign,claimChapter,nextPlan,achieved} from "../src/program/campaign.ts";
import {prepare,payLaunch,settle,place,upgrade,completeFinishedUpgrades,prepareContractBlueprint,tickEconomy,getStorageCaps} from "../src/program/program.ts";
import {step,stage,toggleLegs,toggleChute,radius,MOON_R,MOON_MU,surfaceVelocity,stagesOf,mass,canWarp} from "../src/sim/flight.ts";
import {coast} from "../src/sim/coast.ts";
import {frontier} from "../src/program/expeditions.ts";
import { buildOrUpgradeLunar, dispatchRover, roverCache, collectAllLunar, lunarLaunchIssue } from "../src/program/lunar.ts";
import { flightPrompt } from "../src/app/miloFlight.ts";
import {travel} from "../src/program/stars.ts";

function launch(s,job) {
  const p=s.program, plan=nextPlan(p);
  assert.equal(plan.job,job,JSON.stringify(plan));
  const f=job==="sounding"?prepare(p,job):prepareContractBlueprint(p,job,plan.blueprint).flight;
  assert.ok(f);
  s.flight=f;
  assert.equal(payLaunch(p),"");
  f.status="flying";
  return f;
}

function fly(s,job){
  const p=s.program, f=launch(s,job);
  const turn=job==="orbit"?55:job==="lunar_flyby"?22:30;
  const tilt=job==="orbit"?95:job==="lunar_flyby"?50:48;
  for(let n=0;n<120000 && f.status==="flying"&&!f.completion;n++){
    if (!f.stage && f.fuel[0]<=0 && job!=="recovery") stage(f);
    if (job==="recovery"){
      if(f.t>=15) f.throttle=0;
      if(f.vx<0 && f.x-315000<9800 && !f.chuteDeployed) {
        f.throttle=f.vx < -145?1:0;
        if(f.x-315000<9300 && Math.abs(f.vx)<200) toggleChute(f);
      }
      if(f.vx<0&&!f.legsDeployed)toggleLegs(f);
    } else if(f.body==="moon"){
      if(!f.legsDeployed) toggleLegs(f);
      const alt=radius(f)-MOON_R, {vr,vt}=surfaceVelocity(f);
      const thrust=stagesOf(f)[f.stage].thrust/mass(f);
      const target=-Math.max(6,Math.sqrt(7*alt));
      const up=Math.max(0,MOON_MU/radius(f)**2+1.5*(target-vr));
      const side=-vt*.3;
      f.pitch=Math.atan2(side,up)*180/Math.PI;
      f.throttle=Math.min(1,Math.hypot(up,side)/thrust);
    } else if(job==="orbit"||job.startsWith("lunar")){
      f.pitch=Math.min(tilt,Math.max(0,f.t-turn)*68);
      if(f.t>=(job==="lunar_flyby"?127:177)) f.throttle=0;
    }
    if(f.body==="earth" && canWarp(f))coast(f,1);
    else step(f);
    settle(p,f);
  }
  assert.ok(f.completion,JSON.stringify([job,f.body,f.status,f.t,f.crashReason,f.fuel,f.maxAlt]));
  recordCampaign(p);
  return f.completion;
}

function start(){
  const s=fresh();fly(s,"sounding");
  assert.equal(place(s.program,"foundry",3,1),"");
  return s;
}

test("an uncrewed campaign flies from a fresh save without idle income and builds a working lunar port",()=>{
  let s=start();
  assert.ok(claimChapter(s.program,0));
  fly(s,"hop");
  assert.equal(nextPlan(s.program).blueprint,"bp_sparrow");
  fly(s,"recovery");
  assert.ok(claimChapter(s.program,1));
  assert.equal(fly(s,"orbit").credits,2800);
  assert.ok(claimChapter(s.program,2));
  tickEconomy(s.program,1);
  s=validate(JSON.parse(JSON.stringify(s)));
  assert.equal(claimChapter(s.program,1),false);
  const p=s.program;
  assert.ok(p.credits>getStorageCaps(p).credits);
  for(const k of ["bank","command"]){
    assert.equal(nextPlan(p).action,k);
    const b=p.buildings.find(b=>b.kind===k);
    assert.equal(upgrade(p,k,b),"");
    completeFinishedUpgrades(p,b.upgradingUntilMs+1);
  }
  fly(s,"lunar_flyby");
  fly(s,"lunar_colony");
  assert.equal(p.lunar.unlocked,true);
  assert.deepEqual(validate(s).program.campaign.earned,[0,1,2,3]);
  assert.equal(nextPlan(p).action,"moon");
  const c=p.lunar;
  assert.equal(buildOrUpgradeLunar(c,"extractor"),"");
  for (const k of ["hub","solar","habitat","isru","refuel"]) {
    const kit=roverCache(c,k);
    assert.equal(dispatchRover(c,k),"");
    tickEconomy(p,kit.minutes*60);
    collectAllLunar(c);
    assert.equal(buildOrUpgradeLunar(c,k),"");
  }
  assert.equal(lunarLaunchIssue(c),"");
  assert.equal(nextPlan(p).action,"routes");
  assert.deepEqual(validate(s).program.campaign.earned,[0,1,2,3,4]);
});

test("a crash refunds a first flight only once across reloads",()=>{
  const s=start(),f=launch(s,"hop");
  f.status="lost";
  settle(s.program,f);
  assert.equal(s.program.retryPaid,true);
  const restored=validate(s);
  settle(restored.program,restored.flight);
  assert.equal(restored.program.credits,700);
  assert.equal(restored.program.propellant,500);
  assert.equal(restored.program.completed.hop,0);
  launch(restored,"hop");
});

test("an empty treasury can recover immediately from a sponsored repeat",()=>{
  const s=start(),p=s.program;
  p.credits=p.propellant=0;
  fly(s,"sounding");
  assert.equal(p.credits,670);
  assert.equal(p.propellant,440);
  assert.equal(nextPlan(p).job,"hop");
});

test("old campaigns acquire starter craft once without replacing player designs",()=>{
  const s=fresh(),p=s.program;
  delete p.campaign;
  p.blueprints=p.blueprints.slice(0,2);
  p.blueprints[0].name="Custom";
  p.completed.orbit=1;
  const a=validate(s);
  assert.equal(a.program.blueprints.length,4);
  assert.equal(a.program.blueprints[0].name,"Custom");
  assert.deepEqual(a.program.campaign.earned,[2]);
  a.program.blueprints.pop();
  assert.equal(validate(a).program.blueprints.length,3);
  a.program.campaign.claimed=[2,2];
  assert.throws(()=>validate(a));
});

test("launch, arrival and sustained biospheres are distinct achievements",()=>{
  const p=fresh().program;
  p.frontier=frontier();
  const left=travel(-1,0,42);
  const n=p.frontier.stars={seed:42,sites:[{flight:{from:-1,kit:"foundry",left:left+1}}]};
  assert.equal(achieved(p)[8],false);
  n.sites[0].flight.left=left;
  assert.equal(achieved(p)[8],true);
  n.sites[0]={base:{ecosystem:{streak:3}}};
  recordCampaign(p);
  n.sites[0].base.ecosystem.streak=0;
  assert.equal(claimChapter(p,9),true);
  assert.equal(claimChapter(p,9),false);
});

test("Milo switches to braking and chute cues and respects mute",()=>{
  const s=start();
  fly(s,"hop");
  const f=launch(s,"recovery");
  s.tutorial.status="complete";
  f.x=323000; f.vx=-260;
  assert.match(flightPrompt(s,false).text,/Brake upright/);
  f.vx=-165;
  assert.match(flightPrompt(s,false).text,/Open the chute/);
  s.program.campaign.quiet=true;
  assert.equal(flightPrompt(s,false),null);
  assert.equal(validate(s).program.campaign.quiet,true);
});

test("First Stable Orbit can refuel at Kepler without duplicating the campaign payout",async()=>{
  const {command,stock}=await import("../src/sim/navigation.ts");
  let s=start();
  claimChapter(s.program,0);
  fly(s,"hop"); fly(s,"recovery"); claimChapter(s.program,1);
  fly(s,"orbit");
  delete s.flight.completion;
  s.view="flight";
  const go=input=>{
    const result=command(s.program,s.flight,input);
    assert.ok(result.log,result.error);
    assert.equal(settle(s.program,s.flight),"");
  };
  const credits=s.program.credits;
  go({kind:"meet",laps:6});
  for (const input of ["down","down","fast","fast","fast","fast","slow","slow","dock"]) go(input);
  s=validate(s);
  const p=s.program, f=s.flight;
  const kg=f.fuel[1], stored=stock(p,f);
  go("fill");
  assert.ok(Math.abs(p.stationFuel+f.fuel[1]-stored-kg)<1e-6);
  assert.equal(f.fuel[1],stagesOf(f)[1].fuel);
  assert.equal(p.credits,credits);
  const propellant=p.propellant;
  p.propellant=99;
  assert.ok(command(p,f,"supply").error);
  p.propellant=Math.max(100,propellant);
  const balance=p.propellant;
  const previous=p.stationFuel;
  go("supply");
  assert.equal(p.propellant,balance-100);
  assert.equal(p.stationFuel,previous+1000);
  assert.equal(validate(s).program.stationFuel,p.stationFuel);
  go("leave");
  assert.equal(p.completed.orbit,1);
  prepare(p,"practice");
  assert.equal(p.stationFuel,previous+1000);
});

test("Pioneer Orbital stays berthed through the next lunar mission with its blueprint and propellant",async()=>{
  const {fleetOrder}=await import("../src/program/fleet.ts");
  const {rendezvous}=await import("./helpers/meridian.mjs");
  let s=start();
  claimChapter(s.program,0);
  fly(s,"hop");fly(s,"recovery");claimChapter(s.program,1);
  fly(s,"orbit");claimChapter(s.program,2);
  delete s.flight.completion;
  s.view="flight";
  rendezvous(s);
  const act=order=>{
    const result=fleetOrder(s,order);
    assert.ok(result.log,result.error);
  };
  act({kind:"build",part:"core"});
  act({kind:"supply"});
  const original=structuredClone(s.flight);
  act({kind:"park"});
  s=validate(s);
  const p=s.program;
  for (const k of ["bank","command"]){
    const b=p.buildings.find(b=>b.kind===k);
    assert.equal(upgrade(p,k,b),"");
    completeFinishedUpgrades(p,b.upgradingUntilMs+1);
  }
  fly(s,"lunar_flyby");
  assert.ok(fleetOrder(s,{kind:"resume",id:1}).error);
  fly(s,"lunar_colony");
  delete s.flight.completion;
  s.view="site";
  s=validate(s);
  assert.ok(s.program.lunar.unlocked);
  act({kind:"resume",id:1});
  s=validate(s);
  assert.deepEqual(s.flight.customStages,original.customStages);
  assert.deepEqual(s.flight.blueprintParts,original.blueprintParts);
  assert.deepEqual(s.flight.fuel,original.fuel);
  assert.ok(s.program.lunar.unlocked);
  assert.equal(settle(s.program,s.flight),"");
});
