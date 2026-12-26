import {
  G0, MU, R, MOON_SOI, bodyParams, initial, mass, orbit, radius, stable,
  stagesOf, surfaceVelocity, type Flight,
} from "./flight.ts";
import { apsisTime, coast } from "./coast.ts";
import type { Program } from "../program/program.ts";

const tau = Math.PI * 2;
export const depotRadius = R + 90000;
export const capacity = 6000;
export const podRadius = R + 115000;
export const orbitTime = (f: Flight) => f.t + (f.orbitEpoch ?? 0);
export function stationAngle(t: number, rescue = false) {
  const r = rescue ? podRadius : depotRadius;
  return ((rescue ? 4.2 : 1.25) + t * Math.sqrt(MU / r ** 3)) % tau;
}
export const stock = (p: Program, f: Flight) =>
  (p.sortie === "practice" ? f.practiceStock : p.stationFuel) ?? capacity;

export function trainer() {
  const f = initial();
  f.status = "flying";
  f.x = R + 60000;
  f.y = f.vx = f.throttle = f.fuel[0] = 0;
  f.vy = Math.sqrt(MU / f.x);
  f.maxAlt = 60000;
  f.orbitEarned = true;
  f.stage = 1;
  f.fuel[1] = 1500;
  return f;
}

export type NodeTime = "Now" | "Ap" | "Pe";
export type Plan =
  | { kind: "burn"; at: NodeTime; along: number; radial: number; circular?: boolean }
  | { kind: "meet"; rescue?: string; laps: 1 | 6 };
export type Control = "up" | "down" | "fast" | "slow" | "dock" | "leave" | "fill" | "supply";
export type Command = Plan | Control;
type Result = { error: string } | {
  flight: Flight; dv: number; fuel: number; seconds: number; log: string;
  burns: { label: string; dv: number; t: number }[];
  at?: Flight;
};

function consumption(s: Flight, dv: number) {
  const st = stagesOf(s)[s.stage];
  return st.thrust > 0 && st.isp > 0 ? -mass(s) * Math.expm1(-dv / (G0 * st.isp)) : Infinity;
}

// Each plan runs on its own copy. Even a failed last burn must leave time,
// detached stages and the original tanks exactly as the player left them.
export function preview(source: Flight, plan: Plan): Result {
  const fail = (error: string) => ({ error });
  if (source.status !== "flying" || source.approach || source.completion)
    return fail("Start a flight and clear any mission report first.");
  const s = structuredClone(source);
  s.throttle = 0;
  const bp = bodyParams(s.body);
  if (radius(s) <= bp.R + bp.AIR + 500)
    return fail("Climb above " + (bp.AIR + 500) / 1000 + " km before planning a burn.");
  const burns: {label: string; dv: number; t: number}[] = [];
  let dv = 0, at: Flight | undefined;
  function impulse(label: string, vt: number, vr = 0) {
    const v = surfaceVelocity(s);
    const change = Math.hypot(vt - v.vt, vr - v.vr);
    const kg = consumption(s, change);
    if (!Number.isFinite(kg) || kg > s.fuel[s.stage]) return false;
    const nx = s.x / radius(s), ny = s.y / radius(s);
    s.vx = vr * nx - vt * ny;
    s.vy = vr * ny + vt * nx;
    s.fuel[s.stage] -= kg;
    dv += change;
    burns.push({ label, dv: change, t: s.t - source.t });
    return true;
  }
  const short = fail("Insufficient active-stage fuel or thrust. Try a smaller burn or stage first.");
  const unsafe = fail("No safe coast to that point. Choose Now or wait for a higher orbit.");
  let log: string;
  if (plan.kind === "burn") {
    if (plan.at !== "Now") {
      const wait = apsisTime(s, plan.at);
      if (!wait || orbit(s).ap > (s.body === "moon" ? MOON_SOI - bp.R : 600000) || !coast(s, wait)) return unsafe;
    }
    at = structuredClone(s);
    const { vt, vr } = surfaceVelocity(s);
    const sign = vt < 0 ? -1 : 1;
    const tangent = plan.circular ? sign * Math.sqrt(bp.MU / radius(s)) : vt + sign * plan.along;
    if (!impulse(plan.at, tangent, plan.circular ? 0 : vr + plan.radial)) return short;
    if (dv < 0.01) return fail("Change a velocity component to plan a burn.");
    const o = orbit(s);
    if (o.pe <= bp.AIR + 500 || o.ap > (s.body === "moon" ? MOON_SOI - bp.R - 500 : 600000))
      return fail("Predicted path leaves the safe orbit band. Reduce the burn or circularize.");
    log = (plan.circular ? "Circularization" : "Maneuver") + " · " + plan.at;
  } else {
    if (s.body === "moon" || !stable(s) || orbit(s).h <= 0)
      return fail("Kepler requires a prograde Earth orbit. Keep Pe above 30 km and Ap below 600 km.");
    if (plan.laps !== 1 && plan.laps !== 6) return unsafe;
    // A radial correction permits departure anywhere in the orbit. Half an
    // ellipse later, the ship is tangent to the depot's orbit on the far side.
    const rescue = !!plan.rescue;
    const targetR = rescue ? podRadius : depotRadius;
    const rate = Math.sqrt(MU / targetR ** 3);
    const portR = targetR + (rescue ? -6 : 4);
    const r = radius(s), a = (r + portR) / 2;
    if (!impulse("Transfer", Math.sqrt(MU * (2 / r - 1 / a)))) return short;
    if (!coast(s, Math.PI * Math.sqrt(a ** 3 / MU))) return unsafe;

    // Match the passage of the moving port, leaving a 90 m hold point.
    // A longer phasing sequence lowers the required change in velocity.
    const gap = (Math.atan2(s.y, s.x) + 90 / targetR - stationAngle(orbitTime(s), rescue) + 2 * tau) % tau;
    const duration = (plan.laps * tau + gap) / rate;
    const phaseA = Math.cbrt(MU * (duration / (plan.laps * tau)) ** 2);
    if (!impulse("Phase", Math.sqrt(MU * (2 / portR - 1 / phaseA)))) return short;
    if (!coast(s, duration)) return unsafe;
    if (!impulse("Match", rate * portR)) return short;
    if (s.fuel[s.stage] < consumption(s, 10)) return fail("Keep 10 m/s in reserve for docking. Try the six-lap route.");
    const target = stationAngle(orbitTime(s), rescue) - 90 / targetR;
    if (Math.hypot(s.x - portR * Math.cos(target), s.y - portR * Math.sin(target)) > .01)
      return fail("Missed the hold point. Advance the flight and try again.");
    s.approach = { range: 90, offset: portR - targetR, closing: 0, docked: false, ...(plan.rescue ? {rescue:plan.rescue} : {}) };
    pose(s);
    log = (rescue ? "Rescue pod" : "Kepler") + " · holding 90 m aft";
  }
  if (s.body !== "moon" && stable(s)) s.orbitEarned = true;
  s.mode = "manual";
  return { flight: s, at, burns, dv, fuel: source.fuel[s.stage] - s.fuel[s.stage],
    seconds: s.t - source.t, log: log + " · " + dv.toFixed(1) + " m/s" };
}

// Guided final approach uses a station-relative frame. Each input advances
// one timed pulse. Reconstruct inertial state so release resumes normal flight.
export function pose(s: Flight) {
  const { range, offset, closing } = s.approach!;
  const rescue = !!s.approach!.rescue;
  const targetR = rescue ? podRadius : depotRadius;
  const a = stationAngle(orbitTime(s), rescue) - range / targetR;
  const r = targetR + offset, v = Math.sqrt(MU / targetR ** 3) * r + closing;
  s.x = r * Math.cos(a);
  s.y = r * Math.sin(a);
  s.vx = -v * Math.sin(a);
  s.vy = v * Math.cos(a);
  s.pitch = 90;
  s.maxAlt = Math.max(s.maxAlt, r - R);
}

export function distress(p: Program) {
  return p.crew?.pilots.find(pilot=>pilot.status==="stranded")?.id ??
    (p.fleet && !p.fleet.rescued ? "aurora" : undefined);
}

export function validNavigation(p: Program, f: Flight) {
  const validKg = (v: number) => Number.isFinite(v) && v >= 0 && v <= capacity;
  if (p.stationFuel !== undefined && !validKg(p.stationFuel)) return false;
  if (f.practiceStock !== undefined && (p.sortie !== "practice" || !validKg(f.practiceStock))) return false;
  if (f.orbitEpoch !== undefined && (!Number.isFinite(f.orbitEpoch) || f.orbitEpoch < 0 || f.orbitEpoch > 1e14)) return false;
  if (f.supplied !== undefined && typeof f.supplied !== "boolean") return false;
  const a = f.approach;
  if (a?.rescue !== undefined && (!a.rescue || p.sortie==="practice" || a.rescue!==distress(p))) return false;
  if (a === undefined) return true;
  if (!a || f.status !== "flying" || f.body === "moon" || f.throttle !== 0 ||
      !f.orbitEarned || typeof a.docked !== "boolean" ||
      !Number.isInteger(a.offset) || Math.abs(a.offset) > 8 || a.offset % 2 ||
      !Number.isInteger(a.range) || ![0, .2, 1].includes(a.closing)) return false;
  if (a.docked ? a.range !== 0 || a.offset !== 0 || a.closing !== 0 :
      a.range < 2 || a.range > 90 || (a.range - 2) % 4 !== 0) return false;
  const copy = { ...f };
  pose(copy);
  return Math.hypot(f.x - copy.x, f.y - copy.y, f.vx - copy.vx, f.vy - copy.vy) < .001;
}

export function command(p: Program, f: Flight, action: Command): { error: string } | { log: string } {
  const fail = (error: string) => ({ error });
  if (typeof action !== "string") {
    if (action.kind==="meet" && action.rescue !== undefined &&
        (!action.rescue || !p.paid || p.sortie==="practice" || distress(p)!==action.rescue))
      return fail("That rescue signal is no longer active.");
    const plan = preview(f, action);
    if ("error" in plan) return plan;
    Object.assign(f, plan.flight);
    if (plan.seconds > 0) p.leoPassStartSec = null;
    return { log: plan.log };
  }
  const a = f.approach;
  if (!a || !validNavigation(p, f) || f.completion) return fail("No active approach.");
  if (action === "leave") {
    const log = a.docked ? (a.rescue ? "Released rescue pod." : "Undocked from Kepler.") : "Approach cancelled.";
    // Spring release, independent of the active tank.
    a.closing = -.4;
    pose(f);
    delete f.approach;
    return { log };
  }
  if (action === "fill" || action === "supply") {
    if (!a.docked || a.rescue) return fail("Dock at Kepler before transferring fuel.");
    const stored = stock(p, f);
    if (action === "supply") {
      if (p.sortie === "practice" || p.propellant < 100 || capacity - stored < 1000)
        return fail("Supply requires 100 propellant and space for 1,000 kg.");
      p.propellant -= 100;
      p.stationFuel = stored + 1000;
      return { log: "Kepler resupplied · 1,000 kg delivered." };
    }
    const room = stagesOf(f)[f.stage].fuel - f.fuel[f.stage];
    const amount = Math.min(stored, room);
    if (amount <= 0) return fail("No transfer available.");
    f.fuel[f.stage] = amount === room ? stagesOf(f)[f.stage].fuel : f.fuel[f.stage] + amount;
    if (p.sortie === "practice") f.practiceStock = stored - amount;
    else p.stationFuel = stored - amount;
    return { log: "Received " + amount.toFixed(1) + " kg from Kepler." };
  }
  if (a.docked) return fail("Already docked.");
  const next = { ...a };
  let seconds = 20, dv = 0, log = "";
  if (action === "dock") {
    if (a.range > 2 || a.offset !== 0 || a.closing > .25)
      return fail("Align at 2 m with closing speed below 0.25 m/s.");
    Object.assign(next, { range: 0, docked: true, closing: 0 });
    dv = .4;
    seconds = 10;
    log = a.rescue ? "Rescue pod secured." : "Kepler · docking clamps locked.";
  } else if (action === "up" || action === "down") {
    next.offset += action === "up" ? 2 : -2;
    if (Math.abs(next.offset) > 8) return fail("Trim limit reached.");
    next.closing = 0;
    seconds = 10;
    dv = .8 + a.closing;
    log = "Trim · " + next.offset + " m";
  } else if (action === "fast" || action === "slow") {
    next.closing = action === "fast" ? 1 : .2;
    next.range -= next.closing * seconds;
    if (next.range < 2 || (next.range === 2 && (next.offset || next.closing > .25)))
      return fail("Safety hold. Align and use slow pulses for the last few metres.");
    dv = Math.abs(next.closing - a.closing) + .05;
    log = "Approach · " + next.range + " m";
  } else return fail("Unknown flight input.");
  const kg = consumption(f, dv);
  if (!(kg <= f.fuel[f.stage])) return fail("Out of fuel. Break off to return to flight.");
  f.fuel[f.stage] -= kg;
  f.t += seconds;
  f.approach = next;
  pose(f);
  return { log };
}
