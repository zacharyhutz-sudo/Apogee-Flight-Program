import {bonusFood} from "./ecology.ts";
import type { Colony, Network } from "./stars.ts";

export const cycleSeconds = 120;
export const pantry = 100;
export const cargos = ["food", "metal", "ice"] as const;
export type Cargo = (typeof cargos)[number];
export const focuses = {
  balanced: { name: "Balanced", detail: "Recover 2 stability each season." },
  farming: {
    name: "Farming",
    detail: "Harvest 8 extra food. Recover 1 stability each season.",
  },
  industry: {
    name: "Industry",
    detail: "Produce 8 extra metal/min. Lose 3 stability each season.",
  },
  science: {
    name: "Research",
    detail: "Earn 12 extra RD/h. Lose 1 stability each season.",
  },
  ecology: { name: "Restoration", detail: "Recover 10 stability each season." },
} as const;
export type Focus = keyof typeof focuses;
type Route = { to: number; cargo: Cargo; last: number; total: number };
export type Society = {
  people: number;
  food: number;
  stability: number;
  farms: number;
  focus: Focus;
  paused?: boolean;
  growth: number;
  shortage: boolean;
  route: Route | null;
};
export type CivicAction =
  | { star: "civic"; id: number; action: "farm" | "stop" | "growth" }
  | { star: "civic"; id: number; action: "focus"; focus: Focus }
  | { star: "civic"; id: number; action: "route"; to: number; cargo: Cargo };

export function founding(): Society {
  return {
    people: 12,
    food: 36,
    stability: 80,
    farms: 0,
    focus: "balanced",
    growth: 0,
    shortage: false,
    route: null,
  };
}
export const community = (b: Colony) => b.society ?? founding();
export const farmCost = (level: number) => ({
  metal: 35 + 15 * level,
  ice: 25 + 10 * level,
});
export const housing = (level: number, farms: number) =>
  20 + 8 * (level + farms);
export const reserve = (cargo: Cargo) => (cargo === "food" ? 20 : 30);
export const shipment = (cargo: Cargo) => (cargo === "food" ? 8 : 20);
export const safe = (b: Colony) =>
  !b.society?.shortage && (b.society?.stability ?? 80) >= 40;
export const industry = (b: Colony) =>
  b.society?.focus === "industry" && safe(b) ? 8 : 0;
export const labs = (b: Colony) =>
  safe(b) && b.society
    ? (b.society.people - 12) / 4 + (b.society.focus === "science" ? 12 : 0)
    : 0;

export const nativeFood = (kind: string) =>
  kind === "Prairie" ? 6 : kind === "Ocean" ? 5 : kind === "Basalt" ? 3 : 4;

export function outlook(b: Colony, kind: string) {
  const s = community(b);
  const yieldBase = nativeFood(kind) + b.level + bonusFood(b) + s.farms * 4 + (s.focus === "farming" ? 8 : 0);
  const harvest = s.stability < 40 ? Math.floor(yieldBase / 2) : yieldBase;
  const demand = Math.ceil(s.people / 4);
  return {
    harvest,
    demand,
    capacity: housing(b.level, s.farms),
    net: harvest - demand,
  };
}
function baseAt(n: Network, id: number) {
  const s = n.sites[id];
  return s && "base" in s ? s.base : undefined;
}
export function civicIssue(n: Network, a: CivicAction) {
  const b = baseAt(n, a.id);
  if (!b) return "Settle this world first.";
  const s = community(b);
  switch (a.action) {
    case "farm": {
      if (s.farms >= 2) return "Both greenhouses built.";
      const cost = farmCost(s.farms);
      return b.metal < cost.metal || b.ice < cost.ice
        ? "Wait for more local metal and ice."
        : "";
    }
    case "focus":
      return typeof a.focus === "string" && Object.hasOwn(focuses, a.focus)
        ? ""
        : "Unknown specialization.";
    case "growth":
      return "";
    case "stop":
      return s.route ? "" : "No route to stop.";
    case "route":
      if (
        !Number.isInteger(a.to) ||
        a.to === a.id ||
        !baseAt(n, a.to) ||
        !cargos.includes(a.cargo)
      )
        return "Choose another colony and cargo.";
      return s.route ? "Stop the current route first." : "";
    default:
      return "Unknown colony order.";
  }
}

export function changeSociety(n: Network, a: CivicAction) {
  const b = baseAt(n, a.id)!;
  const s = (b.society ??= founding());
  switch (a.action) {
    case "farm": {
      const cost = farmCost(s.farms);
      b.metal -= cost.metal;
      b.ice -= cost.ice;
      s.farms++;
      break;
    }
    case "focus":
      s.focus = a.focus;
      break;
    case "route":
      s.route = { to: a.to, cargo: a.cargo, last: 0, total: 0 };
      break;
    case "growth":
      s.paused = !s.paused;
      s.growth = 0;
      break;
    case "stop":
      s.route = null;
      break;
  }
}

function balance(b: Colony, k: Cargo) {
  return k === "food" ? b.society!.food : b[k];
}
function adjust(b: Colony, k: Cargo, amount: number) {
  if (k === "food") b.society!.food += amount;
  else b[k] += amount;
}

// One seasonal exchange. Reserve all deliveries before crediting receivers,
// so incoming goods cannot be forwarded again in the same season.
export function season(n: Network, kinds: string[], capacity: number) {
  const incoming = new Map<Colony, Record<Cargo, number>>();
  n.sites.forEach((site, id) => {
    if (!site || !("base" in site)) return;
    const b = site.base,
      s = (b.society ??= founding());
    // Remove floating-point noise before rounding exports to whole units.
    // A full season of small frames and one catch-up step must agree.
    for (const k of ["metal", "ice"] as const) {
      const nearest = Math.round(b[k]);
      if (Math.abs(b[k] - nearest) < 1e-8) b[k] = nearest;
    }
    s.food = Math.min(pantry, s.food + outlook(b, kinds[id]).harvest);
  });
  n.sites.forEach((site) => {
    if (!site || !("base" in site)) return;
    const b = site.base,
      s = b.society!;
    const demand = Math.ceil(s.people / 4);
    const r = s.route;
    if (!r) return;
    const target = baseAt(n, r.to)!;
    const queued = incoming.get(target) ?? { food: 0, ice: 0, metal: 0 };
    incoming.set(target, queued);
    const space =
      (r.cargo === "food" ? pantry : capacity) -
      balance(target, r.cargo) -
      queued[r.cargo];
    const excess =
      balance(b, r.cargo) -
      reserve(r.cargo) -
      (r.cargo === "food" ? demand : 0);
    r.last = Math.max(
      0,
      Math.floor(Math.min(shipment(r.cargo), space, excess)),
    );
    r.total += r.last;
    adjust(b, r.cargo, -r.last);
    queued[r.cargo] += r.last;
  });
  for (const [target, amounts] of incoming)
    for (const k of cargos) adjust(target, k, amounts[k]);

  n.sites.forEach((site, id) => {
    if (!site || !("base" in site)) return;
    const b = site.base,
      s = b.society!;
    const { demand, capacity: limit } = outlook(b, kinds[id]);
    s.shortage = s.food < demand;
    s.food = Math.max(0, s.food - demand);
    const delta = {
      balanced: 2,
      farming: 1,
      industry: -3,
      science: -1,
      ecology: 10,
    }[s.focus];
    s.stability = Math.max(0, Math.min(100, s.stability + delta));
    if (!s.paused && s.people < limit && s.food >= 20 && safe(b)) {
      if (++s.growth === 2) {
        s.people += 4;
        s.growth = 0;
      }
    } else s.growth = 0;
  });
}

export function validSociety(n: Network, id: number, b: Colony) {
  if (b.society === undefined) return true;
  const s = b.society;
  if (
    !s ||
    (s.paused !== undefined && typeof s.paused !== "boolean") ||
    ![0, 1, 2].includes(s.farms) ||
    ![0, 1].includes(s.growth) ||
    !Number.isInteger(s.people) ||
    s.people % 4 ||
    s.people < 12 ||
    s.people > housing(b.level, s.farms) ||
    !Number.isInteger(s.food) ||
    s.food < 0 ||
    s.food > pantry ||
    !Number.isInteger(s.stability) ||
    s.stability < 0 ||
    s.stability > 100 ||
    typeof s.shortage !== "boolean" ||
    typeof s.focus !== "string" ||
    !Object.hasOwn(focuses, s.focus)
  )
    return false;
  const r = s.route;
  if (r === null) return true;
  if (
    !r ||
    !Number.isInteger(r.to) ||
    r.to === id ||
    !cargos.includes(r.cargo) ||
    !Number.isInteger(r.last) ||
    r.last < 0 ||
    r.last > shipment(r.cargo) ||
    !Number.isSafeInteger(r.total) ||
    r.total < r.last
  )
    return false;
  const target = n.sites[r.to];
  return !!target && typeof target === "object" && "base" in target;
}
