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
