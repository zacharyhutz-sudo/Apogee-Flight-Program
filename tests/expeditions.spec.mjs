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
test("fund a depot from Earth and dispatch a parallel lunar flight without retiring the pilot",async({page})=>{
  await start(page,s=>{
    Object.assign(s.flight,{status:"flying",t:20,x:s.flight.x+1300,vx:123,maxAlt:1300});
  });
  const tap=name=>btn(page,name).click();
  await tap("More");await tap("Expeditions");
  await tap("2");await tap("Dispatch Earth tanker");
  await expect(page.locator(".expeditions")).toContainText("2 trips");
  await tap("Plan survey");
  await expect(page.getByLabel("Expedition route")).toHaveValue("survey");
  await tap("Close dialog");await tap("Switch base · Earth");
  await page.getByRole("button",{name:/^Moon/}).click();
  await tap("Expeditions");
  await page.getByLabel("Expedition route").selectOption("survey");
  await tap("Dispatch Mars survey");
  await page.reload();await tap("Expeditions");await tap("Fleet");
  await expect(page.locator(".exp-summary")).toContainText("2/3 active");
  const save=await page.evaluate(()=>JSON.parse(localStorage.getItem("apogee-v1:/apogee/")));
  expect(save.program.propellant).toBe(240);
  expect(save.flight.t).toBe(20);
  expect(save.flight.status).toBe("flying");
});
test("build a station with delivered materials and retain it after reload",async({page})=>{
  await start(page,s=>{
    s.view="lunar";s.program.frontier=frontier();
    Object.assign(s.program.frontier.mars,{surveyed:true,ore:120,ice:60});
    s.program.frontier.deliveries=2;
  });
  const tap=name=>btn(page,name).click();
  await tap("Expeditions");await tap("Mars");await tap("Build for 120 ore + 60 ice");
  await expect(page.locator(".expeditions")).toContainText("Survey station online");
  await page.reload();await tap("Expeditions");await tap("Mars");
  await expect(page.locator(".expeditions")).toContainText("Ice observatory");
  await expect(page.locator(".expeditions")).toContainText("Ore 0/180");
  expect(await page.locator("dialog").evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThan(2);
});

test("Pathfinder saves an entry checkpoint and lands on Mars",async({page})=>{
  await start(page,s=>{
    s.view="lunar";
    const f=s.program.frontier=frontier();
    Object.assign(f.mars,{surveyed:true,station:1});
    f.depot=240;
  });
  const tap=name=>btn(page,name).click();
  await tap("Expeditions");await tap("Mars");await tap("Fly Pathfinder to Mars");
  await tap("Express");await tap("Commit transfer");
  await expect(page.locator(".pathfinder")).toContainText("80 depot fuel");
  const data=await page.evaluate(()=>JSON.parse(localStorage.getItem("apogee-v1:/apogee/")));
  expect(data.program.frontier.mars.pathfinder.stage).toBe("cruise");
  await page.clock.install();
  async function away(ms){
    await page.evaluate(()=>window.dispatchEvent(new Event("pagehide")));
    await page.clock.fastForward(ms);
    await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
  }
  await away(33000);
  await tap("Begin entry");await tap("Enter atmosphere");
  await page.reload();await tap("Expeditions");await tap("Mars");await tap("Resume Pathfinder");
  const altitude=page.getByLabel("Ignition altitude");
  await altitude.fill("400");
  await tap("Execute landing burn");
  await expect(page.locator(".pathfinder")).toContainText("Pathfinder landed");
  await tap("Build Solar field");await tap("Build Ice drill");
  await expect(page.locator(".pathfinder")).toContainText("Sealed habitat");
  await away(150000);
  await tap("Build Sealed habitat");await tap("Bring settlers");
  await expect(page.locator(".pathfinder")).toContainText("4 settlers");
  await away(350000);
  await expect(page.locator(".pathfinder")).toContainText("Dust storm");
  await tap("Mars overview");
  await expect(page.locator(".expeditions")).toContainText("+36/h");
  expect(await page.locator("dialog").evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThan(2);
});

test("terraform an existing settlement and restore a mature forest after reload",async({page})=>{
  await start(page,s=>{
    s.view="lunar";
    const f=s.program.frontier=frontier();
    Object.assign(f.mars,{surveyed:true,station:1,pathfinder:{stage:"surface",remaining:0,fast:false,speed:62,heat:80,angle:12,impact:2,
      ore:120,water:120,time:0,array:true,drill:true,habitat:true,crew:true}});
  });
  const tap=name=>btn(page,name).click();
  const open=async()=>{await tap("Expeditions");await tap("Visit Mars settlement");await tap("Terraform")};
  await open();
  const epoch=await page.evaluate(()=>Date.now());
  await page.clock.setFixedTime(new Date(epoch));
  await tap("Double speed");
  for(let i=0;i<5;i++){
    await tap("Start project");
    await expect(page.getByLabel("Terraforming progress")).toBeVisible();
    await page.evaluate(()=>window.dispatchEvent(new Event("pagehide")));
    await page.clock.setFixedTime(new Date(epoch+600000*(i+1)));
    await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
  }
  await page.reload();await open();
  await expect(page.locator(".pathfinder")).toContainText("Utopia forest established");
  expect(await page.locator("dialog").evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThan(2);
  await tap("Mars overview");
  await expect(page.locator(".expeditions")).toContainText("+60/h");
});
