import { expect, test } from "@playwright/test";
import { fresh } from "../src/persistence/save.ts";
import { unlockLunarColony } from "../src/program/lunar.ts";

async function seed(page, configure) {
  const save = fresh();
  save.tutorial.status = "off";
  configure(save);
  await page.addInitScript(data => {
    const key = "apogee-v1:" + new URL(".", location.href).pathname;
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(data));
  }, save);
  await page.goto("./");
}

function liveSave(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem("apogee-v1:" + new URL(".", location.href).pathname)));
}

test("lunar mining recovers, survives a base visit, and keeps running with a paused flight", async ({ page }) => {
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.clock.install();
  await seed(page, save => {
    const c = save.program.lunar;
    unlockLunarColony(c);
    c.buildings = [
      { kind: "hub", level: 1 }, { kind: "solar", level: 1 },
      { kind: "extractor", level: 1 }, { kind: "refuel", level: 1 },
    ];
    Object.assign(c, { exoticOre: 109, waterIce: 233 });
    save.flight.status = "flying";
  });
  const button = (name, root = page) => root.getByRole("button", { name, exact: true });
  await button("Switch base · Earth").click();
  const bases = page.getByRole("dialog", { name: "Bases" });
  await expect(bases.getByText("Power deficit")).toBeVisible();
  await bases.getByRole("button", { name: /Moon/ }).click();
  await expect(page.getByRole("img", { name: "Isometric Moon base" })).toBeVisible();
  await expect(button("Power balance -1")).toBeVisible();
  await button("Build").click();
  await page.getByRole("button", { name: /Lunar Solar Array/ }).click();
  await expect(page.getByText("Requires Hub Lv 2 · 11 more ore")).toBeVisible();
  await button("Close lunar facility").click();
  await button("Pause pad · +8 power").click();
  await expect(button("Power balance +7")).toBeVisible();

  const flightTime = (await liveSave(page)).flight.t;
  await expect.poll(async () => {
    await page.clock.runFor(1600);
    return (await liveSave(page)).program.lunar.hoppers.ore;
  }, { timeout: 8000 }).toBeGreaterThan(0.03);
  const afterProduction = await liveSave(page);
  expect(afterProduction.flight.t).toBe(flightTime);
  await button("Switch base · Moon").click();
  await bases.getByRole("button", { name: /^Earth/ }).click();
  await expect(page.getByRole("main", { name: "Earth launch site" })).toBeVisible();
  await expect(button("More")).toBeVisible();
  await expect(button("Store")).toHaveCount(0);
  await button("Switch base · Earth").click();
  await bases.getByRole("button", { name: /^Moon/ }).click();
  await page.reload();
  await expect(button("Power balance +7")).toBeVisible();

  async function offlineMinutes(minutes) {
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, value: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    const now = await page.evaluate(() => Date.now());
    await page.clock.setSystemTime(now + minutes * 60_000);
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, value: false });
      document.dispatchEvent(new Event("visibilitychange"));
    });
  }
  await offlineMinutes(71);
  const collect = page.locator('[data-collect-kind="extractor"]');
  await expect(collect).toBeVisible();
  const position = await collect.boundingBox();
  await page.mouse.click(position.x + position.width / 2, position.y + position.height / 2);
  expect((await liveSave(page)).program.lunar.exoticOre).toBe(180);
  await button("Build").click();
  await page.getByRole("button", { name: /Colony Hub/ }).click();
  await button("Upgrade").click();
  await expect(button("Power balance +1")).toBeVisible();
  await button("Close lunar facility").click();
  await offlineMinutes(120);
  await button("Build").click();
  await page.getByRole("button", { name: /Regolith & Ice Extractor/ }).click();
  await page.getByRole("button", { name: /^Collect 120 Ore/ }).click();
  await button("Build").click();
  await page.getByRole("button", { name: /Lunar Solar Array/ }).click();
  await button("Upgrade").click();
  await expect(button("Power balance +41")).toBeVisible();
  await button("Moon Pad").click();
  await button("Power on").click();
  await expect(button("Power balance +33")).toBeVisible();
  await button("Close lunar facility").click();

  await button("Launch").click();
  await expect(page.getByRole("dialog", { name: "Replace flight?" })).toBeVisible();
  await button("Cancel").click();
  expect((await liveSave(page)).flight.t).toBe(flightTime);
  expect((await liveSave(page)).flight.status).toBe("flying");
  await button("Launch").click();
  await button("Launch from Moon").click();
  const launched = await liveSave(page);
  expect(launched.view).toBe("flight");
  expect(launched.flight.body).toBe("moon");
  expect(launched.flight.launchOrigin).toBe("moon");
  expect(errors).toEqual([]);
});

test("Moon facility placement, cancellation and moving preserve the local wallet", async ({ page }) => {
  await seed(page, save => {
    unlockLunarColony(save.program.lunar);
    save.view = "lunar";
  });
  const button = name => page.getByRole("button", { name, exact: true });
  await button("Build").click();
  await page.getByRole("button", { name: /Regolith & Ice Extractor/ }).click();
  await button("Place facility").click();
  await button("Cancel").click();
  expect((await liveSave(page)).program.lunar.exoticOre).toBe(80);
  await button("Build").click();
  await page.getByRole("button", { name: /Regolith & Ice Extractor/ }).click();
  await button("Place facility").click();
  await button("Confirm placement").click();
  expect((await liveSave(page)).program.lunar.exoticOre).toBe(30);
  await button("Move facility").click();
  await page.getByRole("region", { name: "Choose lunar tile" }).press("ArrowRight");
  await button("Confirm placement").click();
  const save = (await liveSave(page)).program.lunar;
  expect(save.buildings.find(b => b.kind === "extractor").tile).toEqual({ x: 2, y: 3 });
  expect(save.exoticOre).toBe(30);
  await page.reload();
  await expect(page.getByRole("img", { name: "Isometric Moon base" })).toBeVisible();
});

test("the first lunar touchdown offers a direct visit to the starter outpost", async ({ page }) => {
  const { MOON_R } = await import("../src/sim/flight.ts");
  await seed(page, save => {
    save.view = "flight";
    Object.assign(save.flight, {
      status: "flying", body: "moon", moonVisited: true,
      x: MOON_R + 1, vx: -1, throttle: 0, legsDeployed: true,
    });
  });
  await page.getByRole("button", { name: "Resume", exact: true }).click();
  await page.getByRole("button", { name: "Moon outpost · Visit base" }).click();
  const save = await liveSave(page);
  expect(save.program.lunar.unlocked).toBe(true);
  expect(save.program.lunar.buildings.map(b => b.kind)).toEqual(["hub", "solar"]);
  await expect(page.getByRole("button", { name: "Switch base · Moon" })).toBeVisible();
});

test("production, bulk collection, grid inspection and standby survive reload",async ({page})=>{
  await seed(page,save=>{
    save.view="lunar";
    const c=save.program.lunar;
    unlockLunarColony(c);
    c.buildings=[{kind:"hub",level:2},{kind:"solar",level:2},{kind:"extractor",level:1},{kind:"science",level:1}];
    c.hoppers={ore:7,ice:5,propellant:0,research:4};
  });
  const button=name=>page.getByRole("button",{name,exact:true});
  await button("Water Ice production").click();
  const panel=page.getByRole("dialog",{name:"Lunar production"});
  await expect(panel).toContainText("+80/h");
  await expect(panel).toContainText("Full in");
  await panel.getByRole("button",{name:"Collect all"}).click();
  await expect(button("Collect all")).toBeDisabled();
  await button("Power balance +26").click();
  await button("Pause Lunar Science Outpost").click();
  await button("Show power overlay").click();
  const badge=page.locator(".grid-reading").filter({hasText:"Off"});
  const rect=await badge.boundingBox();
  await page.mouse.click(rect.x+rect.width/2,rect.y+rect.height/2);
  await expect(button("Power on")).toBeVisible();
  await page.reload();
  await expect(button("Power balance +41")).toBeVisible();
  const p=(await liveSave(page)).program;
  expect(p.research).toBe(4);
  expect(p.lunar.exoticOre).toBe(87);
  expect(p.lunar.waterIce).toBe(65);
});

test("build a habitat, post a pilot and release them after reloading",async({page})=>{
  await seed(page,s=>{
    s.view="lunar";
    const c=s.program.lunar;
    unlockLunarColony(c);
    c.buildings=[{kind:"hub",level:2},{kind:"solar",level:2},{kind:"extractor",level:1}];
    Object.assign(c,{exoticOre:700,waterIce:600});
  });
  const tap=name=>page.getByRole("button",{name,exact:true}).click();
  await tap("Colony progress and crew");
  await page.locator(".tier-goal").filter({hasText:"Habitat"}).click();
  await tap("Place facility");
  await tap("Confirm placement");
  await expect(page.locator('[data-expansion="habitat"]')).toBeVisible();
  await tap("Close lunar facility");
  await tap("Colony progress and crew");
  await tap("Lunar crew");
  await tap("Assign +5%");
  await expect(page.locator(".colony-banner")).toContainText("1/1");
  await page.reload();
  await expect(page.getByLabel("Exotic Ore production")).toContainText("+63/h");
  await tap("Colony progress and crew");
  await tap("Lunar crew");
  await page.getByRole("button",{name:/Release/}).click();
  await tap("Close dialog");
  await expect(page.getByLabel("Exotic Ore production")).toContainText("+60/h");
});

test("rover trip stays assigned through reload and discounts the Hub",async({page})=>{
  await seed(page,s=>{
    s.view="lunar";const c=s.program.lunar;unlockLunarColony(c);
    c.buildings.push({kind:"extractor",level:1});c.exoticOre=30;
  });
  const tap=name=>page.getByRole("button",{name,exact:true}).click();
  const open=async()=>{await tap("Build");await tap("Inspect suggested facility")};
  await open();await tap("Send rover · 8 min");
  await page.reload();await open();
  await expect(page.getByLabel("Rover trip")).toBeVisible();
  await page.evaluate(()=>window.dispatchEvent(new Event("pagehide")));
  await page.clock.setFixedTime(new Date(await page.evaluate(()=>Date.now()+490000)));
  await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByText(/Cargo applied/)).toBeVisible();
  await tap("Collect mined supplies");await tap("Upgrade");
  await expect(page.locator(".moon-inspector")).toContainText("Lv 2/4");
});
