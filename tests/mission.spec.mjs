import { test, expect } from "@playwright/test";
import { fresh } from "../src/persistence/save.ts";
import { prepare, payLaunch, settle, inspectContractBlueprint } from "../src/program/program.ts";
import { flyToOrbit } from "./helpers/manual-orbit.mjs";

const button = (page,name) => page.getByRole("button",{name,exact:true});
const saved = page => page.evaluate(()=>JSON.parse(localStorage.getItem("apogee-v1:"+new URL(".",location.href).pathname)));

async function start(page,s=fresh()){
  Object.assign(s.tutorial,{status:"off",workshop:"done",vabStep:"done"});
  await page.addInitScript(data=>{
    const key="apogee-v1:"+new URL(".",location.href).pathname;
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(data));
    const frame=window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame=cb=>frame(t=>cb(t*12));
  },s);
  await page.goto("./");
}

test("orbit payout funds timed base upgrades and expanded storage survives reload",async({page})=>{
  const s=fresh(),p=s.program;
  p.buildings.find(b=>b.kind==="bank").level=2;
  p.buildingLevels.bank=2;
  Object.assign(p,{credits:4000,propellant:750,research:25});
  s.flight=prepare(p,"orbit");
  expect(payLaunch(p)).toBe("");
  expect([p.credits,p.propellant]).toEqual([3500,0]);
  flyToOrbit(s.flight,{afterStep:()=>settle(p,s.flight)});
  s.view="flight";
  await start(page,s);
  await expect(page.getByRole("dialog",{name:"Mission complete"})).toContainText("First Stable Orbit");
  await button(page,"Return to base").click();
  await expect(page.locator(".credits strong")).toHaveText("6,300");
  let time=await page.evaluate(()=>Date.now());
  await page.clock.setFixedTime(new Date(time));
  for(const [name,min] of [["Mission Control",15],["Cryo Tank Farm",10]]){
    await button(page,"Build").click();
    await button(page,"Inspect "+name).click();
    await page.getByRole("button",{name:/^Upgrade ·/}).click();
    time+=(min*60+2)*1000;
    await page.clock.setFixedTime(new Date(time));
    await expect(page.locator(".inspector .lv-badge")).toContainText("Lv 2");
    await button(page,"Close inspector").click();
  }
  await page.reload();
  await expect(page.getByLabel("Program resources")).toContainText("2,200");
  const data=await saved(page);
  expect(data.version).toBe(7);
  expect(data.program.buildingLevels).toMatchObject({command:2,tanks:2});
  expect(data.program.completed.orbit).toBe(1);
});

test("free simulation launches without a fee or payout",async({page})=>{
  await start(page);
  await button(page,"Contracts").click();
  await page.getByRole("button",{name:/Free simulation ·/}).click();
  await button(page,"Launch vehicle").click();
  await expect.poll(async()=>(await saved(page)).flight.t).toBeGreaterThan(2);
  expect((await saved(page)).program).toMatchObject({credits:850,propellant:600,research:0,paid:false,rewarded:false});
});

test("range, flight and orbital map fit the screen and keep primary navigation usable",async({page})=>{
  await start(page);
  for(const name of ["Contracts","Launch vehicle","Flight view"]){
    const control=button(page,name);
    await expect(control).toBeVisible();
    const rect=await control.boundingBox();
    expect(Math.min(rect.width,rect.height)).toBeGreaterThanOrEqual(43.9);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThan(2);
    if(name==="Contracts"){
      await control.click();
      await page.getByRole("button",{name:/Free simulation ·/}).click();
      await expect(button(page,"Orbital map")).toBeVisible();
    }else if(name==="Launch vehicle")await button(page,"Orbital map").click();
  }
});

for(const heavy of [true,false])test("custom Sounding flight, reload and report · "+(heavy?"extra tank":"stock"),async({page})=>{
  const s=fresh(),p=s.program,bp=p.blueprints.find(b=>b.id==="bp_sounding_dart");
  if(heavy)bp.parts.splice(2,0,{uid:"extra-tank",partId:"tank_m",stage:0,symmetry:1});
  const vehicle=inspectContractBlueprint(p,"sounding",bp.id).vehicle;
  await start(page,s);
  const tap=name=>button(page,name).click();
  await tap("Contracts");await tap("Accept Atmospheric Sounding");
  await page.getByLabel("Select blueprint").selectOption(bp.id);
  await tap("Fly Atmospheric Sounding with Sounding Arrow");
  await page.reload();
  await tap("Launch vehicle");
  const launched=await saved(page);
  expect(launched.program.credits).toBe(850-vehicle.hardwareCost);
  expect(launched.program.propellant).toBe(600-vehicle.propellantCost);
  await expect(page.getByRole("dialog",{name:"Mission complete"})).toContainText("+150 propellant",{timeout:30000});
  await page.reload();await tap("Return to base");
  expect((await saved(page)).program).toMatchObject({credits:launched.program.credits+450,propellant:launched.program.propellant+150,research:5,completed:{sounding:1}});
  await tap("Contracts");await tap("Sounding report");
  const report=page.getByRole("dialog",{name:"Sounding report"});
  for(const text of ["Sounding Arrow","Reached","450 C + 5 RD",vehicle.hardwareCost+" C",vehicle.propellantCost+" Prop"])
    await expect(report).toContainText(text);
});
