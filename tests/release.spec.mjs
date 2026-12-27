import {test, expect} from "@playwright/test";
import {lateProgram} from "./late-program.mjs";
import {honors} from "../src/program/honors.ts";

const button=(page,name)=>page.getByRole("button",{name,exact:true});
const readSave=page=>page.evaluate(()=>JSON.parse(localStorage.getItem("apogee-v1:"+new URL(".",location.href).pathname)));

test("first contract is visible before scrolling on a short phone",async({page})=>{
  await page.setViewportSize({width:320,height:568});
  await page.goto("./");
  await button(page,"Let’s fly").click();
  await button(page,"Contracts").click();
  const first=button(page,"Accept Atmospheric Sounding");
  await expect(first).toBeInViewport({ratio:1});
  const dialog=page.getByRole("dialog");
  expect(await dialog.evaluate(d=>d.scrollTop)).toBe(0);
  await first.click();
  await expect(button(page,"Fly Sponsored Rocket")).toBeInViewport({ratio:1});
});

test("music decodes, the engine stops on pause and preferences survive reload",async({page})=>{
  await page.addInitScript(()=>{
    window.sounds=[];
    const proto=AudioBufferSourceNode.prototype;
    for(const method of ["start","stop"]) {
      const original=proto[method];
      proto[method]=function(...args) {
        if(this.loop)window.sounds.push([method,this.loopStart,Math.round(this.buffer.duration)]);
        return original.apply(this,args);
      };
    }
  });
  const tap=name=>button(page,name).click();
  await page.goto("./");
  await tap("Play music");
  await expect.poll(()=>page.evaluate(()=>window.sounds)).toContainEqual(["start",0,60]);
  await tap("More");
  await tap("Sound off");
  await tap("Reduce motion off");
  await page.getByLabel("Music volume").fill("27");
  await page.getByLabel("Effects volume").fill("61");
  await page.reload();
  await tap("More");
  await expect(page.getByLabel("Music volume")).toHaveValue("27");
  await expect(page.getByLabel("Effects volume")).toHaveValue("61");
  await expect(page.locator("html")).toHaveClass(/calm/);
  await tap("Music on");
  await tap("Close dialog");
  await tap("Let’s fly");
  await tap("Contracts");
  await tap("Accept Atmospheric Sounding");
  await tap("Fly Sponsored Rocket");
  await tap("Launch vehicle");
  await expect.poll(()=>page.evaluate(()=>window.sounds)).toContainEqual(["start",3,6]);
  await tap("Pause");
  await expect.poll(()=>page.evaluate(()=>window.sounds)).toContainEqual(["stop",3,6]);
  await tap("Resume");
  await expect.poll(()=>page.evaluate(()=>window.sounds.filter(([m,t])=>m==="start"&&t===3).length)).toBe(2);
});

test("claim a full constellation, reload and keep playing without a second finale",async({page})=>{
  const save=lateProgram(), list=honors(save.program);
  await page.addInitScript(s=>{
    const key="apogee-v1:"+new URL(".",location.href).pathname;
    if(!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(s));
  },save);
  const open=async()=>{
    await button(page,"Space Program").click();
    await page.getByRole("button",{name:/^Medals/}).click();
  };
  await page.goto("./");
  await open();
  const dialog=page.getByRole("dialog");
  expect(await dialog.evaluate(d=>d.scrollWidth-d.clientWidth)).toBeLessThanOrEqual(1);
  const finish=button(page,"Finish program · +500 RD");
  for(const medal of list) {
    await expect(finish).toHaveCount(0);
    await button(page,"Collect "+medal.title).click();
  }
  await finish.click();
  await expect(dialog).toContainText("A sky full of life");
  await page.reload();
  await open();
  await expect(dialog).toContainText("Final grant collected");
  await expect(finish).toHaveCount(0);
  const p=(await readSave(page)).program;
  expect(p.research).toBe(save.program.research+list.reduce((n,m)=>n+m.rd,500));
  expect(p.campaign.medals).toHaveLength(12);
  await button(page,"Close dialog").click();
  await button(page,"Contracts").click();
  await expect(dialog).toContainText("Atmospheric Sounding");
});

test("backgrounding between recorder ticks retains the last flight reading",async({page})=>{
  await page.goto("./");
  const tap=name=>button(page,name).click();
  await tap("Let’s fly");
  await tap("Contracts");
  await tap("Accept Atmospheric Sounding");
  await tap("Fly Sponsored Rocket");
  await tap("Launch vehicle");
  await expect(page.locator(".timer")).toBeVisible();
  await expect(page.getByRole("region",{name:"Flight telemetry"})).toContainText(/[1-9]\d*\s*m\/s/);
  // Pause background processing on the same event as a page being put away.
  await page.evaluate(()=>window.dispatchEvent(new Event("pagehide")));
  const s=await readSave(page);
  expect(s.flight.t).toBeGreaterThan(0);
  expect(s.trace[0][0]).toBe(0);
  expect(s.trace.at(-1)[0]).toBe(s.flight.t);
  await page.reload();
  await tap("Mission menu");
  await tap("Event log");
  await expect(page.locator(".review output")).toBeVisible();
});

test("offline startup restores a lunar drive, both clips and an earned medal",async({page,context})=>{
  const save=lateProgram();
  save.view="lunar";
  delete save.program.traverses.moon;
  delete save.program.frontier.stars.gardens;
  await page.addInitScript(s=>{
    const key="apogee-v1:"+new URL(".",location.href).pathname;
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(s));
  },save);
  const tap=name=>button(page,name).click();
  await page.goto("./");
  await tap("Drive lunar rover");
  await tap("Deploy rover");
  await tap("Drive East");
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await tap("Drive lunar rover");
  await expect(page.getByText(/F5 · Open ground/)).toBeVisible();
  await tap("Drive West");
  await expect(page.getByText(/E5 · Lander/)).toBeVisible();
  await tap("Close dialog");
  await tap("Colony progress and crew");
  await tap("Music off");
  const clips=await page.evaluate(async()=>{
    const context=new AudioContext();
    try {
      return await Promise.all(["first-light","ignition"].map(async name=>{
        const response=await fetch("./audio/"+name+".mp3");
        return Math.round((await context.decodeAudioData(await response.arrayBuffer())).duration);
      }));
    } finally {await context.close()}
  });
  expect(clips).toEqual([60,6]);
  await tap("Space Program");
  await page.getByRole("button",{name:/^Medals/}).click();
  await tap("Collect Three gardens");
  await page.reload();
  await tap("Colony progress and crew");
  const p=(await readSave(page)).program;
  expect(p.traverses.moon.pos).toBe(40);
  expect(p.campaign.medals).toEqual(["gardens"]);
  expect(p.research).toBe(save.program.research+150);
});
