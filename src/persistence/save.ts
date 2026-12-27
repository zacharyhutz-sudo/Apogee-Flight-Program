import {validTraverses} from "../program/traverse.ts";
import { validFleet } from "../program/fleet.ts";
import { validNavigation } from "../sim/navigation.ts";
import { importGardens } from "../program/stars.ts";
import { validHonors } from "../program/honors.ts";
import { chapters, recordCampaign, validCampaign } from "../program/campaign.ts";
import { validFrontier } from "../program/expeditions.ts";
import { moonDuty } from "../program/pilots.ts";

import { readTrace, type Sample } from "../sim/recorder.ts";
import {
  CONTRACTS,
  FACILITIES,
  MAX_LEVEL,
  SIZE,
  STARTER_KINDS,
  getStorageCaps,
  getWalletLimits,
  placement,
  startProgram,
  syncBuildingLevels,
  validProgram,
  type Building,
  type Kind,
  type Program,
} from "../program/program.ts";
import { validRover, berths, colonyTier, lunarPosts, initialLunarColony, LUNAR_FACILITIES, normalizeLunarPlots } from "../program/lunar.ts";
import { starterBlueprints } from "../program/workshop.ts";
import {
  R,
  bodyParams,
  clamp,
  initial,
  radius,
  stagesOf,
  type Flight,
} from "../sim/flight.ts";

export interface Entry {
  t: number;
  text: string;
}

export interface Tutorial {
  status: "welcome" | "active" | "complete" | "off";
  collectionTip: boolean;
  workshop: "offer" | "picker" | "done";
  vabStep: number | "done";
  contractsStep: number | "done";
  apPeSeen: boolean;
  stagingSeen: boolean;
  hideInvite: boolean;
}

function tutorialDefaults(status: Tutorial["status"]): Tutorial {
  const done = status === "complete" || status === "off";
  return {
    status,
    collectionTip: false,
    workshop: "offer",
    vabStep: done ? "done" : 0,
    contractsStep: done ? "done" : 0,
    apPeSeen: done,
    stagingSeen: false,
    hideInvite: false,
  };
}

function readStep(value: unknown, fallback: number | "done", maxStep: number): number | "done" {
  if (value === "done") return "done";
  if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= maxStep) {
    return value;
  }
  return fallback;
}

function readTutorial(raw: unknown): Tutorial {
  // Older programs can invite Milo from Earth. Never interrupt their current flight.
  if (!record(raw)) return tutorialDefaults("off");
  const { status, collectionTip, workshop, vabStep, contractsStep, apPeSeen, stagingSeen, hideInvite } = raw;
  if (status !== "welcome" && status !== "active" && status !== "complete" && status !== "off")
    return tutorialDefaults("off");
  const parsedWorkshop = workshop === "picker" || workshop === "done" ? workshop : "offer";
  const defaultVab: number | "done" = status === "complete" || parsedWorkshop === "done" ? "done" : 0;
  const defaultContracts: number | "done" = status === "complete" ? "done" : 0;
  return {
    status,
    collectionTip: collectionTip === true,
    workshop: parsedWorkshop,
    vabStep: readStep(vabStep, defaultVab, 5),
    contractsStep: readStep(contractsStep, defaultContracts, 2),
    apPeSeen: typeof apPeSeen === "boolean" ? apPeSeen : status === "complete",
    stagingSeen: stagingSeen === true,
    hideInvite: hideInvite === true,
  };
}

export interface Snapshot {
  tutorial: Tutorial;
  version: 7;
  program: Program;
  revision: number;
  view: "flight" | "map" | "site" | "workshop" | "lunar";
  flight: Flight;
  trace?: Sample[];
  log: Entry[];
}

export const fresh = (): Snapshot => ({
  tutorial: tutorialDefaults("welcome"),
  version: 7,
  program: startProgram(),
  revision: 0,
  view: "site",
  flight: initial(),
  trace: [],
  log: [{ t: 0, text: "Pioneer 01 cleared for flight." }],
});

const record = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v);
const num = (v: unknown, min: number, max: number) =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;

function findFreePlot(p: Program, kind: Kind): { x: number; y: number } {
  const def = FACILITIES[kind].defaultPos;
  if (!placement(p, kind, def.x, def.y)) return { x: def.x, y: def.y };
  for (let y = 1; y < SIZE; y++)
    for (let x = 1; x < SIZE; x++)
      if (!placement(p, kind, x, y)) return { x, y };
  return { x: def.x, y: def.y };
}

function backfillStarterFacilities(p: Program) {
  const seen = new Set(p.buildings.map((b) => b.kind));
  for (const kind of STARTER_KINDS) {
    if (!seen.has(kind)) {
      const pos = findFreePlot(p, kind);
      p.buildings.push({ kind, x: pos.x, y: pos.y, level: 1 });
      seen.add(kind);
    }
  }
  p.buildingLevels = syncBuildingLevels(p.buildings);
}

function migrateV2Program(rawProg: unknown, f: Flight): Program | null {
  if (!record(rawProg)) return null;
  const base = startProgram();
  base.buildings = [];

  const oldCredits =
    typeof rawProg.credits === "number" &&
    Number.isSafeInteger(rawProg.credits) &&
    rawProg.credits >= 0
      ? rawProg.credits
      : null;
  const oldResearch =
    typeof rawProg.research === "number" &&
    Number.isSafeInteger(rawProg.research) &&
    rawProg.research >= 0
      ? rawProg.research
      : null;
  const oldElapsed =
    typeof rawProg.elapsed === "number" &&
    Number.isFinite(rawProg.elapsed) &&
    rawProg.elapsed >= 0
      ? rawProg.elapsed
      : null;

  if (oldCredits === null || oldResearch === null || oldElapsed === null)
    return null;

  if (!Array.isArray(rawProg.buildings)) return null;
  const seen = new Set<Kind>();
  const kindMap: Record<string, Kind> = {
    command: "command",
    pad: "pad",
    fuel: "tanks",
    lab: "lab",
  };

  for (const item of rawProg.buildings) {
    if (!record(item)) return null;
    const mapped = kindMap[String(item.kind)];
    if (!mapped || seen.has(mapped)) return null;
    const lv = Number(item.level);
    const x = Number(item.x);
    const y = Number(item.y);
    if (
      !Number.isSafeInteger(lv) ||
      lv < 1 ||
      lv > MAX_LEVEL ||
      !Number.isInteger(x) ||
      !Number.isInteger(y)
    )
      return null;
    const b: Building = { kind: mapped, x, y, level: lv };
    if (placement(base, mapped, x, y)) return null;
    base.buildings.push(b);
    seen.add(mapped);
  }

  backfillStarterFacilities(base);

  const caps = getStorageCaps(base);
  base.credits = clamp(oldCredits, 0, caps.credits);
  base.propellant = clamp(900, 0, caps.propellant);
  base.research = oldResearch;
  base.simTimeSec = oldElapsed;
  base.elapsed = oldElapsed;

  if (record(rawProg.completed)) {
    const hopDone = Number(rawProg.completed.hop ?? 0);
    const orbitDone = Number(rawProg.completed.orbit ?? 0);
    if (
      !Number.isSafeInteger(hopDone) ||
      hopDone < 0 ||
      !Number.isSafeInteger(orbitDone) ||
      orbitDone < 0
    )
      return null;
    base.completed.hop = hopDone;
    base.completed.orbit = orbitDone;
    base.milestones.firstKarman = hopDone > 0;
    base.milestones.firstOrbit = orbitDone > 0;
  }

  const oldSortie = String(rawProg.sortie ?? "practice");
  if (oldSortie === "hop" || oldSortie === "orbit") {
    base.sortie = oldSortie;
    base.paid = Boolean(rawProg.paid) && f.status !== "pad";
    base.rewarded = Boolean(rawProg.rewarded) && base.paid;
    if (base.paid) {
      const c = CONTRACTS[oldSortie];
      base.award = {
        credits: c.credits,
        research: c.research,
        milestoneBonus: 0,
      };
      if (!base.rewarded) base.activeContracts = [oldSortie];
    }
    f.cargo = CONTRACTS[oldSortie].cargo;
  } else {
    base.sortie = "practice";
    base.paid = false;
    base.rewarded = false;
    base.award = null;
    f.cargo = 0;
  }
  base.inclination = 0;
  base.leoPassStartSec = null;
  base.warpAlert = "";
  return base;
}

export function validate(raw: unknown): Snapshot {
  const invalid = (): never => {
    throw Error("This file is not a valid Apogee flight save.");
  };
  if (
    !record(raw) ||
    ![1, 2, 3, 4, 5, 6, 7].includes(Number(raw.version)) ||
    !num(raw.revision, 0, Number.MAX_SAFE_INTEGER) ||
    !Number.isSafeInteger(raw.revision) ||
    !(
      raw.version === 1
        ? ["flight", "map"]
        : Number(raw.version) >= 4
          ? ["flight", "map", "site", "workshop", "lunar"]
          : ["flight", "map", "site"]
    ).includes(String(raw.view)) ||
    !Array.isArray(raw.log) ||
    raw.log.length > 64 ||
    !record(raw.flight)
  )
    return invalid();

  const f = structuredClone(raw.flight) as unknown as Flight;
  if (raw.version === 1) f.cargo = 0;

  const st = stagesOf(f);
  if (
    ![0, 1].includes(f.stage) ||
    !["manual", "guide", "prograde", "retrograde"].includes(f.mode) ||
    !["pad", "flying", "landed", "lost"].includes(f.status) ||
    typeof f.orbitEarned !== "boolean" ||
    !num(f.pitch, -360, 360) ||
    !num(f.throttle, 0, 1) ||
    !num(f.t, 0, 1e14) ||
    !num(f.maxAlt, 0, 1e19) ||
    ![f.x, f.y].every((v) => num(v, -1e19, 1e19)) ||
    ![f.vx, f.vy].every((v) => num(v, -1e7, 1e7)) ||
    radius(f) < bodyParams(f.body).R - 0.01 ||
    !Array.isArray(f.fuel) ||
    f.fuel.length !== 2 ||
    !f.fuel.every((v, i) => num(v, 0, st[i].fuel)) ||
    (f.stage === 1 && f.fuel[0] !== 0)
  )
    return invalid();

  f.mode = "manual";

  if (
    f.status === "pad" &&
    (f.t !== 0 ||
      f.stage !== 0 ||
      f.x !== bodyParams(f.body).R ||
      f.y !== 0 ||
      f.vx !== 0 ||
      f.vy !== 0 ||
      f.fuel.some((v, i) => v !== st[i].fuel) ||
      f.orbitEarned)
  )
    return invalid();

  if (
    raw.log.some(
      (e) =>
        !record(e) ||
        !num(e.t, 0, f.t + 0.01) ||
        typeof e.text !== "string" ||
        e.text.length > 180,
    )
  )
    return invalid();

  let program: unknown;
  if (raw.version === 1) {
    program = { ...startProgram(), simTimeSec: f.t, elapsed: f.t };
  } else if (raw.version === 2) {
    program = migrateV2Program(raw.program, f);
  } else {
    program = structuredClone(raw.program);
    if (record(program) && Array.isArray(program.buildings)) {
      if (
        typeof program.elapsed !== "number" &&
        typeof program.simTimeSec === "number"
      ) {
        program.elapsed = program.simTimeSec;
      }
      if (Number(raw.version) <= 3 || !Array.isArray(program.blueprints)) {
        const defaults = starterBlueprints();
        program.blueprints = defaults;
        program.activeBlueprintId = defaults[0].id;
      }
      if (Number(raw.version) <= 4) {
        if (!record(program.collectors)) {
          program.collectors = { credits: 0, propellant: 0 };
        }
        if (typeof program.lastRealTimestampMs !== "number") {
          program.lastRealTimestampMs = 0;
        }
        backfillStarterFacilities(program as unknown as Program);
      } else {
        backfillStarterFacilities(program as unknown as Program);
      }
    }
  }

  if (record(program)) {
    if (!Array.isArray(program.reclaimedTiles)) program.reclaimedTiles = [];
    if (record(program.completed)) {
      if (typeof program.completed.recovery !== "number") program.completed.recovery = 0;
      if (typeof program.completed.return !== "number") program.completed.return = 0;
      if (typeof program.completed.lunar_flyby !== "number") program.completed.lunar_flyby = 0;
      if (typeof program.completed.lunar_colony !== "number") program.completed.lunar_colony = 0;
    }
    if (!record(program.lunar)) program.lunar = initialLunarColony();
  }
  if (record(program) && Array.isArray(program.buildings)) {
    const pObj = program as unknown as Program;
    const caps = getWalletLimits(pObj);
    // Keep over-cap balances from older economy settings loadable. Invalid
    // balances must reach validProgram unchanged so it can reject them.
    if (Number.isSafeInteger(pObj.credits) && pObj.credits >= 0) {
      pObj.credits = Math.min(pObj.credits, caps.credits);
    }
    if (Number.isFinite(pObj.propellant) && pObj.propellant >= 0) {
      pObj.propellant = Math.min(pObj.propellant, caps.propellant);
    }
    if (!record(pObj.contractCooldowns)) pObj.contractCooldowns = {};
  }
  if (!validProgram(program, f) || !validNavigation(program, f) || !validFleet(program, f)) return invalid();
  if (f.approach && !["flight", "map"].includes(String(raw.view))) return invalid();
  const lunar = program.lunar;
  if (!record(lunar) || typeof lunar.unlocked !== "boolean" ||
    ![lunar.exoticOre, lunar.waterIce, lunar.propellant].every(v => num(v, 0, Number.MAX_VALUE)) ||
    !record(lunar.hoppers) ||
    ![lunar.hoppers.ore, lunar.hoppers.ice, lunar.hoppers.propellant, lunar.hoppers.research]
      .every(v => num(v, 0, Number.MAX_VALUE)) ||
    !Array.isArray(lunar.buildings) ||
    !lunar.buildings.every(b => record(b) && Object.hasOwn(LUNAR_FACILITIES, b.kind) &&
      Number.isInteger(b.level) && b.level >= 1 && b.level <= 4) ||
    new Set(lunar.buildings.map(b => b.kind)).size !== lunar.buildings.length
  ) return invalid();
  if (program.frontier !== undefined && (!lunar.unlocked || !validFrontier(program.frontier))) return invalid();
  if (!validTraverses(program)) return invalid();
  if (!validRover(lunar) || !validCampaign(program.campaign)) return invalid();
  if (!program.campaign) {
    for (const blueprint of starterBlueprints().slice(2)) {
      if (program.blueprints.length < 16 && !program.blueprints.some(b=>b.id===blueprint.id || b.name===blueprint.name)) {
        program.blueprints.push(blueprint);
      }
    }
  }
  if (program.frontier?.stars) importGardens(program.frontier.stars);
  recordCampaign(program);
  if (!validHonors(program, chapters.length)) return invalid();
  if (program.sandbox !== true) delete program.sandbox;
  normalizeLunarPlots(lunar);
  // A stale posting should never block recovery of the rest of a program.
  const posts = new Set<string>();
  for (const pilot of program.crew?.pilots ?? []) {
    if (!moonDuty(pilot.duty)) continue;
    const needed = lunarPosts[pilot.duty].tier;
    if (!lunar.unlocked || pilot.status !== "ready" || posts.has(pilot.duty) ||
        posts.size >= berths(lunar) || colonyTier(lunar) < needed) delete pilot.duty;
    else posts.add(pilot.duty);
  }
  program.warpAlert = "";
  if (f.launchOrigin !== "moon" && f.launchOrigin !== "earth") delete f.launchOrigin;
  const result = f.completion;
  if (result && typeof result==="object" && !num(result.grant,0,440)) delete result.grant;
  if (!program.rewarded || !program.paid || !result || typeof result.name !== "string" ||
      !Number.isFinite(result.credits) || result.credits < 0 ||
      !Number.isFinite(result.research) || result.research < 0) delete f.completion;

  return {
    version: 7,
    program,
    flight: f,
    tutorial: readTutorial(raw.tutorial),
    view: raw.view === "lunar" && !program.lunar.unlocked ? "site" : raw.view as Snapshot["view"],
    trace: readTrace(raw.trace),
    log: structuredClone(raw.log) as Entry[],
    revision: Number(raw.revision),
  };
}

const scope = () => new URL(".", document.baseURI).pathname;
const key = () => "apogee-v1:" + scope();
let db: Promise<IDBDatabase> | undefined;

function openDB() {
  return (db ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(key(), 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("missions");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      db = undefined;
      reject(req.error);
    };
  }));
}

export async function writeSave(data: Snapshot) {
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("missions", "readwrite");
    tx.objectStore("missions").put(data, "active");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function checkpoint(data: Snapshot) {
  localStorage.setItem(key(), JSON.stringify(data));
}

export async function readSave(): Promise<Snapshot | null> {
  let fallback: Snapshot | undefined, fallbackError: unknown;
  try {
    const txt = localStorage.getItem(key());
    if (txt) fallback = validate(JSON.parse(txt));
  } catch (e) {
    fallbackError = e;
  }
  try {
    const db = await openDB();
    const raw = await new Promise<unknown>((resolve, reject) => {
      const req = db
        .transaction("missions")
        .objectStore("missions")
        .get("active");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const stored = raw ? validate(raw) : null;
    if (!stored && !fallback && fallbackError) throw fallbackError;
    return fallback && (!stored || fallback.revision > stored.revision)
      ? fallback
      : stored;
  } catch (e) {
    if (fallback) return fallback;
    throw e;
  }
}
