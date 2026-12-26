import { CONTRACTS, prepare, protectCredits, type Job, type Program } from "./program.ts";
import { awardPilotXp, PILOT_BY_ID } from "./pilots.ts";
import { MU, R, hasActivePart, stagesOf, type Flight } from "../sim/flight.ts";
import { command, distress, orbitTime, pose, stationAngle, validNavigation } from "../sim/navigation.ts";
import type { Snapshot } from "../persistence/save.ts";

export const modules = {
  core: {name:"Docking hub", cost:200, rd:5, effect:"One permanent berth and a distress receiver"},
  solar: {name:"Solar wings", cost:300, rd:8, effect:"Power three survey satellites"},
  hab: {name:"Habitat", cost:350, rd:10, effect:"Two crew bunks and shuttle transfers"},
  yard: {name:"Service truss", cost:450, rd:12, effect:"Expand from one to three ship berths"},
  lab: {name:"Survey lab", cost:500, rd:15, effect:"Double research from incoming survey data"},
};
export type Module = keyof typeof modules;
export type Satellite = { start: number; angle: number; collected: boolean };
type Ship = { id: number; job: Job; flight: Flight; since: number; inclination: 0|90 };
export interface Fleet {
  time: number;
  built: Module[];
  next: number;
  ships: Ship[];
  sats: Satellite[];
  rescued: boolean;
  supplies: number;
}
export type Order =
  | {kind:"build"; part:Module}
  | {kind:"park"|"deploy"|"supply"|"rescue"}
  | {kind:"resume"|"collect"; id:number}
  | {kind:"post"|"board"|"shuttle"|"return"; id:string};

export const berths = (fleet:Fleet) => fleet.built.includes("yard") ? 3 : 1;
export const residents = (p:Program) => p.crew?.pilots.filter(c=>c.status==="stationed") ?? [];
export function satellite(fleet:Fleet, i:number) {
  const sat = fleet.sats[i];
  const r = R + 130000 + i * 30000;
  const n = Math.sqrt(MU / r ** 3), period = 2 * Math.PI / n;
  const age = Math.max(0,fleet.time - sat.start);
  return {r, angle:(sat.angle + age*n) % (2*Math.PI), left:Math.max(0,Math.ceil(period-age)),
    laps:Math.floor(age/period), rd:fleet.built.includes("lab") ? 20 : 10};
}

export function canService(p:Program,f:Flight) {
  return p.paid && p.sortie!=="practice" && !!f.approach?.docked && !f.approach.rescue &&
    !f.completion && validNavigation(p,f);
}

export function canResume(data:Snapshot) {
  const {flight:f,program:p}=data;
  return data.view==="site" && !p.activePilotId && !f.completion &&
    (f.status==="lost" || f.status==="landed" ||
      (f.status==="pad" && p.sortie==="practice" && f.launchOrigin!=="moon"));
}

export function canBoard(f:Flight) {
  return !f.blueprintParts || hasActivePart(f,"pod_mk1");
}

export function fleetOrder(data:Snapshot,order:Order) {
  const {flight:f,program:p}=data, fleet=p.fleet;
  const fail=(error:string)=>({error});
  const done=(log:string,switched=false)=>({log,switched});
  const atPort=canService(p,f);
  const atEarth=data.view==="site" && !f.approach;
  if (order.kind==="rescue") {
    const id=f.approach?.rescue;
    if (!p.paid || !id || !f.approach?.docked || distress(p)!==id) return fail("Capture an active distress pod first.");
    const pilot=p.crew?.pilots.find(c=>c.id===id && c.status==="stranded");
    if (!pilot && !(id==="aurora" && fleet)) return fail("Pod already recovered.");
    const release=command(p,f,"leave");
    if ("error" in release) return release;
    if (pilot) {
      pilot.status="ready";
      delete pilot.duty;
      return done(PILOT_BY_ID[pilot.id].callsign+" recovered by return capsule. Ready on Earth.");
    }
    fleet!.rescued=true;
    protectCredits(p,600);
    p.research+=20;
    return done("Aurora crew safe on Earth · +600 C · +20 RD");
  }
  if (order.kind==="build") {
    const part=order.part;
    if (!atPort) return fail("Dock a paid flight at Kepler to install modules.");
    if (!Object.hasOwn(modules,part) || fleet?.built.includes(part)) return fail("Invalid or installed module.");
    if (!fleet && part!=="core") return fail("Commission the docking hub first.");
    const spec=modules[part];
    if (p.credits<spec.cost) return fail("Need "+(spec.cost-p.credits)+" more credits.");
    const station:Fleet=p.fleet ??= {time:orbitTime(f),built:[],next:1,ships:[],sats:[],rescued:false,supplies:0};
    station.built.push(part);
    p.credits-=spec.cost;
    p.research+=spec.rd;
    if (station.built.length===Object.keys(modules).length) {
      protectCredits(p,800);
      return done("Meridian complete · +800 C · +"+spec.rd+" RD");
    }
    return done(spec.name+" installed · +"+spec.rd+" RD");
  }
  if (!fleet) return fail("Commission the docking hub first.");
  if (order.kind==="resume") {
    if (!canResume(data)) return fail("Finish or park your current flight first.");
    const i=fleet.ships.findIndex(ship=>ship.id===order.id);
    if (i<0) return fail("Ship no longer berthed.");
    const [ship]=fleet.ships.splice(i,1);
    // Restore the vessel, never a historical copy of the player's balances.
    const vessel=ship.flight;
    vessel.t+=Math.max(0,fleet.time-ship.since);
    pose(vessel);
    const active=p.activeContracts;
    prepare(p,ship.job,vessel);
    p.activeContracts=active;
    p.inclination=ship.inclination;
    p.paid=p.rewarded=true;
    p.award={credits:0,research:0,milestoneBonus:0};
    data.flight=vessel;
    data.view="map";
    return done("Command restored · berth "+ship.id,true);
  }
  if (!atPort && !atEarth) return fail("Use Fleet on Earth or dock at Kepler.");
  if (order.kind==="collect") {
    const sat=fleet.sats[order.id];
    if (!sat || sat.collected) return fail("Survey already downloaded.");
    const orbit=satellite(fleet,order.id);
    if (orbit.left) return fail("Wait for one full orbit.");
    sat.collected=true;
    p.research+=orbit.rd;
    return done("Survey received · +"+orbit.rd+" RD");
  }
  if (order.kind==="return" || order.kind==="shuttle" || order.kind==="post" || order.kind==="board") {
    if (!fleet.built.includes("hab")) return fail("Install the habitat first.");
    const pilot=p.crew?.pilots.find(c=>c.id===order.id);
    if (!pilot) return fail("Pilot unavailable.");
    const name=PILOT_BY_ID[pilot.id].callsign;
    if (order.kind==="post" || order.kind==="shuttle") {
      if (residents(p).length>=2) return fail("Both bunks are occupied.");
      if (order.kind==="post") {
        if (!atPort || pilot.status!=="flying" || pilot.id!==p.activePilotId || !p.rewarded)
          return fail("Complete the flight contract before transferring its pilot.");
        if (p.pendingPilotXp) {
          awardPilotXp(pilot,p.pendingPilotXp);
          pilot.missionsFlown++;
        }
        delete p.activePilotId;
        p.pendingPilotXp=0;
      } else {
        if (pilot.status!=="ready" || pilot.duty || pilot.id===p.activePilotId || p.propellant<50)
          return fail("Choose an off-duty pilot and reserve 50 propellant.");
        p.propellant-=50;
      }
      pilot.status="stationed";
      return done(name+" posted to Meridian.");
    }
    if (pilot.status!=="stationed") return fail("Pilot already transferred.");
    if (order.kind==="return") {
      pilot.status="ready";
      return done(name+" returned to Earth.");
    }
    if (!atPort || !p.rewarded || !canBoard(f) || p.activePilotId) return fail("Requires a completed flight with an empty crew pod.");
    pilot.status="flying";
    p.activePilotId=pilot.id;
    p.pendingPilotXp=0;
    return done(name+" aboard.");
  }
  if (!atPort) return fail("Dock a paid flight at Kepler first.");
  if (order.kind==="deploy") {
    if (!fleet.built.includes("solar") || fleet.sats.length>=3) return fail("No powered satellite slots.");
    if (p.credits<150) return fail("Need 150 credits.");
    p.credits-=150;
    fleet.sats.push({start:fleet.time,angle:stationAngle(orbitTime(f)),collected:false});
    return done("Survey "+fleet.sats.length+" deployed. Download data after one orbit.");
  }
  if (order.kind==="supply") {
    if (f.supplied || f.fuel[f.stage]<500) return fail("Each ship can deliver 500 kg once.");
    f.fuel[f.stage]-=500;
    f.supplied=true;
    fleet.supplies++;
    const rd=5+5*residents(p).length;
    protectCredits(p,250);
    p.research+=rd;
    return done("Fuel cells supplied · +250 C · +"+rd+" RD");
  }
  if (order.kind==="park") {
    if (!p.rewarded || p.sortie==="practice" || p.sortie==="rotating" || !p.completed[p.sortie])
      return fail("Parking requires a completed fixed contract.");
    if (p.activePilotId) return fail("Move the pilot into the habitat first.");
    if (fleet.ships.length>=berths(fleet)) return fail("No free berths.");
    const id=fleet.next++;
    delete f.debris;
    fleet.ships.push({id,job:p.sortie,flight:f,since:fleet.time,inclination:p.inclination});
    data.flight=prepare(p,"practice");
    data.view="site";
    return done("Ship "+id+" secured at Meridian. Resume from More → Fleet.",true);
  }
  return fail("Unknown fleet order.");
}

const natural=(n:number)=>Number.isSafeInteger(n) && n>=0;
export function validFleet(p:Program,f:Flight) {
  const fleet=p.fleet, crew=residents(p);
  if (fleet===undefined) return !crew.length;
  if (!fleet || !Number.isFinite(fleet.time) || fleet.time<0 || fleet.time>1e14 ||
      !Array.isArray(fleet.built) || fleet.built[0]!=="core" || new Set(fleet.built).size!==fleet.built.length ||
      !fleet.built.every(m=>typeof m==="string" && Object.hasOwn(modules,m)) ||
      !natural(fleet.supplies) || !natural(fleet.next) || !fleet.next || typeof fleet.rescued!=="boolean" ||
      crew.length>(fleet.built.includes("hab")?2:0) || crew.some(c=>c.duty || c.id===p.activePilotId) ||
      !Array.isArray(fleet.sats) || fleet.sats.length>(fleet.built.includes("solar")?3:0) ||
      !Array.isArray(fleet.ships) || fleet.ships.length>berths(fleet)) return false;
  const epoch=(t:number)=>Number.isFinite(t) && t>=0 && t<=fleet.time;
  if (!fleet.sats.every(s=>s && epoch(s.start) && Number.isFinite(s.angle) && s.angle>=0 &&
      s.angle<2*Math.PI && typeof s.collected==="boolean")) return false;
  const ids=new Set<number>();
  return fleet.ships.every(ship=>{
    if (!ship || !natural(ship.id) || !ship.id || ship.id>=fleet.next || ids.has(ship.id) ||
        !epoch(ship.since) || typeof ship.job!=="string" || !Object.hasOwn(CONTRACTS,ship.job) ||
        !p.completed[ship.job] || ![0,90].includes(ship.inclination)) return false;
    ids.add(ship.id);
    const v=ship.flight;
    if (!v || v===f || !v.approach?.docked || v.approach.rescue || v.completion || v.practiceStock!==undefined ||
        v.cargo!==CONTRACTS[ship.job].cargo || (v.body!==undefined && v.body!=="earth") || ![0,1].includes(v.stage) ||
        !Number.isFinite(v.t) || v.t<0 || v.t+fleet.time-ship.since>1e14 || !Number.isFinite(v.maxAlt) || v.maxAlt<89999 || v.maxAlt>1e19 ||
        !Number.isFinite(v.pitch) || Math.abs(v.pitch)>360 || !Array.isArray(v.fuel) || v.fuel.length!==2 ||
        (v.stage===1 && v.fuel[0]!==0) || (v.vehicleName!==undefined && typeof v.vehicleName!=="string") ||
        (v.blueprintParts!==undefined && (!Array.isArray(v.blueprintParts) || v.blueprintParts.length>64 ||
          !v.blueprintParts.every(part=>part && typeof part.partId==="string"))) ||
        (v.customPayload!==undefined && (!Number.isFinite(v.customPayload) || v.customPayload<0))) return false;
    const stages=stagesOf(v);
    return Array.isArray(stages) && stages.length===2 && stages.every((s,i)=>s &&
      [s.isp,s.thrust,s.fuel,s.area,s.dry,v.fuel[i]].every(x=>Number.isFinite(x)&&x>=0) &&
      v.fuel[i]<=s.fuel) && validNavigation({...p,sortie:ship.job},v);
  });
}
