import { bodyParams, radius, speed, type Flight } from "./flight.ts";

export type Sample = [time: number, altitude: number, velocity: number, pitch: number, stage: number, lunar: number];
const capacity = 256;

export function readTrace(input: unknown): Sample[] {
  if (!Array.isArray(input) || input.length > capacity) return [];
  const valid = input.every((row, i) =>
    Array.isArray(row) && row.length === 6 &&
    row.every(n => Number.isFinite(n) && Math.abs(n) < 1e12) &&
    row[0] >= 0 && (!i || row[0] > input[i - 1][0]) &&
    row[1] >= 0 && row[2] >= 0 && [0,1].includes(row[4]) && [0,1].includes(row[5]));
  return valid ? structuredClone(input) : [];
}

export function recordFlight(trace: Sample[], s: Flight, force = false) {
  const prev = trace.at(-1);
  const lunar = Number(s.body === "moon");
  if (prev && s.t < prev[0]) trace.length = 0;
  else if (prev && s.t === prev[0]) {
    if (!force) return;
    trace.pop();
  } else if (prev && !force && prev[4] === s.stage && prev[5] === lunar &&
    s.t - prev[0] < Math.max(1, s.t / 200)) return;
  // Keep the launch and spread the sample budget across long coasts.
  if (trace.length >= capacity) {
    const peak = trace.reduce((best, row) => row[1] > best[1] ? row : best);
    const keep = trace.filter((row, i) => i % 2 === 0 || row === peak);
    trace.splice(0, trace.length, ...keep);
  }
  trace.push([s.t, Math.max(0, Math.round(radius(s) - bodyParams(s.body).R)),
    Math.round(speed(s)), Math.round(s.pitch), s.stage, lunar]);
}
