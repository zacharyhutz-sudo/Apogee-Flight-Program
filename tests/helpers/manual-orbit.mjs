import { stage, step } from "../../src/sim/flight.ts";

/** Replay a manual ascent with the stock two-stage vehicle at its fixed time step. */
export function flyToOrbit(flight, { stagingDelay = 0, afterStep } = {}) {
  flight.status = "flying";
  let boosterEmptyAt;
  for (let ticks = 0; ticks < 6000 && flight.status === "flying"; ticks++) {
    if (flight.stage === 0) {
      flight.pitch = Math.min(85, Math.max(0, (flight.t - 15) * 1.5));
      if (flight.fuel[0] === 0) {
        boosterEmptyAt ??= flight.t;
        if (flight.t - boosterEmptyAt >= stagingDelay) stage(flight);
      }
    }
    if (flight.stage === 1) flight.pitch = 105;
    step(flight);
    if (flight.orbitEarned) flight.throttle = 0;
    if (afterStep?.(flight) || flight.orbitEarned) break;
  }
  return flight;
}
