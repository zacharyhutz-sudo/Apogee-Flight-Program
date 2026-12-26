import {test,expect} from "@playwright/test";
import {fresh} from "../src/persistence/save.ts";
import {payLaunch,prepare,settle} from "../src/program/program.ts";
import {flyToOrbit} from "./helpers/manual-orbit.mjs";
import {trainer} from "../src/sim/navigation.ts";

async function start(page,data) {
  data.tutorial.status="off";
  await page.addInitScript(s=>{
    const key="apogee-v1:"+new URL(".",location.href).pathname;
    if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(s));
  },data);
  await page.goto("./");
}
const tap=(page,name)=>page.getByRole("button",{name,exact:true}).click();
const read=page=>page.evaluate(()=>JSON.parse(localStorage.getItem("apogee-v1:"+new URL(".",location.href).pathname)));

test("practice uses a separate trainer even with a parked mission",async({page})=>{
  const s=fresh();
  s.flight=trainer();
  s.flight.fuel[1]=998;
  await start(page,s);
  for (const name of ["More","Docking practice","Fly rendezvous","Trim down","Break off approach","Close dialog"]) await tap(page,name);
  const after=await read(page);
  expect(after.flight).toEqual(s.flight);
  expect(after.program.stationFuel).toBeUndefined();
});

test("an orbital contract carries through docking, reload, transfer and undocking",async({page})=>{
  const data=fresh(), p=data.program;
  Object.assign(p,{credits:4000,propellant:750,research:25});
  data.flight=prepare(p,"orbit");
  expect(payLaunch(p)).toBe("");
  flyToOrbit(data.flight,{afterStep:()=>settle(p,data.flight)});
  data.view="flight";
  await start(page,data);
  const press=name=>tap(page,name);
  await press("Rendezvous with Kepler");
  await press("Fly rendezvous");
  await press("Trim down");
  await page.reload();
  await expect(page.locator(".nav-data")).toContainText("Offset2 m");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeVisible();
  await press("Trim down");
  for(let i=0;i<4;i++)await press("Fast · 20 m");
  await expect(page.getByRole("button",{name:"Fast · 20 m"})).toBeDisabled();
  await press("Slow · 4 m");await press("Slow · 4 m");
  await press("Dock");
  await page.reload();
  await expect(page.getByText("Docked at Kepler",{exact:true})).toBeVisible();
  const before=await read(page);
  await page.getByRole("button",{name:/^Transfer /}).click();
  await expect(page.getByRole("button",{name:"Tank full"})).toBeDisabled();
  await page.reload();
  await press("Undock");
  const after=await read(page);
  expect(after.flight.approach).toBeUndefined();
  expect(after.program.stationFuel+after.flight.fuel[1]).toBeCloseTo(6000+before.flight.fuel[1],6);
  expect(after.program.completed.orbit).toBe(1);
  await expect(page.getByRole("button",{name:"Resume",exact:true})).toBeEnabled();
});

test("map plan executes an apsis burn and persists the coast",async({page})=>{
  const s=fresh(); s.view="map"; s.flight=trainer();
  await start(page,s);
  for(const name of ["Orbital operations","Maneuver","Execute burn","Apoapsis","Circularize","Execute burn"])
    await tap(page,name);
  await expect(page.getByRole("status").filter({hasText:"Circularization"})).toBeVisible();
  await page.reload();
  const flight=(await read(page)).flight;
  expect(flight.t).toBeGreaterThan(500);
  expect(flight.fuel[1]).toBeLessThan(1500);
  expect(flight.throttle).toBe(0);
});
