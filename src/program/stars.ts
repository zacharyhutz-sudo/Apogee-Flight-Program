import {
  type Ecosystem,
  type EcoAction,
  systems,
  ecoIssue,
  install,
  potential,
  evolve,
  validEcosystem,
  bonusScience,
} from "./ecology.ts";
import {
  sectorOf,
  sectorPoint,
  sectorSize,
  limit,
  atlas,
  advanceProbes,
  probeFor,
  probeTime,
  probeCost,
  validAtlas,
  known,
  roll,
  generatedStar,
  type Atlas,
  type SurveyAction,
} from "./galaxy.ts";
import {
  changeSociety,
  civicIssue,
  cycleSeconds,
  industry,
  labs,
  season,
  validSociety,
  type CivicAction,
  type Society,
} from "./society.ts";
import type { Program } from "./program.ts";
import type { Frontier } from "./expeditions.ts";

// Chart version 1. Keep star and planet indices stable in existing saves.
export const stars = [
  { name: "Sol", x: 16, y: 50, color: "#ffe1a0" },
  { name: "Luma", x: 35, y: 21, color: "#ffc48b" },
  { name: "Vesper", x: 38, y: 79, color: "#b0dcff" },
  { name: "Oriel", x: 57, y: 49, color: "#fff0bd" },
  { name: "Ilex", x: 78, y: 20, color: "#ff9c85" },
  { name: "Neris", x: 84, y: 76, color: "#8ef0f3" },
] as const;
export const planetsPerStar = 3;
export const worldCount = (stars.length - 1) * planetsPerStar;
export const home = -1;
export const yard = { metal: 100, ice: 60 };
export const ship = { metal: 120, ice: 90 };
export const buildTime = 60;
export const storage = 180;
export const archive = 96;
export const hulls = [
  "Odyssey",
  "Juniper",
  "Peregrine",
  "Aurora",
  "Solace",
  "Lyra",
  "Kestrel II",
  "Sundial",
  "Venture",
  "Calypso",
  "Ember",
  "Pioneer",
  "Drift",
  "Saffron",
  "Horizon",
];
const climates = [
  {
    kind: "Frost",
    outcomes: [
      "Meltwater feeds a ring of new lakes.",
      "Wetland farms surround a sheltered lake town.",
    ],
    color: "#8bd8fc",
    temp: -58,
    pressure: 17,
    metal: 13,
    ice: 22,
    steps: ["Warm the ice cap", "Seed the wetlands"],
    goal: "Thaw buried lakes and establish a wetland.",
    cost: [85, 25],
    rd: 22,
  },
  {
    kind: "Desert",
    outcomes: [
      "Condensers fill the first reservoirs.",
      "Shelterbelts protect a chain of oasis towns.",
    ],
    color: "#f8b373",
    temp: 38,
    pressure: 32,
    metal: 22,
    ice: 9,
    steps: ["Trap atmospheric water", "Plant a shelterbelt"],
    goal: "Retain water and protect the first woodland.",
    cost: [30, 85],
    rd: 26,
  },
  {
    kind: "Ocean",
    outcomes: [
      "Reef platforms provide solid ground.",
      "Tidal forests shelter a floating port.",
    ],
    color: "#629ef9",
    temp: 11,
    pressure: 77,
    metal: 9,
    ice: 22,
    steps: ["Anchor floating reefs", "Grow tidal forests"],
    goal: "Build up islands along the reef.",
    cost: [80, 35],
    rd: 28,
  },
  {
    kind: "Basalt",
    outcomes: [
      "Lava tubes shelter the construction fleet.",
      "A sealed city grows below the airless surface.",
    ],
    color: "#b3aeda",
    temp: -97,
    pressure: 0,
    metal: 24,
    ice: 10,
    steps: ["Excavate lava tubes", "Seal garden caverns"],
    goal: "Airless surface. Develop a sealed underground city.",
    cost: [55, 65],
    rd: 32,
  },
  {
    kind: "Prairie",
    outcomes: [
      "Root networks hold the topsoil in place.",
      "Grasslands supply a farming settlement.",
    ],
    color: "#b4d781",
    temp: 3,
    pressure: 62,
    metal: 15,
    ice: 15,
    steps: ["Stabilize the soil", "Restore grasslands"],
    goal: "Expand the temperate zone with native ground cover.",
    cost: [35, 35],
    rd: 18,
  },
] as const;
export const kits = {
  foundry: { name: "Foundry", metal: 80, ice: 30 },
  reservoir: { name: "Reservoir", metal: 30, ice: 80 },
} as const;
export type Kit = keyof typeof kits;
export type Voyage = { from: number; kit: Kit; left: number };
export type Colony = {
  ecosystem?: Ecosystem;
  society?: Society;
  metal: number;
  ice: number;
  yard: boolean;
  level: number;
  work: number;
  data: number;
};
export type Site = { flight: Voyage } | { base: Colony };
export type Network = {
  firstLiving?: number;
  // A later drought cannot erase a world's first sustained biosphere.
  gardens?: number[];
  atlas?: Atlas;
  elapsed?: number;
  seed: number;
  sites: (Site | null)[];
};
export type StarAction =
  | EcoAction
  | SurveyAction
  | CivicAction
  | { star: "yard" | "project"; id: number }
  | { star: "launch"; id: number; from: number; kit: Kit }
  | { star: "download" };

const validId = (id: number) => Number.isInteger(id) && id >= 0 && id < limit;
export const system = (id: number) => Math.floor(id / planetsPerStar) + 1;
export const starAt = (index: number, seed: number) =>
  stars[index] ?? generatedStar(seed, index);
export const label = (id: number, seed = 0) =>
  id === home
    ? "Callisto"
    : starAt(system(id), seed).name + " " + ["b", "c", "d"][id % 3];
export const vesselName = (id: number) =>
  hulls[id % 15] + (id >= 15 ? " " + (sectorOf(id) + 1) : "");

// Rotate the biome list per system so no three siblings are alike.
export function planet(seed: number, id: number) {
  const orbit = id % 3,
    remote = id >= sectorSize;
  // Retain the five original climate sequences. Elsewhere each star
  // rolls its own first climate and step, with no repeated sibling.
  const start = remote
    ? roll(seed, 3500 + system(id)) % 5
    : (roll(seed, 0) % 5) + system(id) * 2;
  const index = (start + orbit * (1 + (roll(seed, system(id)) % 4))) % 5;
  const c = climates[index];
  const n = roll(seed, 100 + id);
  const gravity = remote ? 35 + (n % 146) : 55 + (n % 91);
  const geology = remote ? roll(seed, 2300 + id) : 0;
  const richness = geology % 6;
  const trait = [
    "Standard terrain",
    "Metal seams",
    "Ice shelves",
    c.kind === "Basalt" ? "Meteor belt" : "Storm belt",
    "Rare crystals",
    c.kind === "Basalt" ? "Stable crust" : "Mild seasons",
  ][richness];
  const extra = remote ? (geology >>> 12) % 36 : 0;
  return {
    ...c,
    gravity,
    trait,
    cost: [
      c.cost[0] + extra + (richness === 3 ? 20 : 0),
      c.cost[1] + (remote ? (geology >>> 18) % 36 : 0),
    ] as const,
    rd: c.rd + (richness === 4 ? 22 : richness === 3 ? 14 : 0),
    temperature: c.temp + ((n >>> 8) % 9) - 4,
    metal:
      c.metal +
      ((n >>> 16) % 5) +
      (richness === 1 ? 14 : richness === 3 ? 8 : 0),
    ice: c.ice + ((n >>> 20) % 5) + (richness === 2 ? 14 : 0),
    pressure: c.pressure ? c.pressure + ((n >>> 24) % 6) : 0,
    duration:
      120 +
      Math.floor(gravity / 5) * 5 +
      (richness === 3 ? 180 : richness === 5 ? -70 : 0),
  };
}

// Surface engineering changes the scarce resource first. Sealed worlds
// gain capacity below ground while the exposed surface stays airless.
export function landscape(seed: number, id: number, level: number) {
  const c = planet(seed, id);
  const stage = level / 2;
  const exposed = c.kind === "Basalt";
  const target = c.kind === "Frost" ? 6 : c.kind === "Desert" ? 24 : 14;
  const extraMetal = c.metal < c.ice ? 8 : 3;
  return {
    ...c,
    temperature: exposed
      ? c.temperature
      : Math.round(c.temperature + (target - c.temperature) * stage),
    pressure: exposed ? 0 : Math.round(c.pressure + (85 - c.pressure) * stage),
    metal: c.metal + level * extraMetal,
    ice: c.ice + level * (11 - extraMetal),
    description: level ? c.outcomes[level - 1] : c.goal,
  };
}
export function distance(from: number, id: number, seed = 0) {
  const a = starAt(system(from), seed),
    b = starAt(system(id), seed);
  if (sectorOf(from) !== sectorOf(id)) {
    const x = sectorPoint(seed, sectorOf(from)),
      y = sectorPoint(seed, sectorOf(id));
    return (
      Math.round(
        10 *
          Math.hypot(x.x - y.x + (a.x - b.x) / 5, x.y - y.y + (a.y - b.y) / 10),
      ) / 10
    );
  }
  return Math.round(Math.hypot((a.x - b.x) * 2, a.y - b.y)) / 10;
}
export function travel(from: number, id: number, seed = 0) {
  return system(from) === system(id)
    ? 45
    : Math.round(distance(from, id, seed) * 30);
}
export function colony(n: Network | undefined, id: number) {
  const s = n?.sites[id];
  return s && typeof s === "object" && "base" in s ? s.base : undefined;
}
export function yards(n: Network) {
  return [home, ...n.sites.flatMap((_, i) => (colony(n, i)?.yard ? [i] : []))];
}
export function flights(n?: Network) {
  return (
    n?.sites.flatMap((s, id) =>
      s && "flight" in s ? [{ ...s.flight, id }] : [],
    ) ?? []
  );
}
export function stock(f: Frontier, id: number) {
  return id === home ? f.outer : colony(f.stars, id);
}
export function project(n: Network, id: number) {
  const b = colony(n, id);
  if (!b || b.level >= 2) return;
  const c = planet(n.seed, id);
  return {
    name: c.steps[b.level],
    metal: b.level ? 65 : c.cost[0],
    ice: b.level ? 60 : c.cost[1],
    seconds: c.duration + 60 * b.level,
  };
}
export function science(b: Colony, id: number, seed: number) {
  const rate = planet(seed, id).rd;
  return (
    (b.level === 2 ? rate : b.level === 1 ? 12 : 6) + labs(b) + bonusScience(b)
  );
}
export function returns(n: Network) {
  let ready = 0,
    rate = 0;
  n.sites.forEach((s, id) => {
    if (s && "base" in s) {
      ready += Math.floor(s.base.data);
      rate += science(s.base, id, n.seed);
    }
  });
  return { ready, rate };
}
export function deficit(
  wallet: { metal: number; ice: number },
  cost: { metal: number; ice: number },
) {
  const missing = (["metal", "ice"] as const)
    .filter((k) => wallet[k] < cost[k])
    .map((k) => Math.ceil(cost[k] - wallet[k]) + " " + k);
  return missing.length ? "Need " + missing.join(" and ") + " more." : "";
}
export function starIssue(f: Frontier, a: StarAction) {
  if (!f.outer?.crew) return "Settle Callisto first.";
  const n = f.stars;
  if (a.star === "yard" && a.id === home)
    return n ? "Shipyard already operational." : deficit(f.outer, yard);
  if (!n) return "Build the Callisto shipyard first.";
  if (a.star === "download")
    return returns(n).ready ? "" : "No research ready.";
  if (!validId(a.id)) return "Invalid world.";
  if (a.star === "probe") {
    if (known(n, a.id)) return "System already charted.";
    if (probeFor(n, a.id)) return "Probe already en route.";
    if (n.atlas?.probes.length === 2) return "Both probe channels are busy.";
    return deficit(f.outer, probeCost);
  }
  if (!known(n, a.id)) return "Survey this system first.";
  if (a.star === "pin")
    return n.atlas?.pins.length === 3 && !n.atlas.pins.includes(a.id)
      ? "Unpin a world to make room."
      : "";
  if (a.star === "civic") return civicIssue(n, a);
  if (a.star === "launch") {
    if (n.sites[a.id]) return "Destination already assigned.";
    if (!yards(n).includes(a.from) || !Object.hasOwn(kits, a.kit))
      return "Invalid launch plan.";
    if (
      flights(n).some(
        (v) => v.from === a.from && v.left > travel(v.from, v.id, n.seed),
      )
    )
      return "Shipyard occupied.";
    return deficit(stock(f, a.from)!, ship);
  }
  const b = colony(n, a.id);
  if (!b) return "Establish a colony first.";
  if (a.star === "irrigate")
    return b.ecosystem && typeof a.enabled === "boolean"
      ? ""
      : "Build a biosphere installation first.";
  if (a.star === "ecosystem")
    return (
      ecoIssue(
        b,
        potential(n.seed, a.id, planet(n.seed, a.id).kind),
        a.build,
      ) || deficit(b, systems[a.build])
    );
  if (a.star === "yard")
    return b.yard ? "Shipyard already operational." : deficit(b, yard);
  const work = project(n, a.id);
  return a.star === "project" && work && !b.work
    ? deficit(b, work)
    : "Project unavailable.";
}

export function starOrder(p: Program, a: StarAction) {
  const f = p.frontier;
  if (!f) return "Settle Callisto first.";
  const error = starIssue(f, a);
  if (error) return error;
  if (a.star === "probe" || a.star === "pin") {
    const n = f.stars!,
      g = (n.atlas ??= atlas(true));
    if (a.star === "pin") {
      if (g.pins.includes(a.id)) g.pins = g.pins.filter((i) => i !== a.id);
      else g.pins.push(a.id);
    } else {
      f.outer!.metal -= probeCost.metal;
      f.outer!.ice -= probeCost.ice;
      while (n.sites.length <= a.id)
        n.sites.push(...Array(sectorSize).fill(null));
      g.probes.push({ id: a.id - (a.id % 3), left: probeTime(a.id) });
    }
    return "";
  }
  if (a.star === "irrigate") {
    colony(f.stars, a.id)!.ecosystem!.irrigating = a.enabled;
    return "";
  }
  if (a.star === "ecosystem") {
    const n = f.stars!;
    install(
      colony(n, a.id)!,
      potential(n.seed, a.id, planet(n.seed, a.id).kind),
      a.build,
    );
    return "";
  }
  if (a.star === "civic") {
    changeSociety(f.stars!, a);
    return "";
  }
  if (a.star === "download") {
    for (const site of f.stars!.sites)
      if (site && "base" in site) {
        const amount = Math.floor(site.base.data);
        p.research += amount;
        site.base.data -= amount;
      }
  } else {
    const wallet = stock(f, a.star === "launch" ? a.from : a.id)!;
    const cost =
      a.star === "launch"
        ? ship
        : a.star === "yard"
          ? yard
          : project(f.stars!, a.id)!;
    wallet.metal -= cost.metal;
    wallet.ice -= cost.ice;
    if (a.star === "launch") {
      f.stars!.sites[a.id] = {
        flight: {
          from: a.from,
          kit: a.kit,
          left: buildTime + travel(a.from, a.id, f.stars!.seed),
        },
      };
    } else if (a.star === "project") {
      colony(f.stars, a.id)!.work = project(f.stars!, a.id)!.seconds;
    } else if (a.id === home) {
      f.stars = {
        atlas: atlas(),
        seed: Math.floor(Math.random() * 4294967296),
        sites: Array(worldCount).fill(null),
      };
    } else colony(f.stars, a.id)!.yard = true;
  }
  return "";
}

function recordGarden(n: Network, id: number) {
  n.firstLiving ??= id;
  n.gardens ??= [n.firstLiving];
  if (!n.gardens.includes(id)) n.gardens.push(id);
}

// Older saves tracked only the first world. Recover other verifiable records on load.
export function importGardens(n: Network) {
  if (n.firstLiving !== undefined) recordGarden(n, n.firstLiving);
  n.sites.forEach((s, id) => {
    if (s && "base" in s && s.base.ecosystem?.streak === 3) recordGarden(n, id);
  });
}

// Integrate only the interval after arrival. Split research at project completion.
export function advanceStars(n: Network | undefined, seconds: number) {
  if (!n || !Number.isFinite(seconds) || seconds <= 0) return;
  advanceProbes(n, seconds);
  let elapsed = n.elapsed ?? 0;
  // Most live frames only need production. Resolve climates once per catch-up.
  let kinds: string[] | undefined;
  let active:
    | { id: number; base: Colony; terrain: ReturnType<typeof potential> }[]
    | undefined;
  while (seconds > 0) {
    const dt = Math.min(cycleSeconds - elapsed, seconds);
    advanceInterval(n, dt);
    elapsed += dt;
    seconds -= dt;
    if (elapsed >= cycleSeconds) {
      kinds ??= n.sites.map((s, id) => (s ? planet(n.seed, id).kind : ""));
      // Orders cannot change during catch-up. Only commissioned ecosystems tick.
      active ??= n.sites.flatMap((site, id) =>
        site && "base" in site && site.base.ecosystem
          ? [{ id, base: site.base, terrain: potential(n.seed, id, kinds![id]) }]
          : [],
      );
      for (const { id, base, terrain } of active) {
        const e = base.ecosystem!;
        evolve(e, terrain, base.society?.focus ?? "balanced", base.ice);
        if (e.streak === 3) recordGarden(n, id);
        base.ice -= e.spent ?? 0;
      }
      season(n, kinds, storage);
      elapsed = 0;
    }
  }
  n.elapsed = elapsed;
}
function advanceInterval(n: Network, seconds: number) {
  const seed = n.seed;
  n.sites.forEach((s, id) => {
    if (!s) return;
    let dt = seconds;
    if ("flight" in s) {
      const v = s.flight;
      if (dt < v.left) {
        v.left -= dt;
        return;
      }
      dt -= v.left;
      const k = kits[v.kit];
      s = n.sites[id] = {
        base: {
          metal: k.metal,
          ice: k.ice,
          yard: false,
          level: 0,
          work: 0,
          data: 0,
        },
      };
    }
    const b = s.base;
    function produce(interval: number) {
      // Full stores can still trade and grow on the seasonal clock.
      if (
        !interval ||
        (b.metal === storage && b.ice === storage && b.data === archive)
      )
        return;
      const c = landscape(seed, id, b.level);
      b.metal = Math.min(
        storage,
        b.metal + (interval * (c.metal + industry(b))) / 60,
      );
      b.ice = Math.min(storage, b.ice + (interval * c.ice) / 60);
      b.data = Math.min(
        archive,
        b.data + (interval * science(b, id, seed)) / 3600,
      );
    }
    const before = Math.min(b.work, dt);
    produce(before);
    if (b.work > 0) {
      b.work -= before;
      if (!b.work) b.level++;
    }
    produce(dt - before);
  });
}

export function validNetwork(n: Network) {
  if (
    !n ||
    (n.elapsed !== undefined &&
      (!Number.isFinite(n.elapsed) ||
        n.elapsed < 0 ||
        n.elapsed >= cycleSeconds)) ||
    !Number.isInteger(n.seed) ||
    n.seed < 0 ||
    n.seed >= 4294967296 ||
    !Array.isArray(n.sites) ||
    !n.sites.length ||
    n.sites.length > limit ||
    n.sites.length % sectorSize !== 0 ||
    (n.firstLiving !== undefined && (!validId(n.firstLiving) || !colony(n, n.firstLiving)?.ecosystem)) ||
    (n.gardens !== undefined && (!Array.isArray(n.gardens) || !n.gardens.length ||
      n.gardens.length > n.sites.length || n.gardens[0] !== n.firstLiving ||
      new Set(n.gardens).size !== n.gardens.length ||
      !n.gardens.every(id => validId(id) && !!colony(n, id)?.ecosystem))) ||
    !validAtlas(n)
  )
    return false;
  const building = new Set<number>();
  for (const [id, s] of n.sites.entries()) {
    if (s === null) continue;
    if (!s || typeof s !== "object" || "flight" in s === "base" in s)
      return false;
    if ("base" in s) {
      const b = s.base;
      if (
        !b ||
        !validSociety(n, id, b) ||
        !validEcosystem(b, planet(n.seed, id).kind) ||
        typeof b.yard !== "boolean" ||
        ![0, 1, 2].includes(b.level) ||
        ![b.metal, b.ice, b.work, b.data].every(
          (x) => Number.isFinite(x) && x >= 0,
        ) ||
        b.metal > storage ||
        b.ice > storage ||
        b.data > archive ||
        b.work > (project(n, id)?.seconds ?? 0)
      )
        return false;
    } else {
      const v = s.flight;
      if (
        !v ||
        !(v.from === home || (validId(v.from) && v.from < n.sites.length)) ||
        typeof v.kit !== "string" ||
        !Object.hasOwn(kits, v.kit) ||
        !Number.isFinite(v.left) ||
        v.left <= 0 ||
        v.left > travel(v.from, id, n.seed) + buildTime
      )
        return false;
      if (v.left > travel(v.from, id, n.seed)) {
        if (building.has(v.from)) return false;
        building.add(v.from);
      }
    }
  }
  return flights(n).every(
    (v) => v.from === home || colony(n, v.from)?.yard === true,
  );
}
