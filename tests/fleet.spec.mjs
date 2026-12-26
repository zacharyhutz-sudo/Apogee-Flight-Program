import {test,expect} from "@playwright/test";
import {docked} from "./helpers/meridian.mjs";
import {fleetOrder} from "../src/program/fleet.ts";
import {command} from "../src/sim/navigation.ts";

async function launch(page,d){
  await page.addInitScript(s=>{
    const key="apogee-v1:"+new URL(".",location.href).pathname;
    if(!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(s));
  },d);
  await page.goto("./");
}
const read=page=>page.evaluate(()=>JSON.parse(localStorage.getItem("apogee-v1:"+new URL(".",location.href).pathname)));
const button=(page,name)=>page.getByRole("button",{name,exact:true});

test("construct and supply Meridian, park a ship, then resume after a reload",async({page})=>{
  const d=docked();
  await launch(page,d);
  const tap=name=>button(page,name).click();
  await tap("Fleet · Build Meridian");
  await tap("Build Docking hub");await tap("Build Solar wings");
  await tap("Survey");await tap("Deploy Survey 1 · 150 C");
  await tap("Ships");await tap("Give 500 kg");await tap("Park ship");
  await expect(button(page,"More")).toBeVisible();
  await page.reload();await tap("More");await tap("Fleet");
  await tap("Take command");
  await expect(page.getByText("Docked at Kepler",{exact:true})).toBeVisible();
  await tap("Fleet · Meridian Station");await tap("Ships");
  await expect(button(page,"Delivered")).toBeDisabled();
  const s=await read(page);
  expect(s.program.fleet.ships).toHaveLength(0);
  expect(s.program.fleet.sats).toHaveLength(1);
  expect(s.flight.fuel[1]).toBeCloseTo(d.flight.fuel[1]-500,6);
  expect(s.program.completed.orbit).toBe(1);
});

test("intercept Aurora, capture and recover its crew without repeating the award",async({page})=>{
  const d=docked();
  fleetOrder(d,{kind:"build",part:"core"});
  command(d.program,d.flight,"leave");
  await launch(page,d);
  const tap=name=>button(page,name).click();
  await tap("Orbital operations");await tap("SOS · Rescue Aurora at 115 km");
  await tap("Intercept rescue pod");
  for(let i=0;i<3;i++)await tap("Trim up");
  for(let i=0;i<4;i++)await tap("Fast · 20 m");
  await tap("Slow · 4 m");await tap("Slow · 4 m");await tap("Dock");
  await page.reload();
  await tap("Send crew home");
  await expect(page.getByRole("status").filter({hasText:"Aurora crew safe"})).toBeVisible();
  const s=await read(page);
  expect(s.program.fleet.rescued).toBe(true);
  expect(s.program.credits).toBe(d.program.credits+600);
  await page.reload();await tap("Orbital operations");
  await expect(page.getByText(/SOS · Rescue/)).toHaveCount(0);
});
