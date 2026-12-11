import { expect, test } from "@playwright/test";
import { fresh } from "../src/persistence/save.ts";

test("a fourth resource digit leaves the HUD stationary and all facility rows fit", async ({ page }) => {
  const save = fresh();
  Object.assign(save.program, { credits: 999, propellant: 599, collectors: { credits: 1, propellant: 1 } });
  await page.addInitScript((snapshot) => {
    const scope = new URL(".", location.href).pathname;
    localStorage.setItem("apogee-v1:" + scope, JSON.stringify(snapshot));
  }, save);
  await page.goto("./");
  await expect(page.getByRole("button", { name: "Contracts" })).toBeEnabled();
  const island = page.locator(".earth-canvas canvas");
  await expect(island).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const box = await island.boundingBox();
  const scale = Math.min(box.width / 455 * (box.height > box.width ? 1.22 : 1), box.height / 340, 2.35);
  const pills = page.locator(".res-pill");
  const bounds = () => pills.evaluateAll((els) => els.map(el => el.getBoundingClientRect().toJSON()));
  const before = await bounds();
  for (const [resource, x, y] of [["credits", 1, 3], ["propellant", 3, 2]]) {
    const badge = {
      x: box.width / 2 + (x - y) * 32 * scale,
      y: box.height * .49 + ((x + y) * 16 - 112 - 44) * scale,
    };
    // Asset decoding can finish after the HUD mounts. Retry until the badge responds.
    await expect(async () => {
      await island.click({ position: badge });
      await expect(page.locator(".res-pill." + resource + " strong")).toHaveText(resource === "credits" ? "1,000" : "600", { timeout: 350 });
    }).toPass();
    expect(await bounds()).toEqual(before);
  }
  await page.getByRole("button", { name: "Build", exact: true }).click();
  const rows = page.locator(".facilities-list button");
  await expect(rows).toHaveCount(10);
  const heights = await rows.evaluateAll(els => els.map(el => el.offsetHeight));
  expect(new Set(heights).size).toBe(1);
  const labelsFit = await rows.locator("strong, small, b").evaluateAll(els => els.every(el => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const lines = [...range.getClientRects()].filter(rect => rect.width > 0);
    return lines.length === 1 && el.scrollWidth <= el.clientWidth + 1;
  }));
  expect(labelsFit).toBe(true);
});

test("range dock, resource details and camera controls are accessible", async ({page}) => {
  await page.goto("./");
  const button = name => page.getByRole("button", {name,exact:true});
  const controls = page.getByRole("navigation", {name:"Range controls"}).getByRole("button");
  await expect(controls).toHaveCount(5);
  await page.evaluate(() => document.fonts.ready);
  expect(await controls.evaluateAll(nodes => nodes.every(n => n.offsetWidth >= 44 && n.offsetHeight >= 44 && n.scrollWidth <= n.clientWidth+1))).toBe(true);
  await button("Program resources").click();
  await expect(page.getByRole("dialog")).toContainText("Ready to collect");
  await button("Close dialog").click();
  await button("More").click();
  await button("Recenter").click();
  await button("Crew").click();
  await expect(page.getByRole("dialog", {name:"Crew Quarters"})).toBeVisible();
});

test("sponsored rocket is visible without scrolling in Preflight", async ({page}) => {
  await page.goto("./");
  const button = name => page.getByRole("button", {name,exact:true});
  await button("Let’s fly").click();
  await button("Contracts").click();
  await button("Accept Atmospheric Sounding").click();
  await expect(button("Fly Sponsored Rocket")).toBeInViewport({ratio:.99});
  await button("Fly Sponsored Rocket").click();
  await expect(button("Launch vehicle")).toBeEnabled();
});

test("resource sheet collects once and persists the balance", async ({page}) => {
  const save = fresh();
  save.tutorial.status = "off";
  save.program.collectors.credits = 18;
  await page.addInitScript(snapshot => {
    const key = "apogee-v1:" + new URL(".", location.href).pathname;
    if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(snapshot));
  },save);
  await page.goto("./");
  const open = page.getByRole("button", {name:"Program resources"});
  await open.click();
  const collect = page.getByRole("button", {name:"Collect credits"});
  await collect.click();
  const credits = page.locator(".res-pill.credits strong");
  await expect(credits).toHaveText(String(save.program.credits+18));
  await page.reload();
  await expect(credits).toHaveText(String(save.program.credits+18));
  await open.click();
  await expect(collect).toBeDisabled();
});
