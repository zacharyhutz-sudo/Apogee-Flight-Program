import { clamp } from "../sim/flight.ts";

export type LunarKind =
  | "hub"
  | "solar"
  | "extractor"
  | "isru"
  | "refuel"
  | "science";

export interface LunarFacilityDef {
  name: string;
  shortName: string;
  role: string;
  powerDelta: readonly [number, number, number, number]; // + generates, - consumes
  costs: readonly [
    { ore: number; ice: number },
    { ore: number; ice: number },
    { ore: number; ice: number },
    { ore: number; ice: number },
  ];
}

export const LUNAR_FACILITIES: Record<LunarKind, LunarFacilityDef> = {
  hub: {
    name: "Colony Hub",
    shortName: "Hub",
    role: "Outpost core & building cap",
    powerDelta: [-10, -16, -24, -36],
    costs: [
      { ore: 0, ice: 0 },
      { ore: 180, ice: 140 },
      { ore: 550, ice: 420 },
      { ore: 1600, ice: 1200 },
    ],
  },
  solar: {
    name: "Lunar Solar Array",
    shortName: "Solar",
    role: "Powers colony structures",
    powerDelta: [35, 75, 140, 260],
    costs: [
      { ore: 40, ice: 0 },
      { ore: 120, ice: 60 },
      { ore: 360, ice: 180 },
      { ore: 980, ice: 480 },
    ],
  },
  extractor: {
    name: "Regolith & Ice Extractor",
    shortName: "Extractor",
    role: "Tap-to-collect Exotic Ore & Water Ice",
    powerDelta: [-18, -28, -42, -60],
    costs: [
      { ore: 50, ice: 0 },
      { ore: 160, ice: 100 },
      { ore: 480, ice: 320 },
      { ore: 1350, ice: 900 },
    ],
  },
  isru: {
    name: "ISRU Propellant Plant",
    shortName: "ISRU",
    role: "Refines Water Ice into Lunar Propellant",
    powerDelta: [-20, -32, -48, -70],
    costs: [
      { ore: 90, ice: 60 },
      { ore: 240, ice: 160 },
      { ore: 680, ice: 440 },
      { ore: 1800, ice: 1200 },
    ],
  },
  refuel: {
    name: "Landing & Refuel Pad",
    shortName: "Moon Pad",
    role: "Launch & refuel directly from the Moon",
    powerDelta: [-8, -12, -18, -26],
    costs: [
      { ore: 110, ice: 80 },
      { ore: 300, ice: 220 },
      { ore: 820, ice: 600 },
      { ore: 2100, ice: 1500 },
    ],
  },
  science: {
    name: "Lunar Science Outpost",
    shortName: "Outpost",
    role: "Tap-to-collect high-yield Research Data",
    powerDelta: [-15, -24, -36, -54],
    costs: [
      { ore: 140, ice: 100 },
      { ore: 380, ice: 260 },
      { ore: 1050, ice: 720 },
      { ore: 2800, ice: 1900 },
    ],
  },
};

export const LUNAR_KINDS = Object.keys(LUNAR_FACILITIES) as LunarKind[];

export type LunarTile = { x: number; y: number };

export interface LunarBuilding {
  kind: LunarKind;
  level: number;
  tile?: LunarTile;
  standby?: boolean;
}

export const LUNAR_SIZE = 8;
export const LUNAR_PLOTS: Record<LunarKind, LunarTile> = {
  hub: { x: 3, y: 3 },
  solar: { x: 3, y: 1 },
  extractor: { x: 1, y: 3 },
  isru: { x: 1, y: 5 },
  refuel: { x: 5, y: 4 },
  science: { x: 5, y: 2 },
};

export function lunarTerrain({ x, y }: LunarTile) {
  if (x === 0 && y === 1 || x === 6 && y === 6 || x === 7 && y === 2) return "crater";
  if (x === 1 && y >= 2 && y <= 3) return "ice";
  if (y === 4 || x === 3 && y > 1 && y < 5) return "track";
  return "regolith";
}

export function sameLunarTile(a?: LunarTile, b?: LunarTile) {
  return Boolean(a && b && a.x === b.x && a.y === b.y);
}

function buildable(tile?: LunarTile): tile is LunarTile {
  return Boolean(tile && [tile.x, tile.y].every(n => Number.isInteger(n) && n >= 0 && n < LUNAR_SIZE)
    && lunarTerrain(tile) !== "crater");
}

export function lunarPlacement(c: LunarColony, kind: LunarKind, tile: LunarTile) {
  if (!buildable(tile)) return "Choose a clear tile.";
  if (c.buildings.some(b => b.kind !== kind && sameLunarTile(b.tile, tile))) return "Tile occupied.";
  return "";
}

export function freeLunarPlot(c: LunarColony, kind: LunarKind): LunarTile | undefined {
  const plot = LUNAR_PLOTS[kind];
  if (!lunarPlacement(c, kind, plot)) return plot;
  for (let y = 0; y < LUNAR_SIZE; y++)
    for (let x = 0; x < LUNAR_SIZE; x++)
      if (!lunarPlacement(c, kind, { x, y })) return { x, y };
}

export function normalizeLunarPlots(c: LunarColony) {
  const occupied: LunarTile[] = [];
  for (const b of c.buildings) {
    if (buildable(b.tile) && !occupied.some(tile => sameLunarTile(tile, b.tile))) occupied.push(b.tile);
    else delete b.tile;
    b.standby = lunarCanStandby(b.kind) && b.standby === true;
  }
  for (const b of c.buildings) {
    if (!b.tile) b.tile = freeLunarPlot(c, b.kind);
  }
}

export function lunarCanStandby(kind: LunarKind) {
  return kind === "refuel" || kind === "science" || kind === "isru";
}

export interface LunarColony {
  unlocked: boolean;
  /** Separate Lunar economy resources (independent from Earth!). */
  exoticOre: number;
  waterIce: number;
  propellant: number;
  /** Local tap-to-collect hoppers on the Moon. */
  hoppers: {
    ore: number;
    ice: number;
    propellant: number;
    research: number;
  };
  buildings: LunarBuilding[];
  powerAlert: string;
}

const ORE_RATE = [0, 60, 145, 340, 780] as const;
const ICE_RATE = [0, 80, 190, 440, 1000] as const;
export const ICE_PER_PROP = 0.35;
const ISRU_RATE = [0, 120, 290, 680, 1600] as const;
const SCI_RATE = [0, 18, 42, 95, 220] as const;

export function initialLunarColony(): LunarColony {
  return {
    unlocked: false,
    exoticOre: 80,
    waterIce: 60,
    propellant: 0,
    hoppers: { ore: 0, ice: 0, propellant: 0, research: 0 },
    buildings: [],
    powerAlert: "",
  };
}

export function unlockLunarColony(c: LunarColony) {
  if (c.unlocked) return;
  c.unlocked = true;
  if (!c.buildings.length) {
    // Unpack Colony Starter Kit -> Hub Lv 1 + Starter Solar Array Lv 1
    c.buildings = [
      { kind: "hub", level: 1 },
      { kind: "solar", level: 1 },
    ];
  }
  normalizeLunarPlots(c);
}

export function lunarLevel(c: LunarColony, k: LunarKind): number {
  return c.buildings.find((b) => b.kind === k)?.level ?? 0;
}

export function lunarPowerBalance(c: LunarColony) {
  let produced = 0;
  let consumed = 0;
  for (const b of c.buildings) {
    if (b.standby) continue;
    const lv = clamp(b.level, 1, 4);
    const d = LUNAR_FACILITIES[b.kind].powerDelta[lv - 1];
    if (d >= 0) produced += d;
    else consumed += -d;
  }
  return { produced, consumed, net: produced - consumed };
}

export function lunarCaps(c: LunarColony) {
  const hubLv = clamp(lunarLevel(c, "hub"), 1, 4);
  return {
    ore: [0, 800, 2400, 7000, 20000][hubLv],
    ice: [0, 1000, 3000, 8500, 24000][hubLv],
    propellant: [0, 1200, 3600, 10000, 28000][hubLv],
    hopperOre: Math.max(150, ORE_RATE[clamp(lunarLevel(c, "extractor"), 0, 4)] * 3),
    hopperIce: Math.max(200, ICE_RATE[clamp(lunarLevel(c, "extractor"), 0, 4)] * 3),
    hopperProp: Math.max(300, ISRU_RATE[clamp(lunarLevel(c, "isru"), 0, 4)] * 3),
    hopperResearch: Math.max(40, SCI_RATE[clamp(lunarLevel(c, "science"), 0, 4)] * 3),
  };
}

export function lunarStandbyIssue(c: LunarColony, kind: LunarKind, standby: boolean) {
  const b = c.buildings.find(building => building.kind === kind);
  if (!c.unlocked || !b || !lunarCanStandby(kind)) return "Facility cannot enter standby.";
  if (!standby && b.standby && lunarPowerBalance(c).net + LUNAR_FACILITIES[kind].powerDelta[b.level - 1] < 0)
    return "More power needed to bring this facility online.";
  return "";
}

export function setLunarStandby(c: LunarColony, kind: LunarKind, standby: boolean) {
  const issue = lunarStandbyIssue(c, kind, standby);
  if (issue) return issue;
  c.buildings.find(b => b.kind === kind)!.standby = standby;
  return "";
}

/** Pause the largest optional draw first, so each recommended action makes progress. */
export function lunarRecoveryLoad(c: LunarColony) {
  if (lunarPowerBalance(c).net >= 0) return undefined;
  return c.buildings.filter(b => !b.standby && lunarCanStandby(b.kind))
    .sort((a, b) => lunarDraw(b) - lunarDraw(a))[0];
}

export function lunarDraw(b: LunarBuilding) {
  return LUNAR_FACILITIES[b.kind].powerDelta[b.level - 1];
}

export function lunarNeedsSurvey(c: LunarColony) {
  if (!c.unlocked) return false;
  if (!lunarLevel(c, "extractor")) {
    const cost = LUNAR_FACILITIES.extractor.costs[0];
    return c.exoticOre < cost.ore || c.waterIce < cost.ice;
  }
  return lunarPowerBalance(c).net < 0 && !lunarRecoveryLoad(c);
}

export function lunarLaunchIssue(c: LunarColony) {
  const pad = c.buildings.find(b => b.kind === "refuel");
  if (!c.unlocked || !pad) return "Build the Moon Pad to launch.";
  if (pad.standby) return "Power on the Moon Pad to launch.";
  if (lunarPowerBalance(c).net < 0) return "Restore grid power to launch.";
  return "";
}

export function tickLunarColony(c: LunarColony, dtSec: number): string {
  if (!c.unlocked || !Number.isFinite(dtSec) || dtSec <= 0) return "";
  const deficit = lunarPowerBalance(c).net < 0;
  c.powerAlert = deficit ? "Lunar outpost power deficit." : "";
  const caps = lunarCaps(c);
  if (lunarNeedsSurvey(c)) {
    c.hoppers.ore = Math.min(caps.hopperOre, c.hoppers.ore + 15 * dtSec / 3600);
    c.hoppers.ice = Math.min(caps.hopperIce, c.hoppers.ice + 20 * dtSec / 3600);
  }
  if (deficit) return c.powerAlert;
  const extLv = lunarLevel(c, "extractor");
  const isruLv = c.buildings.find(b => b.kind === "isru")?.standby ? 0 : lunarLevel(c, "isru");
  const sciLv = c.buildings.find(b => b.kind === "science")?.standby ? 0 : lunarLevel(c, "science");

  if (extLv > 0) {
    c.hoppers.ore = clamp(c.hoppers.ore + (ORE_RATE[extLv] / 3600) * dtSec, 0, caps.hopperOre);
    c.hoppers.ice = clamp(c.hoppers.ice + (ICE_RATE[extLv] / 3600) * dtSec, 0, caps.hopperIce);
  }
  if (isruLv > 0 && c.waterIce > 0) {
    const prod = Math.max(0, Math.min(caps.hopperProp - c.hoppers.propellant, ISRU_RATE[isruLv] * dtSec / 3600));
    const iceNeeded = prod * ICE_PER_PROP;
    const scale = Math.min(1, c.waterIce / Math.max(1e-6, iceNeeded));
    c.waterIce = Math.max(0, c.waterIce - iceNeeded * scale);
    c.hoppers.propellant = clamp(
      c.hoppers.propellant + prod * scale,
      0,
      caps.hopperProp,
    );
  }
  if (sciLv > 0) {
    c.hoppers.research = clamp(
      c.hoppers.research + (SCI_RATE[sciLv] / 3600) * dtSec,
      0,
      caps.hopperResearch,
    );
  }
  return "";
}

export function lunarUpgradePreview(c: LunarColony, kind: LunarKind) {
  const existing = c.buildings.find(b => b.kind === kind);
  const level = existing?.level ?? 0;
  const def = LUNAR_FACILITIES[kind];
  const cost = def.costs[level];
  const grid = lunarPowerBalance(c).net;
  const projected = cost
    ? grid + (existing?.standby ? 0 : def.powerDelta[level] - (existing ? lunarDraw(existing) : 0))
    : grid;
  const standby = !existing && lunarCanStandby(kind) && projected < 0;
  const issues: string[] = [];
  if (!c.unlocked) issues.push("Land on the Moon to establish the outpost");
  if (!cost) issues.push("Maximum level reached");
  else {
    if (kind !== "hub" && level + 1 > lunarLevel(c, "hub")) issues.push(`Requires Hub Lv ${level + 1}`);
    if (c.exoticOre < cost.ore) issues.push(`${Math.ceil(cost.ore - c.exoticOre)} more ore`);
    if (c.waterIce < cost.ice) issues.push(`${Math.ceil(cost.ice - c.waterIce)} more ice`);
    const enablesRecovery = (kind === "extractor" && !existing) || (kind === "hub" && lunarNeedsSurvey(c));
    if (projected < 0 && projected < grid && !standby && !enablesRecovery) {
      const optional = c.buildings.some(b => !b.standby && lunarCanStandby(b.kind));
      issues.push(optional ? "Put optional facilities on standby or add power" : "Upgrade the Solar Array or add power");
    }
  }
  return { cost, level, grid, projected: standby ? grid : projected, standby, issues };
}

export function buildOrUpgradeLunar(c: LunarColony, kind: LunarKind, tile?: LunarTile, expectedLevel?: number): string {
  const { cost, issues, level, standby } = lunarUpgradePreview(c, kind);
  if (expectedLevel !== undefined && level !== expectedLevel) return "This facility has already changed.";
  if (issues.length || !cost) return issues.join(" · ");
  const existing = c.buildings.find(b => b.kind === kind);
  const plot = tile ?? freeLunarPlot(c, kind);
  if (!existing && (!plot || lunarPlacement(c, kind, plot))) return "Choose a clear, empty tile.";
  c.exoticOre -= cost.ore;
  c.waterIce -= cost.ice;
  if (existing) existing.level++;
  else c.buildings.push({ kind, level: 1, tile: { ...plot! }, standby });
  return "";
}

export function moveLunar(c: LunarColony, kind: LunarKind, tile: LunarTile, from: LunarTile) {
  const b = c.buildings.find(building => building.kind === kind);
  if (!c.unlocked || !b || !sameLunarTile(b.tile, from)) return "This facility has already moved.";
  const issue = lunarPlacement(c, kind, tile);
  if (!issue) b.tile = { ...tile };
  return issue;
}

export function collectLunar(
  c: LunarColony,
  kind: LunarKind,
): { text: string; researchGained: number } {
  const caps = lunarCaps(c);
  if (kind === "extractor") {
    const oreTake = Math.min(Math.floor(c.hoppers.ore), Math.max(0, Math.floor(caps.ore - c.exoticOre)));
    const iceTake = Math.min(Math.floor(c.hoppers.ice), Math.max(0, Math.floor(caps.ice - c.waterIce)));
    if (oreTake < 1 && iceTake < 1) return { text: "", researchGained: 0 };
    c.exoticOre += oreTake;
    c.waterIce += iceTake;
    c.hoppers.ore -= oreTake;
    c.hoppers.ice -= iceTake;
    const parts: string[] = [];
    if (oreTake > 0) parts.push(`+${oreTake} Ore`);
    if (iceTake > 0) parts.push(`+${iceTake} Ice`);
    return { text: parts.join(" · "), researchGained: 0 };
  }
  if (kind === "isru") {
    const take = Math.min(
      Math.floor(c.hoppers.propellant),
      Math.floor(caps.propellant - c.propellant),
    );
    if (take < 1) return { text: "", researchGained: 0 };
    c.propellant += take;
    c.hoppers.propellant -= take;
    return { text: `+${take} Lunar Prop`, researchGained: 0 };
  }
  if (kind === "science") {
    const take = Math.floor(c.hoppers.research);
    if (take < 1) return { text: "", researchGained: 0 };
    c.hoppers.research -= take;
    return { text: `+${take} RD`, researchGained: take };
  }
  return { text: "", researchGained: 0 };
}

export function collectAllLunar(c: LunarColony) {
  const results = (["extractor", "isru", "science"] as const).map(kind => collectLunar(c, kind));
  return {
    text: results.map(r => r.text).filter(Boolean).join(" · "),
    researchGained: results[2].researchGained,
  };
}

export function lunarProduction(c: LunarColony) {
  const caps = lunarCaps(c);
  const survey = lunarNeedsSurvey(c);
  const outage = lunarPowerBalance(c).net < 0;
  const active = (kind: LunarKind) => outage || c.buildings.find(b => b.kind === kind)?.standby
    ? 0 : lunarLevel(c, kind);
  const mining = active("extractor");
  const rate = (amount: number, capacity: number, hourly: number) => ({
    amount, capacity, hourly: amount >= capacity ? 0 : hourly,
  });
  return {
    ore: rate(c.hoppers.ore, caps.hopperOre, survey ? 15 : ORE_RATE[mining]),
    ice: rate(c.hoppers.ice, caps.hopperIce, survey ? 20 : ICE_RATE[mining]),
    propellant: rate(c.hoppers.propellant, caps.hopperProp, c.waterIce > 0 ? ISRU_RATE[active("isru")] : 0),
    research: rate(c.hoppers.research, caps.hopperResearch, SCI_RATE[active("science")]),
  };
}

export function lunarBenefit(kind: LunarKind, level: number) {
  switch (kind) {
    case "extractor": return `${ORE_RATE[level]} ore/h · ${ICE_RATE[level]} ice/h`;
    case "isru": return `${ISRU_RATE[level]} propellant/h · uses ${+(ISRU_RATE[level]*ICE_PER_PROP).toFixed(2)} ice/h`;
    case "science": return `${SCI_RATE[level]} RD/h`;
    case "solar": return `${LUNAR_FACILITIES.solar.powerDelta[level-1]} power generated`;
    case "hub": return `Unlocks level ${level} facilities and expands storage`;
    case "refuel": return level === 1 ? "Enables launches from the Moon" : "Launch and refuel on the Moon";
  }
}

export function lunarSuggestion(c: LunarColony): [LunarKind, string] | undefined {
  const level = (kind: LunarKind) => lunarLevel(c,kind);
  const net = lunarPowerBalance(c).net;
  const recovery = lunarRecoveryLoad(c);
  if (net < 0 && recovery) return [recovery.kind,"Use standby to restore power."];
  if (!level("extractor") && lunarNeedsSurvey(c)) return ["hub","Collect survey samples to fund your extractor."];
  if (!level("extractor")) return ["extractor","Start mining ore and water ice."];
  const next = (["isru", "refuel", "science"] as const).find(kind=>!level(kind));
  if (net < 0 || (next && net + LUNAR_FACILITIES[next].powerDelta[0] < 0)) {
    if (level("solar") < level("hub")) return ["solar","Add power for the next facility."];
    if (level("hub") < 4) return ["hub","Unlock a larger solar array."];
  }
  if (next) return [next,LUNAR_FACILITIES[next].role];
  if (level("hub") < 4) return ["hub","Expand storage and raise the facility level limit."];
}
