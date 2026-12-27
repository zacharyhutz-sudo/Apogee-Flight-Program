import {test,expect} from "@playwright/test";
import {fresh} from "../src/persistence/save.ts";
import {unlockLunarColony} from "../src/program/lunar.ts";
import {frontier} from "../src/program/expeditions.ts";
async function start(page,init){
  const s=fresh();
  s.tutorial.status="off";
  unlockLunarColony(s.program.lunar);
  s.program.lunar.buildings=[{kind:"hub",level:2},{kind:"solar",level:2},{kind:"refuel",level:1},{kind:"isru",level:1}];
  Object.assign(s.program.lunar,{exoticOre:500,waterIce:500,propellant:200});
  init(s);
  await page.addInitScript(data=>{
    const key="apogee-v1:"+new URL(".",location.href).pathname;
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(data));
  },s);
  await page.goto("./");
}
const btn=(p,name)=>p.getByRole("button",{name,exact:true});

test("rover map, cargo, journal and surface modules survive reload",async({page})=>{
  await page.setViewportSize({width:320,height:568});
  await start(page,s=>{s.view="lunar"});
  const tap=name=>btn(page,name).click();
  await tap("Drive lunar rover");
  const vein=page.getByRole("button",{name:/Mineral vein/}).first();
  const preview=await vein.getAttribute("aria-label");
  await tap("Deploy rover");
  await expect(vein).toHaveAttribute("aria-label",preview);
  await vein.click();
  await page.getByRole("button",{name:/^Drive to /}).click();
  await tap("Collect sample");
  await page.reload();await tap("Drive lunar rover");
  await expect(page.locator(".traverse")).toContainText("Cargo 1/2");
  await page.getByRole("button",{name:/^Return to lander/}).click();
  await expect(page.locator(".traverse")).toContainText("+24 ore");
  await tap("Log");await expect(page.locator(".field-controls")).toContainText("Mineral vein");
  await tap("Drive");await tap("Drive East");await btn(page.locator(".traverse"),"Build").click();await tap("Cargo bay · 15 ore");
  await page.reload();await tap("Drive lunar rover");
  await expect(page.locator(".traverse")).toContainText("Cargo 0/4");
  expect(await page.locator("dialog").evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThan(2);
});

test("manually launch, resume a descent, touch down and drive on Mars",async({page})=>{
  await start(page,s=>{
    s.view="lunar";
    const f=s.program.frontier=frontier();
    Object.assign(f.mars,{surveyed:true,station:1});
    f.depot=240;
  });
  const tap=name=>btn(page,name).click();
  await tap("Expeditions");await tap("Mars");await tap("Fly Pathfinder to Mars");
  await tap("Plan manual transfer");
  await expect(btn(page,"Launch transfer · 120 fuel")).toBeDisabled();
  await page.getByLabel("Mars lead").fill("45");
  await tap("Launch transfer · 120 fuel");
  await expect(page.locator(".pathfinder")).toContainText("Manual · 3000 m/s");
  const epoch=await page.evaluate(()=>Date.now());
  await page.clock.setFixedTime(new Date(epoch));
  await page.evaluate(()=>window.dispatchEvent(new Event("pagehide")));
  await page.clock.setFixedTime(new Date(epoch+182000));
  await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
  await tap("Begin entry");await tap("Enter atmosphere");await tap("Pilot final descent");
  await tap("Fly 5s");await tap("3s");await tap("Fly 3s");
  await page.reload();await tap("Expeditions");await tap("Mars");await tap("Resume Pathfinder");
  await expect(page.locator(".readings")).toContainText("384.2 m");
  await tap("Full");await tap("Fly 5s");await tap("3s");await tap("Fly 3s");
  await tap("Glide");await tap("-2");await tap("5s");await tap("Fly 5s");
  await tap("1s");await expect(page.locator(".pilot")).toContainText("Safe touchdown forecast");
  await tap("Fly 1s");
  await expect(page.locator(".pathfinder")).toContainText("Pathfinder landed");
  await tap("Drive Mars rover");await tap("Deploy rover");await tap("Drive North");
  await expect(page.locator(".traverse")).toContainText("E4");
  await tap("Settlement");await tap("Build Solar field");
});

test("practice from a legacy Mars settlement keeps its crew, fuel and landing intact",async({page})=>{
  await start(page,s=>{
    s.view="lunar";
    const f=s.program.frontier=frontier();
    Object.assign(f.mars,{surveyed:true,station:1,pathfinder:{stage:"surface",remaining:0,fast:false,speed:62,heat:80,angle:12,impact:2,
      ore:120,water:120,time:0,array:true,drill:true,habitat:true,crew:true}});
  });
  const tap=name=>btn(page,name).click();
  await tap("Expeditions");await tap("Visit Mars settlement");await tap("Practice Pathfinder flight");
  await page.getByLabel("Mars lead").fill("45");await tap("Simulate transfer");
  for(let i=0;i<3;i++)await tap("Fly 5s");
  await expect(page.locator(".pathfinder")).toContainText("Hard impact");
  await tap("Retry descent");await tap("Practice · Return to transfer");await tap("Exit practice");
  await page.reload();await tap("Expeditions");await tap("Visit Mars settlement");
  await expect(page.locator(".pathfinder")).toContainText("4 settlers");
  await expect(page.locator(".pathfinder")).toContainText("Landing 2.0 m/s");
  await expect(page.locator(".exp-summary")).toContainText("0 depot fuel");
});
