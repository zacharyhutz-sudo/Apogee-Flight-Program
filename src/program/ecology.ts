import { roll } from "./galaxy.ts";
import type { Colony } from "./stars.ts";
import type { Focus } from "./society.ts";

// Gas fractions use tenths of a percent. The other measures are game indices.
export const systems = {
  basin: {
    name: "Water catchment",
    metal: 35,
    ice: 65,
    detail: "Store runoff for the dry season. Raise the water target by 50.",
  },
  soil: {
    name: "Soil nursery",
    metal: 40,
    ice: 25,
    detail:
      "Restore nutrients in moist soil. Raise the fertility target by 50.",
  },
  air: {
    name: "Air processors",
    metal: 80,
    ice: 35,
    detail: "Capture carbon and release oxygen toward 21% O₂ and 0.2% CO₂.",
  },
  reserve: {
    name: "Wildlife reserve",
    metal: 45,
    ice: 40,
    detail:
      "Reconnect habitats. Wildlife needs water, fertile soil and a suitable atmosphere.",
  },
} as const;
export type Installation = keyof typeof systems;
export const builds = Object.keys(systems) as Installation[];
export type EcoAction =
  | { star: "ecosystem"; id: number; build: Installation }
  | { star: "irrigate"; id: number; enabled: boolean };
type Readings = {
  oxygen: number;
  carbon: number;
  water: number;
  soil: number;
  life: number;
};
export type Ecosystem = Readings & {
  built: Installation[];
  phase: number;
  streak: number;
  irrigating?: boolean;
  spent?: number;
};
export const periods = ["Rainy", "Growing", "Dry", "Recovery"];
export const goals = { oxygen: 180, carbon: 5, water: 50, soil: 45, life: 60 };
const clamp = (v: number) => Math.max(0, Math.min(100, v));
const move = (current: number, target: number, rate: number) =>
  current +
  Math.sign(target - current) * Math.min(rate, Math.abs(target - current));
const terrains: Record<string, number[]> = {
  Desert: [80, 69, 15, 31, 6],
  Ocean: [134, 29, 85, 20, 24],
  Frost: [98, 41, 52, 24, 9],
  Prairie: [178, 6, 57, 65, 35],
};

// Stable local potential after the original two engineering projects.
export function potential(seed: number, id: number, kind: string): Readings {
  if (kind === "Basalt")
    return { oxygen: 0, carbon: 0, water: 0, soil: 0, life: 0 };
  const [o, c, w, s, l] = terrains[kind],
    r = roll(seed, 4500 + id);
  return {
    oxygen: o + (r % 29),
    carbon: c + ((r >>> 5) % 9) - 4,
    water: w + ((r >>> 9) % 24) - 9,
    soil: s + ((r >>> 14) % 25) - 9,
    life: l + ((r >>> 20) % 11),
  };
}
export function baseline(p: Readings, level: number): Ecosystem {
  const scale = (value: number) => Math.round((value * (level + 1)) / 3);
  return {
    oxygen: scale(p.oxygen),
    carbon: p.oxygen ? p.carbon + (2 - level) * 30 : 0,
    water: scale(p.water),
    soil: scale(p.soil),
    life: scale(p.life),
    phase: 0,
    streak: 0,
    built: [],
  };
}
export const airReady = (e: Readings) =>
  e.oxygen >= goals.oxygen && e.carbon <= goals.carbon;
export const fertile = (e: Readings) =>
  e.water >= goals.water && e.soil >= goals.soil;
export const thriving = (e: Readings) =>
  airReady(e) && fertile(e) && e.life >= goals.life;
export const living = (b: Colony) => b.ecosystem?.streak === 3;
export const bonusFood = (b: Colony) => (living(b) ? 4 : 0);
export const bonusScience = (b: Colony) => (living(b) ? 10 : 0);
export function habitability(e: Readings) {
  if (!e.oxygen) return 0;
  const air = Math.min(1, e.oxygen / goals.oxygen, goals.carbon / e.carbon);
  return Math.floor(
    25 *
      (air +
        Math.min(1, e.water / goals.water) +
        Math.min(1, e.soil / goals.soil) +
        Math.min(1, e.life / goals.life)),
  );
}
// A reliable dry-season plan under Balanced focus. Players can take chances
// on rain or use Restoration to reduce their up-front investment.
export function plan(p: Readings) {
  const order = builds.filter(
    (k) =>
      p.oxygen > 0 &&
      (k === "reserve" ||
        (k === "air" && !airReady(p)) ||
        (k === "basin" && p.water - 6 < goals.water) ||
        (k === "soil" && p.soil < goals.soil)),
  );
  const sum = (key: "metal" | "ice") =>
    order.reduce((n, k) => n + systems[k][key], 0);
  return { order, metal: sum("metal"), ice: sum("ice") };
}
export function ecoIssue(b: Colony, p: Readings, key: Installation) {
  if (!p.oxygen) return "The surface cannot hold an atmosphere.";
  if (b.level !== 2) return "Finish both planetary projects first.";
  if (typeof key !== "string" || !Object.hasOwn(systems, key))
    return "Unknown installation.";
  if (b.ecosystem?.built.includes(key)) return "Already built.";
  if (key === "reserve" && !fertile(b.ecosystem ?? p))
    return "Requires 50 water and 45 fertility.";
  return "";
}
export function install(b: Colony, p: Readings, key: Installation) {
  const e = (b.ecosystem ??= baseline(p, b.level));
  b.ice -= systems[key].ice;
  b.metal -= systems[key].metal;
  e.built.push(key);
}
export const irrigationLimit = 20,
  iceReserve = 30;
export function evolve(e: Ecosystem, p: Readings, focus: Focus, ice = 0) {
  const restore = focus === "ecology",
    industrial = focus === "industry";
  const rain = [12, 4, -6, 0][e.phase];
  const moisture =
    p.water +
    rain +
    (e.built.includes("basin") ? 50 : 0) +
    (e.life >= 60 ? 5 : 0);
  e.water = move(e.water, clamp(moisture), 12);
  // Match the rounding used by trade so small frame steps agree with catch-up.
  const available = Math.max(0, Math.floor(ice + 1e-8) - iceReserve);
  e.spent = e.irrigating
    ? Math.min(irrigationLimit, available, Math.max(0, goals.water - e.water))
    : 0;
  e.water += e.spent;
  const nutrients =
    p.soil +
    (e.built.includes("soil") ? 50 : 0) +
    (restore ? 12 : industrial ? -12 : 0);
  e.soil = move(
    e.soil,
    clamp(e.water >= 35 ? nutrients : Math.min(nutrients, 32)),
    restore ? 15 : 9,
  );
  const processor = e.built.includes("air");
  e.oxygen = move(e.oxygen, processor ? 210 : p.oxygen, 22);
  e.carbon = move(
    e.carbon,
    processor ? 2 : Math.max(1, p.carbon - Math.floor(e.life / 30)),
    14,
  );
  const supported = fertile(e) && airReady(e) && e.built.includes("reserve");
  const target = supported
    ? industrial
      ? 48
      : restore
        ? 100
        : 85
    : Math.min(p.life, 40);
  e.life = move(e.life, target, target < e.life ? 5 : restore ? 14 : 9);
  e.streak = thriving(e) ? Math.min(3, e.streak + 1) : 0;
  e.phase = (e.phase + 1) % periods.length;
}
export function validEcosystem(b: Colony, kind: string) {
  const e = b.ecosystem;
  if (e === undefined) return true;
  if (
    !e ||
    b.level !== 2 ||
    kind === "Basalt" ||
    !Array.isArray(e.built) ||
    !e.built.length ||
    e.built.length > builds.length ||
    !e.built.every((k) => typeof k === "string" && Object.hasOwn(systems, k)) ||
    new Set(e.built).size !== e.built.length
  )
    return false;
  const range = (num: number, min: number, max: number) =>
    Number.isInteger(num) && num >= min && num <= max;
  return (
    (e.irrigating === undefined || typeof e.irrigating === "boolean") &&
    (e.spent === undefined || range(e.spent, 0, irrigationLimit)) &&
    range(e.oxygen, 1, 210) &&
    range(e.carbon, 1, 100) &&
    range(e.water, 0, 100) &&
    range(e.soil, 0, 100) &&
    range(e.life, 0, 100) &&
    range(e.phase, 0, 3) &&
    range(e.streak, 0, 3) &&
    (e.life < 60 || e.built.includes("reserve")) &&
    e.streak > 0 === thriving(e)
  );
}
