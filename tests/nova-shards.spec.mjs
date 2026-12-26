import { expect, test } from "@playwright/test";
import { fresh } from "../src/persistence/save.ts";

test("store exchanges survive a reload and one boost finishes the new one-minute upgrade", async ({ page }) => {
  const save = fresh();
  save.tutorial.status = "off";
  save.program.research = 60;
  await page.addInitScript(save => {
    const key = "apogee-v1:" + new URL(".", location.href).pathname;
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(save));
  }, save);
  await page.route("https://fonts.googleapis.com/**", route => route.abort());
  const button = name => page.getByRole("button", { name, exact: true });
  await page.goto("./");
  await expect(page.getByLabel("Sandbox off")).toHaveText("0Shards");
  await button("More").click();
  await button("Store").click();
  await button("Enable sandbox").click();
  for (let i = 0; i < 5; i++) await button("Exchange 1 Nova Shard for 1000 credits").click();
  await button("Exchange 1 Nova Shard for 1000 propellant").click();
  await page.reload();
  await expect(page.locator(".credits strong")).toHaveText("5,850");
  await expect(page.locator(".propellant strong")).toHaveText("1,600");
  await button("Build").click();
  await button("Inspect Mission Control").click();
  await page.getByRole("button", {name: /^Upgrade ·/}).click();
  const boost = page.getByTitle("Spend 1 Nova Shard to speed up by 10 minutes");
  const deadline = () => page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem("apogee-v1:" + new URL(".", location.href).pathname)).program;
    return p.buildings.find(b => b.kind === "command").upgradingUntilMs;
  });
  const before = await deadline();
  expect(before).toBeGreaterThan(await page.evaluate(()=>Date.now()));
  await boost.click();
  expect(await deadline()).toBeUndefined();
  await expect(boost).toHaveCount(0);
  await expect(page.locator(".inspector .lv-badge")).toContainText("Lv 2");
  await expect(page.locator(".res-pill.nova strong")).toHaveText("∞");
});
