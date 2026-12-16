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
  let epoch=await page.evaluate(()=>Date.now());
  await page.clock.setFixedTime(new Date(epoch));
  async function away(ms){
    await page.evaluate(()=>window.dispatchEvent(new Event("pagehide")));
    epoch+=ms;
    await page.clock.setFixedTime(new Date(epoch));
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

test("build Argo, mine both bodies, settle Callisto and export samples",async({page})=>{
  await start(page,s=>{
    s.view="lunar";
    const f=s.program.frontier=frontier();
    Object.assign(f.mars,{surveyed:true,station:1,pathfinder:{stage:"surface",remaining:0,fast:false,speed:62,heat:80,angle:12,impact:2,
      ore:120,water:120,time:0,array:true,drill:true,habitat:true,crew:true,climate:{completed:5,remaining:0,rapid:false}}});
  });
  const tap=name=>btn(page,name).click();
  let time=await page.evaluate(()=>Date.now());
  await page.clock.setFixedTime(new Date(time));
  async function away(seconds){
    await page.evaluate(()=>window.dispatchEvent(new Event("pagehide")));
    time+=seconds*1000;
    await page.clock.setFixedTime(new Date(time));
    await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
  }
  await tap("Expeditions");await tap("Outer system · Build Argo");await tap("Build Argo");
  await tap("Mine Psyche · 60s");
  await tap("Mars overview");await tap("Fleet");
  await expect(page.locator(".exp-summary")).toContainText("1/4 active");
  await tap("Mine Psyche");await away(61);
  await tap("Mine Ceres · 90s");await away(91);
  await tap("Fly to Callisto · 3 min");await away(820);
  await tap("Build · 40 metal + 10 ice");await tap("Build · 20 metal + 30 ice");await away(400);
  await tap("Build · 60 metal + 50 ice");await tap("Bring six settlers · 40 ice · 2 min");await away(121);
  await tap("Send samples · +24 RD");await away(121);
  await page.reload();await tap("Expeditions");await tap("Outer system · Callisto");
  await expect(page.locator(".outer")).toContainText("Independent colony");
  await tap("Collect 24/72 RD");
  expect(await page.locator("dialog").evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThan(2);
});

test("build a generation ship, restore its voyage, develop a colony and launch from it",async({page})=>{
  await start(page,s=>{
    s.view="lunar";
    const f=s.program.frontier=frontier();
    Object.assign(f.mars,{surveyed:true,station:1,pathfinder:{stage:"surface",remaining:0,fast:false,speed:62,heat:80,angle:12,impact:2,
      ore:120,water:120,time:0,array:true,drill:true,habitat:true,crew:true,climate:{completed:5,remaining:0,rapid:false}}});
    f.outer={metal:180,ice:180,landed:true,forge:true,well:true,dome:true,crew:true,data:0,trip:null};
  });
  const tap=name=>btn(page,name).click();
  let time=await page.evaluate(()=>Date.now());
  await page.clock.setFixedTime(new Date(time));
  async function away(seconds){
    await page.evaluate(()=>window.dispatchEvent(new Event("pagehide")));
    time+=seconds*1000;
    await page.clock.setFixedTime(new Date(time));
    await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
  }
  async function snap(name){
    const overlap=await page.locator(".star-chart").evaluateAll(nodes=>nodes.some(chart=>{
      const panel=document.querySelector(".stellar .exp-body").getBoundingClientRect();
      const map=chart.getBoundingClientRect();
      return map.right>panel.left+1 && map.bottom>panel.top+1;
    }));
    expect(overlap).toBe(false);
    if(process.env.CHART_SCREEN)await page.screenshot({path:"/tmp/"+name+page.viewportSize().width+".png"});
    expect(await page.locator("dialog").evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThan(2);
  }
  await tap("Expeditions");await tap("Stars");await snap("dock");
  const viewport=page.viewportSize();
  if(viewport.width===390)await page.setViewportSize({width:320,height:568});
  await tap("Build orbital shipyard");
  await tap("Select Neris");await tap("Send survey probe");await away(48);await tap("Neris c");
  await tap("Reservoir");
  await expect(btn(page,"Launch to Neris c")).toBeDisabled();
  await away(300);await snap("plan");
  if(viewport.width===390){await page.setViewportSize(viewport);await snap("plan")}
  await tap("Launch to Neris c");
  await away(95);await snap("cruise");
  await page.reload();await tap("Expeditions");await tap("Fleet");
  await page.getByRole("button",{name:/^Neris c · /}).click();
  await expect(page.getByLabel("Voyage progress")).toBeVisible();
  await tap("Network");
  await page.getByRole("button",{name:/Neris c · Arrival/}).click();
  await expect(page.getByLabel("Voyage progress")).toBeVisible();
  await away(2000);
  await snap("landed");
  for(let i=0;i<2;i++){
    await page.getByRole("button",{name:/^Start ·/}).click();
    await expect(page.getByLabel("Planet project")).toBeVisible();
    await away(1400);
  }
  await tap("Build · 100 metal + 60 ice");
  await away(2000);await snap("restored");
  await tap("Neris d");
  await expect(page.getByLabel("Launch shipyard")).toHaveValue("13");
  await tap("Launch to Neris d");await away(110);
  await tap("Network");await snap("network");
  await expect(page.locator(".stellar")).toContainText("2/6 settled");
  await page.getByRole("button",{name:/^Collect \d+ RD/}).click();
  await expect(btn(page,"Collect 0 RD")).toBeDisabled();
});

test("manage greenhouses, food trade and a growing colony across reload",async({page})=>{
  await start(page,s=>{
    s.view="lunar";
    const f=s.program.frontier=frontier();
    Object.assign(f.mars,{surveyed:true,station:1,pathfinder:{stage:"surface",remaining:0,fast:false,speed:62,heat:80,angle:12,impact:2,
      ore:120,water:120,time:0,array:true,drill:true,habitat:true,crew:true,climate:{completed:5,remaining:0,rapid:false}}});
    f.outer={metal:180,ice:180,landed:true,forge:true,well:true,dome:true,crew:true,data:0,trip:null};
    f.stars={seed:43,sites:Array(15).fill(null)};
    for(const i of [0,4])f.stars.sites[i]={base:{metal:120,ice:120,level:0,work:0,data:0,yard:false}};
  });
  const tap=name=>btn(page,name).click();
  const open=async()=>{
    await tap("Expeditions");await tap("Stars");await tap("Select Luma");
    await page.getByRole("button",{name:/Manage colony/}).click();
  };
  const snap=async name=>{
    if(process.env.CHART_SCREEN)await page.screenshot({path:"/tmp/"+name+page.viewportSize().width+".png"});
    expect(await page.locator("dialog").evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThan(2);
  };
  let time=await page.evaluate(()=>Date.now());await page.clock.setFixedTime(new Date(time));
  await open();await snap("farm");
  await tap("Pause growth");await tap("Resume growth");
  await tap("Build · 35 metal + 25 ice");
  await tap("Focus");await page.getByRole("button",{name:/^Farming/}).click();
  await snap("focus");
  await tap("Trade");await snap("trade");
  await expect(page.locator(".citizens")).toContainText("Destination · 36/100 food");
  await tap("Start route");
  await page.evaluate(()=>window.dispatchEvent(new Event("pagehide")));
  time+=245000;await page.clock.setFixedTime(new Date(time));
  await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.locator(".citizens")).toContainText("Total sent 16");
  await page.reload();await open();
  await expect(page.locator(".citizens")).toContainText("16/28 residents");
  await tap("Trade");await snap("sent");await tap("Stop route");
  await tap("Back to Luma b");await tap("Network");
  await expect(page.locator(".stellar")).toContainText("0 routes");
});

test("survey a new sector, compare worlds, inspect terrain and establish a distant colony",async({page})=>{
  await start(page,s=>{
    s.view="lunar";
    const f=s.program.frontier=frontier();
    Object.assign(f.mars,{surveyed:true,station:1,pathfinder:{stage:"surface",remaining:0,fast:false,speed:62,heat:80,angle:12,impact:2,
      ore:120,water:120,time:0,array:true,drill:true,habitat:true,crew:true,climate:{completed:5,remaining:0,rapid:false}}});
    f.outer={metal:180,ice:180,landed:true,forge:true,well:true,dome:true,crew:true,data:0,trip:null};
    f.stars={seed:43,sites:Array(15).fill(null)};
  });
  let time=await page.evaluate(()=>Date.now());await page.clock.setFixedTime(new Date(time));
  async function away(seconds){
    await page.evaluate(()=>window.dispatchEvent(new Event("pagehide")));
    time+=seconds*1000;await page.clock.setFixedTime(new Date(time));
    await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
  }
  const tap=name=>btn(page,name).click();
  async function snap(name){
    if(process.env.CHART_SCREEN)await page.screenshot({path:"/tmp/"+name+page.viewportSize().width+".png"});
    expect(await page.locator("dialog").evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThan(2);
  }
  await tap("Expeditions");await tap("Stars");await tap("Galaxy");await snap("atlas");
  await tap("Explore Veil sector");await snap("probe");
  await expect(page.getByText(/Uncharted/)).toBeVisible();
  await expect(page.getByRole("button",{name:/Launch to/})).toHaveCount(0);
  await tap("Send survey probe");await page.reload();await tap("Expeditions");await tap("Stars");await tap("Galaxy");
  await page.getByRole("button",{name:/ · 1m| · 0m/}).first().click();
  await away(70);await tap("Pin world");
  await page.locator(".planet-picker button").nth(1).click();await tap("Pin world");
  await page.locator(".planet-picker button").nth(2).click();await tap("Pin world");
  await tap("Compare (3)");await snap("compare");
  await expect(page.getByRole("table")).toContainText("RD / hour");
  if(page.viewportSize().width===390){
    await page.setViewportSize({width:320,height:568});await snap("compare");
    await page.setViewportSize({width:390,height:844});
  }
  await btn(page,"Unpin").last().click();await expect(btn(page,"Compare (2)")).toBeVisible();
  await page.getByRole("button",{name:/^Visit /}).last().click();
  await tap("Surface");await tap("West");await snap("ridge");
  await tap("East");await expect(page.locator(".surface")).toContainText("Eastern shelf");
  await page.getByRole("button",{name:/Back to/}).click();
  await page.getByRole("button",{name:/Launch to/}).click();await away(5000);
  await tap("Surface");await snap("surface");
  await expect(page.locator(".surface")).toContainText("residents");
});

test("restore a biosphere, resume seasonal progress and inspect a living colony",async({page})=>{
  await start(page,s=>{
    s.view="lunar";
    const f=s.program.frontier=frontier();
    Object.assign(f.mars,{surveyed:true,station:1,pathfinder:{stage:"surface",remaining:0,fast:false,speed:62,heat:80,angle:12,impact:2,
      ore:120,water:120,time:0,array:true,drill:true,habitat:true,crew:true,climate:{completed:5,remaining:0,rapid:false}}});
    f.outer={metal:180,ice:180,landed:true,forge:true,well:true,dome:true,crew:true,data:0,trip:null};
    f.stars={seed:43,sites:Array(15).fill(null)};
    f.stars.sites[0]={base:{metal:180,ice:180,level:2,work:0,data:0,yard:false}};
  });
  const tap=name=>btn(page,name).click();
  const open=async()=>{
    await tap("Expeditions");await tap("Stars");await tap("Select Luma");
  };
  let time=await page.evaluate(()=>Date.now());await page.clock.setFixedTime(new Date(time));
  async function away(seconds){
    await page.evaluate(()=>window.dispatchEvent(new Event("pagehide")));
    time+=seconds*1000;await page.clock.setFixedTime(new Date(time));
    await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
  }
  async function snap(name){
    if(process.env.CHART_SCREEN)await page.screenshot({path:"/tmp/"+name+page.viewportSize().width+".png"});
    expect(await page.locator("dialog").evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThan(2);
  }
  await open();
  const bio=()=>page.getByRole("button",{name:/^Biosphere/}).click();
  await tap("Luma d");await expect(page.locator(".bio-link")).toHaveCount(0);
  await tap("Luma c");await bio();await tap("Restoration plan");
  await expect(page.locator(".bio")).toContainText("3 works");
  await expect(page.locator(".bio").getByRole("button",{name:/^Build /})).toHaveCount(0);
  await tap("Back to Luma c");await tap("Luma b");await bio();await snap("bio");
  await tap("Restoration works");await snap("works");
  await expect(btn(page,"Build wildlife reserve")).toBeDisabled();
  await tap("Build water catchment");await tap("Build soil nursery");await tap("Build air processors");
  await tap("Irrigate from ice");await tap("Stop irrigation");
  await tap("Conditions");await snap("forecast");
  await away(610);await tap("Restoration works");await tap("Build wildlife reserve");
  await page.reload();await open();await bio();
  await expect(page.locator(".bio")).toContainText("Restoration underway");
  await away(1600);await snap("living");
  await expect(page.locator(".bio")).toContainText("Living world");
  if(page.viewportSize().width===390){
    await page.setViewportSize({width:320,height:568});await snap("living");await page.setViewportSize({width:390,height:844});
  }
  await tap("Back to Luma b");await tap("Surface");await snap("habitat");
  await expect(page.locator(".surface")).toContainText("Habitability 100/100");
  await tap("Back to Luma b");await page.getByRole("button",{name:/Manage colony/}).click();
  await expect(page.locator(".citizens")).toContainText("Includes 4 food");
  await tap("Focus");await page.getByRole("button",{name:/^Industry/}).click();
  await away(1440);await tap("Back to Luma b");await bio();
  await expect(page.locator(".bio")).toContainText("Industry reduces fertility");
  await expect(page.locator(".bio")).not.toContainText("Living world");
});
