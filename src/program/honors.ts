import { CONTRACT_JOBS, type Program } from "./program.ts";
import { sectorSize } from "./galaxy.ts";

export const finaleResearch = 500;

export function honors(p: Program) {
  const flights = CONTRACT_JOBS.filter(k => p.completed[k] > 0).length;
  const moon = p.traverses?.moon?.maps ?? [];
  const mars = p.traverses?.mars?.maps ?? [];
  const count = (maps: typeof moon) => maps.reduce((n, s) => n + s.banked.length, 0);
  const posts = Math.max(0, ...[...moon, ...mars].map(s => Object.keys(s.posts).length));
  const network = p.frontier?.stars;
  const sites = network?.sites ?? [];
  const bases = sites.filter(s => s && "base" in s).length;
  const gardens = network?.gardens?.length ?? Number(network?.firstLiving !== undefined);
  const medal = (id: string, title: string, goal: string, progress: number, total: number, rd: number) =>
    ({id, title, goal, progress: Math.min(progress, total), total, rd, earned: progress >= total});
  return [
    medal("wings", "Pilot wings", "Complete three different fixed contracts.", flights, 3, 10),
    medal("patches", "Flight jacket", "Earn every fixed contract patch.", flights, CONTRACT_JOBS.length, 40),
    medal("meridian", "Station chief", "Build all five Meridian modules.", p.fleet?.built.length ?? 0, 5, 30),
    medal("aurora", "Lifeline", "Dock with Aurora and return its crew safely.", Number(!!p.fleet?.rescued), 1, 30),
    medal("moon", "Moon rocks", "Bring six lunar samples back to the lander.", count(moon), 6, 15),
    medal("mars", "Red dust", "Bring six Martian samples back to the lander.", count(mars), 6, 20),
    medal("camp", "Field station", "Install all three rover upgrades in a single sector.", posts, 3, 25),
    medal("atlas", "Surface atlas", "Return all 36 samples from the Moon and Mars.", count(moon) + count(mars), 36, 80),
    medal("settle", "Three horizons", "Establish three colonies beyond Sol.", bases, 3, 60),
    medal("yard", "Star builder", "Build a shipyard outside Sol.", Number(sites.some(s => s && "base" in s && s.base.yard)), 1, 50),
    medal("veil", "Far shores", "Land a colony ship outside the Home sector.", Number(sites.some((s, i) => i >= sectorSize && s && "base" in s)), 1, 80),
    medal("gardens", "Three gardens", "Sustain life for three harvests on each of three worlds.", gardens, 3, 150),
  ];
}

export type Medal = ReturnType<typeof honors>[number];

export function validHonors(p: Program, chapterCount: number) {
  const book = p.campaign;
  if (!book || (book.medals === undefined && book.finale === undefined)) return true;
  const ids = book.medals;
  const list = honors(p);
  return Array.isArray(ids) && ids.length <= list.length && new Set(ids).size === ids.length &&
    ids.every(id => list.some(m => m.id === id && m.earned)) &&
    (book.finale === undefined || (book.finale === true && ids.length === list.length &&
      book.earned.length === chapterCount));
}
