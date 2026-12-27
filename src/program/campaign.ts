import { CONTRACTS, contractCooldownRemainingMs, costShortfall, getStorageCaps,
  inspectContractBlueprint, level, protectCredits, quote, reliefTarget, reliefNeeded, upgradeCost,
  type Job, type Program } from "./program.ts";
import { lunarLevel, lunarLaunchIssue, lunarSuggestion, LUNAR_FACILITIES } from "./lunar.ts";
import { projects } from "./climate.ts";
import { travel } from "./stars.ts";
import { honors, finaleResearch } from "./honors.ts";
import { living } from "./ecology.ts";

export const chapters = [
  ["I", "First Light", "Reach 15 km on Atmospheric Sounding", "First signal received from the upper sky", 0, 5],
  ["II", "Breaking the Sky", "Stage above Earth and recover a vehicle", "Flight crews bring the program home", 2000, 10],
  ["III", "Blue Marble", "Complete First Stable Orbit", "A spacecraft circles our blue planet", 750, 20],
  ["IV", "Destination Luna", "Touch down safely on the Moon", "First landing on another world", 0, 40],
  ["V", "A Second Home", "Build a lunar habitat, fuel plant and pad", "A lunar port opens for business", 0, 60],
  ["VI", "The Red Frontier", "Bring four settlers to Utopia Planitia", "Four pioneers make a home on Mars", 0, 80],
  ["VII", "Green Mars", "Grow the pioneer forest", "The red basin turns green", 0, 100],
  ["VIII", "Beyond the Belt", "Settle Callisto with six residents", "A garden blooms beneath Jupiter", 0, 120],
  ["IX", "Ad Astra", "Send a generation ship beyond Sol", "First interstellar voyage underway", 0, 150],
  ["X", "A Living World", "Sustain a biosphere for three harvests", "Life takes root beneath a distant sun", 0, 250],
] as const;

export function achieved(p: Program) {
  const f = p.frontier, d = f?.mars.pathfinder, n = f?.stars;
  return [
    !!p.completed.sounding || p.milestones.firstSounding,
    !!(p.completed.hop && p.completed.recovery),
    !!p.completed.orbit || p.milestones.firstOrbit,
    p.lunar.unlocked,
    p.lunar.unlocked && (["habitat","isru","refuel"] as const).every(k => lunarLevel(p.lunar,k)>0),
    !!d?.crew, d?.climate?.completed === projects.length, !!f?.outer?.crew,
    !!n?.sites.some((s,i) => s && ("base" in s || s.flight.left <= travel(s.flight.from,i,n.seed))),
    n?.firstLiving !== undefined || !!n?.sites.some(s => s && "base" in s && living(s.base)),
  ];
}

// One entry per chapter. Historical achievements remain earned as conditions change.
export function recordCampaign(p: Program) {
  const book: NonNullable<Program["campaign"]> = p.campaign ??= { earned: [] as number[], claimed: [] as number[] };
  achieved(p).forEach((done,i) => {
    if (done && !book.earned.includes(i)) book.earned.push(i);
  });
  return book;
}

export function validCampaign(book: Program["campaign"]) {
  if (book === undefined) return true;
  const list = (a: number[]) => Array.isArray(a) && a.length <= chapters.length &&
    new Set(a).size === a.length && a.every(i=>Number.isInteger(i) && i>=0 && i<chapters.length);
  return !!book && list(book.earned) && list(book.claimed) &&
    book.claimed.every(i=>book.earned.includes(i)) && (book.quiet===undefined || typeof book.quiet==="boolean");
}

export function claimChapter(p: Program, i: number) {
  const book = recordCampaign(p);
  if (!book.earned.includes(i) || book.claimed.includes(i)) return false;
  const [, , , , credits, research] = chapters[i];
  if (!Number.isSafeInteger(p.research+research) || !Number.isSafeInteger(p.credits+credits)) return false;
  if (credits) protectCredits(p,credits);
  p.research += research;
  book.claimed.push(i);
  return true;
}

// Medals are optional. Derive eligibility from durable game records, never button state.
export function claimMedal(p: Program, id: string) {
  const book = recordCampaign(p);
  const list = honors(p);
  const medal = list.find(m => m.id === id);
  if (id === "finale") {
    if (book.finale || book.earned.length !== chapters.length ||
        !list.every(m => m.earned && book.medals?.includes(m.id)) ||
        !Number.isSafeInteger(p.research + finaleResearch)) return false;
    book.finale = true;
    p.research += finaleResearch;
  } else {
    if (!medal?.earned || book.medals?.includes(id) ||
        !Number.isSafeInteger(p.research + medal.rd)) return false;
    (book.medals ??= []).push(id);
    p.research += medal.rd;
  }
  return true;
}

export type Destination = "board" | "bank" | "command" | "build" | "moon" | "routes" | "workshop" | "program";
export type Plan = { action: Destination; label: string; tip: string; job?: Job; blueprint?: string };

function supply(p: Program, tip: string): Plan {
  if (reliefNeeded(p) || !contractCooldownRemainingMs(p,"sounding"))
    return { action:"board", job:"sounding", label:"Prepare sponsored flight", tip:tip + (reliefNeeded(p)
      ? " A sponsored Sounding restores at least "+reliefTarget(p)+" C and 440 propellant." : " Earn credits and research on a sponsored Sounding.") };
  return {action:"board", label:"Review contracts", tip:tip+" Collect production on the range or pick an open contract."};
}

export function flightPlan(p: Program, job: Job): Plan {
  if (job==="sounding") return {action:"board",job,label:"Prepare Atmospheric Sounding",tip:"Choose Sponsored in preflight. Fly straight up at full thrust to 15 km."};
  const recovery = job==="recovery", landing = job==="lunar_colony";
  const preferred = recovery ? "bp_sparrow" : (landing || job==="lunar_flyby") ? "bp_luna" : "bp_pioneer_orbiter";
  const options = [...p.blueprints].sort((a,b)=>Number(b.id===preferred)-Number(a.id===preferred));
  for (const b of options) {
    const has = (id: string) => b.parts.some(pt=>pt.partId===id && pt.stage===Math.max(...b.parts.map(x=>x.stage)));
    if ((recovery || landing) && !has("legs_mk1")) continue;
    if (recovery && !has("chute_mk1")) continue;
    const check=inspectContractBlueprint(p,job,b.id);
    if (check.error || !check.vehicle || !check.analysis) continue;
    if (!recovery && check.analysis.stageCount<2) continue;
    const q=quote(p,job,check.vehicle);
    const capped=p.credits-q.hardwareCost+q.credits+q.firstTimeBonus>getStorageCaps(p).credits;
    const advice = job==="hop" ? "Climb straight up. Separate the booster at burnout after crossing 30 km."
      : recovery ? "Cut thrust when predicted Ap reaches 22 km. Brake on descent, deploy the chute below 200 m/s in dense air, then extend the legs."
      : job==="orbit" ? "Turn east as you climb. Near Ap, thrust along the horizon until Pe reaches 30 km and Ap is at least 38 km."
      : landing ? "Slow down against your velocity. Cancel sideways speed and finish upright on legs below 15 m/s."
      : "Watch the orbital map. Aim ahead of the moving Moon, then coast into its sphere of influence.";
    return {action:"board", job, blueprint:b.id, label:landing?"Prepare lunar landing":"Prepare "+CONTRACTS[job].name,
      tip:b.name+" · "+q.hardwareCost+" C / "+q.propellantCost+" propellant. "+advice+
        (capped&&!q.isRepeat?" Your first payout is protected above the bank limit.":"")};
  }
  if (reliefNeeded(p)) return supply(p,"Replenish launch supplies.");
  const standard=p.blueprints.find(b=>b.id===preferred);
  if(standard){
    const issue=inspectContractBlueprint(p,job,standard.id).error;
    if(issue?.startsWith("Need "))return supply(p,standard.name+" · "+issue);
  }
  return {action:"workshop",label:"Review blueprints",tip:recovery?
    "Fit a parachute and landing legs to a light rocket. Check the preflight warnings.":
    "Check the cost and pad limits of a two-stage rocket"+(landing?" with upper-stage landing legs.":".")};
}

export function nextPlan(p: Program): Plan {
  const c=p.completed, f=p.frontier, d=f?.mars.pathfinder;
  if (!p.lunar.unlocked) {
    if (!c.sounding) return flightPlan(p,"sounding");
    if (!c.hop) return flightPlan(p,"hop");
    if (!c.recovery) return flightPlan(p,"recovery");
    if (!c.orbit) return flightPlan(p,"orbit");
    if (level(p,"command")<2) {
      const kind=level(p,"bank")<2?"bank":"command";
      const name=kind==="bank"?"Credit Bank":"Mission Control";
      const bill=upgradeCost(kind,1);
      const left=costShortfall(p,bill);
      const building=p.buildings.find(b=>b.kind===kind);
      if (building?.upgradingUntilMs) return { action:kind,label:"View upgrade",tip:name+" II is under construction. You can practice while the crew works." };
      if (left && achieved(p)[1] && !p.campaign?.claimed.includes(1)) return {action:"program",label:"Collect chapter grants",tip:"Claim Breaking the Sky to finance your upgrades."};
      if (left && achieved(p)[2] && !p.campaign?.claimed.includes(2)) return {action:"program",label:"Collect chapter grants",tip:"Claim Blue Marble before upgrading Mission Control."};
      if (left) return supply(p,name+" II · "+left);
      return { action:kind,label:"Inspect "+name,tip:"Upgrade "+name+" for "+bill.credits.toLocaleString("en-US")+" C"+
        (bill.research?" and "+bill.research+" RD to unlock lunar flights.":" to store the funds for Mission Control II.") };
    }
    return flightPlan(p,c.lunar_flyby?"lunar_colony":"lunar_flyby");
  }
  if (achieved(p)[4] && lunarLaunchIssue(p.lunar)) {
    return {action:"moon",label:"Check lunar power",tip:lunarLaunchIssue(p.lunar)};
  }
  if (!achieved(p)[4]) {
    const hint=lunarSuggestion(p.lunar);
    return {action:"moon",label:"Visit lunar base",tip:hint?LUNAR_FACILITIES[hint[0]].name+" · "+hint[1]+" Send the rover before building for a discount.":lunarLaunchIssue(p.lunar)||"Build a habitat and power the fuel plant and pad."};
  }
  const tip= !f?.mars.surveyed ? "Dispatch an Earth tanker to the depot and a lunar survey flight to Mars."
    : !f.mars.station ? "Freight ore and ice to Mars. Build the survey station from two loads."
    : !d ? "Open Mars and fly Pathfinder. A standard transfer needs 120 depot fuel."
    : d.stage!=="surface" ? "Resume Pathfinder on the Mars tab. Retry entry at no cost if needed."
    : !d.crew ? "Build solar power, the drill and a habitat. Set aside 42 water and 80 depot fuel for four settlers."
    : (d.climate?.completed??0)<projects.length ? "Visit Mars → Terraform. Next project · "+projects[d.climate?.completed??0].name+". Keep 12 water for storms."
    : !f.outer?.landed ? "Open Mars → Outer system. Build Argo, mine Psyche and Ceres, then fly to Callisto."
    : !f.outer.crew ? "Build both industries and the garden habitat on Callisto. Bring six settlers."
    : !f.stars ? "Open Stars. Build the Callisto shipyard with 100 metal and 60 ice."
    : !f.stars.sites.some(Boolean) ? "Compare surveyed worlds. Send a generation ship to a non-basalt destination for restoration."
    : !f.stars.sites.some(s=>s && "base" in s) ? "Follow your first generation ship in Fleet. It lands automatically."
    : achieved(p)[9] ? "Your first living world is recorded. Explore another sector or build a new shipyard."
    : "Finish both local projects on a non-basalt world. Open Biosphere and sustain all five targets for three harvests.";
  return {action:"routes",label:"Open expeditions",tip};
}
