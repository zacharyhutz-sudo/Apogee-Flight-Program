import {test,expect} from "@playwright/test";
import {fresh} from "../src/persistence/save.ts";
import {R,MU} from "../src/sim/flight.ts";
const button=(page,name)=>page.getByRole("button",{name,exact:true});
async function start(page,change=()=>{}){
  const save=fresh();
  Object.assign(save.tutorial,{status:"off",workshop:"done",vabStep:"done"});
  change(save);
  await page.addInitScript(data=>{
    const key="apogee-v1:"+new URL(".",location.href).pathname;
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(data));
  },save);
  await page.goto("./");
}
test("preview, undo and redo the same tank",async({page})=>{
  await start(page,s=>s.view="workshop");
  const parts=page.locator("[data-part-uid]");
  await expect(parts).toHaveCount(6);
  await button(page,"Parts").click();
  await button(page,"Tanks").click();
  await button(page,"Add Small Cryo Tank").click();
  await expect(page.getByLabel("Quick add preview")).toContainText("TWR");
  await button(page,"Quick add").click();
  await expect(parts).toHaveCount(7);
  await button(page,"Undo edit").click();
  await expect(parts).toHaveCount(6);
  await button(page,"Redo edit").click();
  await expect(parts).toHaveCount(7);
});
test("filter contracts, cancel a countdown and keep the rocket on its pad",async({page})=>{
  await start(page);
  const tap=async name=>button(page,name).click();
  await tap("More");await tap("Countdown off");await tap("Close dialog");
  await tap("Contracts");await tap("Completed");
  await expect(page.locator(".contract")).toHaveCount(0);
  await tap("Open");await tap("Accept Atmospheric Sounding");await tap("Fly Sponsored Rocket");
  await tap("Launch vehicle");await tap("Cancel launch");
  await expect(button(page,"Launch vehicle")).toBeEnabled();
  await tap("Launch vehicle");
  await expect(page.getByLabel("Attitude indicator")).toBeVisible();
});
test("review duty bonus before assigning a pilot",async({page})=>{
  await start(page);
  await button(page,"Crew").click();
  await button(page,"Foundry").click();
  await expect(page.locator(".duty-preview")).toContainText("%");
  await button(page,"Cancel").click();
  await expect(button(page,"Foundry")).toHaveAttribute("aria-pressed","false");
  await button(page,"Foundry").click();
  await page.locator(".duty-preview .primary").click();
  await expect(button(page,"Foundry")).toHaveAttribute("aria-pressed","true");
});
test("preview a burn and pause at apoapsis",async({page})=>{
  await start(page,s=>{
    const r=R+95000,a=R+75000;
    s.view="map";
    Object.assign(s.flight,{x:r,y:0,vx:3,vy:Math.sqrt(MU*(2/r-1/a)),status:"flying",t:230,maxAlt:95000,throttle:0});
  });
  await button(page,"Time warp").click();
  await page.locator(".orbit-tools summary").click();
  await page.getByLabel("Preview velocity change").press("End");
  await expect(page.locator(".burn-preview")).toContainText("300 m/s");
  await button(page,"Close").click();
  await button(page,"Resume").click();
  await button(page,"Time warp").click();
  await page.locator(".apsides button").first().click();
  await expect(page.getByText("Apoapsis reached.",{exact:false})).toBeVisible({timeout:8000});
  await expect(button(page,"Resume")).toBeVisible();
});
test("academy drills can be completed without launching",async({page})=>{
  await start(page);
  await button(page,"More").click();
  await button(page,"Flight academy").click();
  const next=button(page,"Next exercise");
  await expect(next).toBeDisabled();
  await page.getByLabel("Pitch angle").fill("45");
  await next.click();
  await page.getByLabel("Prograde burn").press("End");
  await next.click();
  await expect(page.locator(".academy output")).toHaveText("Chute tears");
  await page.getByLabel("Descent speed").fill("180");
  await expect(page.locator(".academy output")).toHaveText("Chute opens");
  await expect(page.locator(".academy header")).toContainText("3/3");
  expect(await page.locator(".academy").evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThan(2);
  await button(page,"Close dialog").click();
  await button(page,"More").click();
  await button(page,"Recorder").click();
  await expect(page.getByRole("dialog")).toContainText("first altitude profile");
});
test("review launch and latest readings after reloading a flight",async({page})=>{
  await start(page,s=>s.view="flight");
  await button(page,"Launch vehicle").click();
  await page.waitForTimeout(2400);
  await page.reload();
  await button(page,"Mission menu").click();
  await button(page,"Event log").click();
  const output=page.locator(".review output");
  await expect(output).toBeVisible();
  const latest=await output.textContent();
  await page.locator(".review").getByText("Launch",{exact:true}).click();
  await expect(output).toContainText("0 m · 0 m/s");
  await button(page,"Latest").click();
  await expect(output).toHaveText(latest);
  expect(latest).not.toContain("0 m · 0 m/s");
});

test("Earth lighting survives a reload with motion reduced and construction active", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await start(page, save => {
    save.tutorial.hideInvite = true;
    save.program.buildings.find(b => b.kind === "bank").upgradingUntilMs = Date.now() + 90000;
  });
  const island = page.locator(".earth-canvas canvas");
  const lights = page.getByRole("group", { name: "Earth lighting" });
  await expect(island).toBeVisible();
  await button(page,"More").click();
  await expect(lights.getByRole("button", { name: "Auto" })).toHaveAttribute("aria-pressed","true");
  for (const mode of ["Day","Dusk","Night"]) {
    await lights.getByRole("button",{ name: mode }).click();
    await button(page,"Close dialog").click();
    await expect(island).toBeVisible();
    if (process.env.CHART_SCREEN) {
      await page.waitForTimeout(550);
      await page.screenshot({path: "/tmp/range"+page.viewportSize().width+mode+".png", scale:"css"});
    }
    if (mode !== "Night") await button(page,"More").click();
  }
  await page.reload();
  await button(page,"More").click();
  await expect(lights.getByRole("button",{name:"Night"})).toHaveAttribute("aria-pressed","true");
});
