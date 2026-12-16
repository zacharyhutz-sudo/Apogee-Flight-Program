import type { Network } from "./stars.ts";

// Stable coordinates use a sector index and a local star index. All IDs
// below 15 retain the original physical properties and travel distances.
export const sectorNames = [
  "Home",
  "Veil",
  "Shoal",
  "Beacon",
  "Corona",
  "Lyric",
  "Glade",
  "Frostline",
  "Ember",
  "Arc",
  "Dawn",
  "Halo",
];
export const sectorSize = 15,
  limit = sectorSize * sectorNames.length;
export const sectorOf = (id: number) =>
  Math.max(0, Math.floor(id / sectorSize));
export const probeCost = { metal: 15, ice: 12 };
export type Atlas = {
  charted: number[];
  pins: number[];
  probes: { id: number; left: number }[];
};
export type SurveyAction = { star: "probe" | "pin"; id: number };
export function atlas(legacy = false): Atlas {
  return {
    charted: Array.from({ length: legacy ? 5 : 1 }, (_, i) => i + 1),
    pins: [],
    probes: [],
  };
}
export const known = (n: Network, id: number) =>
  id < 0 ||
  (n.atlas
    ? n.atlas.charted.includes(Math.floor(id / 3) + 1)
    : id < sectorSize);

export function roll(seed: number, key: number) {
  let n = (seed + Math.imul(key + 1, 0x9e3779b9)) >>> 0;
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return (n ^ (n >>> 16)) >>> 0;
}
const prefix = [
  "Ae",
  "Ca",
  "El",
  "Fa",
  "Io",
  "Ko",
  "Lu",
  "Ny",
  "Or",
  "Py",
  "Sy",
  "Va",
  "Ze",
];
const suffix = [
  "ra",
  "lis",
  "vo",
  "na",
  "don",
  "tis",
  "raé",
  "nor",
  "vek",
  "lya",
  "re",
  "mar",
  "nus",
];
const slots = [
  [17, 27],
  [49, 20],
  [81, 30],
  [29, 71],
  [68, 72],
];
const colors = ["#ff9982", "#bceaff", "#ffdc91", "#e0caff", "#f6fafb"];

export function sectorPoint(seed: number, i: number) {
  // Sol sits in the central band. Permute the remaining 11 slots.
  const pos = ((i - 1) * 7 + (roll(seed, 3041) % 11)) % 11;
  const slot = i === 0 ? 5 : pos >= 5 ? pos + 1 : pos;
  return {
    x: ((slot % 4) - 1) * 28 + (i ? (roll(seed, 900 + i) % 5) - 2 : 0),
    y:
      (Math.floor(slot / 4) - 1) * 26 + (i ? (roll(seed, 990 + i) % 5) - 2 : 0),
  };
}
export function generatedStar(seed: number, index: number) {
  const i = index - 6;
  // An index permutation modulo 169 keeps names unique within a chart.
  const key = ((roll(seed, 543) % 169) + i * 31) % 169;
  const name = prefix[key % 13] + suffix[Math.floor(key / 13)];
  const v = roll(seed, 700 + index);
  const slot = slots[((i % 5) + (roll(seed, 300 + Math.floor(i / 5)) % 5)) % 5];
  return {
    name,
    x: slot[0] + (v % 7) - 3,
    y: slot[1] + ((v >>> 8) % 9) - 4,
    color: colors[(v >>> 17) % 5],
  };
}
export function probeTime(id: number) {
  return 45 + 15 * sectorOf(id);
}
export function probeFor(n: Network, id: number) {
  return n.atlas?.probes.find(
    (p) => Math.floor(p.id / 3) === Math.floor(id / 3),
  );
}
export function advanceProbes(n: Network, seconds: number) {
  const a = n.atlas;
  if (!a?.probes.length) return;
  // Preserve discovery order when both probes finish during one absence.
  if (a.probes.length === 2 && a.probes.every((p) => p.left <= seconds))
    a.probes.sort((p, q) => p.left - q.left);
  a.probes = a.probes.filter((p) => {
    p.left -= seconds;
    if (p.left > 0) return true;
    a.charted.push(Math.floor(p.id / 3) + 1);
    return false;
  });
}
export function validAtlas(n: Network) {
  const a = n.atlas;
  if (a === undefined) return n.sites.length === sectorSize;
  if (
    !a ||
    !Array.isArray(a.charted) ||
    !Array.isArray(a.pins) ||
    !Array.isArray(a.probes) ||
    !a.charted.includes(1) ||
    a.pins.length > 3 ||
    a.probes.length > 2 ||
    new Set(a.charted).size !== a.charted.length ||
    new Set(a.pins).size !== a.pins.length
  )
    return false;
  if (
    !a.charted.every(
      (i) => Number.isInteger(i) && i > 0 && i <= n.sites.length / 3,
    ) ||
    !a.pins.every(
      (i) => Number.isInteger(i) && i >= 0 && i < n.sites.length && known(n, i),
    )
  )
    return false;
  const seen = new Set<number>();
  for (const p of a.probes) {
    if (
      !p ||
      !Number.isInteger(p.id) ||
      p.id < 0 ||
      p.id >= n.sites.length ||
      p.id % 3 ||
      known(n, p.id) ||
      seen.has(p.id) ||
      !Number.isFinite(p.left) ||
      p.left <= 0 ||
      p.left > probeTime(p.id)
    )
      return false;
    seen.add(p.id);
  }
  return n.sites.every((s, i) => s === null || known(n, i));
}
