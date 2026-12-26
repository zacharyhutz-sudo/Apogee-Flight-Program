import {test,expect} from "@playwright/test";
import {fresh} from "../src/persistence/save.ts";

test("an old program claims once and prepares a safe recovery design",async({page})=>{
  const data=fresh(),p=data.program;
  p.blueprints=p.blueprints.slice(0,2);
  delete p.campaign;
  Object.assign(p.completed,{sounding:1,hop:1});
  Object.assign(p.milestones,{firstSounding:true,firstKarman:true});
  Object.assign(p,{credits:980,research:20,propellant:500});
  data.tutorial.status="complete";
  await page.addInitScript(s=>{
    const key="apogee-v1:"+new URL(".",location.href).pathname;
    if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(s));
  },data);
  const button=name=>page.getByRole("button",{name,exact:true});
  await page.goto("./");
  await button("Space Program").click();
  await button("Collect 5 RD").click();
  await expect(page.getByRole("dialog")).toContainText("Grant collected");
  await page.reload();
  await button("Space Program").click();
  await expect(button("Collect 5 RD")).toHaveCount(0);
  await expect(page.getByRole("dialog")).toContainText("Breaking the Sky");
  await button("Milo on").click();
  await expect(button("Milo off")).toBeVisible();
  await button("Prepare Suborbital Recovery").click();
  await expect(page.getByLabel("Select blueprint")).toHaveValue("bp_sparrow");
  await expect(button("Fly Suborbital Recovery with Sparrow Rescue")).toBeEnabled();
});
