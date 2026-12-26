import test from "node:test";
import assert from "node:assert/strict";
import { fresh, validate } from "../src/persistence/save.ts";
import { flyToOrbit } from "./helpers/manual-orbit.mjs";
import { initial, step } from "../src/sim/flight.ts";
import {
  STARTER_KINDS,
  completeFinishedUpgrades,
  startProgram,
  getStorageCaps,
  getCollectorCaps,
  getCreditRatePerHour,
  getPropellantRatePerHour,
  advanceEconomyClock,
  applyOfflineProgress,
  collectResource,
  collectFromBuilding,
  canAffordUpgrade,
  canLaunchVehicle,
  applyContractReward,
  contractVehicle,
  payLaunch,
  prepare,
  launchIssue,
  upgrade,
  settle,
  padCaps,
  level,
} from "../src/program/program.ts";

function fly(p, job) {
  const f = prepare(p, job);
  assert.equal(payLaunch(p), "");
  if (job === "practice" || job === "orbit") return flyToOrbit(f, { afterStep: () => settle(p, f) });
  f.status = "flying";
  for (let i = 0; i < 8000 && f.status === "flying"; i++) {
    step(f);
    if (settle(p, f)) break;
  }
  return f;
}

test("collectors fill local hoppers strictly to cap and transfer only on tap-to-collect", () => {
  const p = startProgram();
  assert.deepEqual(getStorageCaps(p), {
    credits: 2000,
    propellant: 750,
    activeContracts: 1,
  });
  assert.deepEqual(getCollectorCaps(p), {
    credits: 400,
    propellant: 350,
  });
  assert.equal(getCreditRatePerHour(p), 90);
  assert.equal(getPropellantRatePerHour(p), 80);

  // Half hour fills hoppers only (wallet unchanged until tapped!)
  const afterHalfHour = advanceEconomyClock(p, 1800);
  assert.equal(p.collectors.credits, 0);
  assert.equal(afterHalfHour.collectors.credits, 45);
  assert.equal(afterHalfHour.collectors.propellant, 40);
  assert.equal(afterHalfHour.credits, 850);
  assert.equal(afterHalfHour.propellant, 600);

  // 30-day warp caps strictly at local hopper limits (400 C / 350 Prop)
  const after30Days = advanceEconomyClock(p, 30 * 86400);
  assert.equal(after30Days.collectors.credits, 400);
  assert.equal(after30Days.collectors.propellant, 350);
  assert.equal(after30Days.credits, 850);
  assert.equal(after30Days.propellant, 600);

  // Tap Solar Foundry -> transfers 400 C into wallet (850 -> 1,250)
  const cTap = collectResource(after30Days, "credits");
  assert.equal(cTap.collected, 400);
  assert.equal(cTap.state.credits, 1250);
  assert.equal(cTap.state.collectors.credits, 0);

  // Tap Refinery when tanks have only 150 room -> transfers 150, leaves 200 in hopper
  const pTap = collectResource(cTap.state, "propellant");
  assert.equal(pTap.collected, 150);
  assert.equal(pTap.state.propellant, 750);
  assert.equal(pTap.state.collectors.propellant, 200);

  // Negative or NaN dt cannot corrupt stock
  assert.equal(advanceEconomyClock(p, -500).collectors.credits, 0);
  assert.equal(advanceEconomyClock(p, Number.NaN).collectors.propellant, 0);
});

test("offline wall-clock progress fills hoppers up to cap while browser is closed", () => {
  const p = startProgram();
  p.lastRealTimestampMs = 1_000_000;
  // 1 hour away -> +90 C, +80 Prop in hoppers
  const oneHr = applyOfflineProgress(p, 1_000_000 + 3600 * 1000);
  assert.equal(oneHr.creditsAdded, 90);
  assert.equal(oneHr.propellantAdded, 80);
  assert.equal(oneHr.state.credits, 850); // still in hopper until tapped!
  assert.equal(oneHr.state.collectors.credits, 90);

  // 10 days away -> strictly capped at Lv 1 hopper limits (450 C / 350 Prop)
  const tenDays = applyOfflineProgress(p, 1_000_000 + 10 * 86400 * 1000);
  assert.equal(tenDays.state.collectors.credits, 400);
  assert.equal(tenDays.state.collectors.propellant, 350);
});

test("free simulation mode is strictly zero-cost and zero-payout", () => {
  const p = startProgram();
  const f = fly(p, "practice");
  assert.ok(f.orbitEarned);
  assert.equal(p.credits, 850);
  assert.equal(p.propellant, 600);
  assert.equal(p.research, 0);
});

test("real launch deducts hardware + propellant, first orbit pays once and only first attempts are insured", () => {
  const p = startProgram();
  p.buildings.find(b => b.kind === "bank").level = 2;
  p.propellant = 750;
  const f = fly(p, "orbit");
  assert.ok(f.orbitEarned);
  assert.equal(p.credits, 3150);
  assert.equal(p.propellant, 440);
  assert.equal(p.research, 35);
  assert.equal(p.milestones.firstOrbit, true);

  const saved = validate({ ...fresh(), program: p, flight: f });
  assert.equal(settle(saved.program, saved.flight), "");

  p.propellant = 500;
  const doomed = prepare(p, "hop");
  assert.equal(payLaunch(p), "");
  doomed.status = "lost";
  assert.equal(settle(p, doomed), "");
  assert.equal(p.credits, 3150);
  assert.equal(p.propellant, 500);
  assert.equal(p.completed.hop, 0);
  p.completed.hop=1;
  const repeat=prepare(p, "hop");
  assert.equal(payLaunch(p), "");
  repeat.status="lost";
  assert.equal(settle(p,repeat), "");
  assert.equal(p.credits, 2850);
  assert.equal(p.propellant, 100);
});

test("anti-softlock guarantee: zero credits and zero propellant can still fly Atmospheric Sounding", () => {
  const p = startProgram();
  p.credits = 0;
  p.propellant = 0;
  assert.equal(launchIssue(p, "sounding"), "");
  const check = canLaunchVehicle(p, contractVehicle(p, "sounding"));
  assert.equal(check.ok, true);
  assert.equal(check.emergencyFuelUsed, 150);
  const f = fly(p, "sounding");
  assert.ok(f.maxAlt >= 15000);
  assert.equal(p.credits, 450);
  assert.equal(p.research, 5);
});

test("Mission Control gating, Solar Foundry & Cryo Tank upgrades, and Tier 2 contracts", () => {
  const p = startProgram();
  assert.equal(canAffordUpgrade(p, "foundry").ok, false);
  assert.match(canAffordUpgrade(p, "foundry").reason, /Mission Control Lv 2/);

  assert.match(launchIssue(p, "relay"), /Mission Control Lv 2/);
  let now = 1_000_000;
  function finishUpgrade(kind) {
    assert.equal(upgrade(p, kind, undefined, now), "");
    const building = p.buildings.find(b => b.kind === kind);
    now = building.upgradingUntilMs;
    assert.equal(completeFinishedUpgrades(p, now), 1);
  }

  p.credits = 1400;
  finishUpgrade("bank"); // Bank II fits under Mission Control I.
  p.credits = 4500;
  p.research = 60;
  finishUpgrade("command");
  assert.equal(level(p, "command"), 2);

  p.credits = 1500;
  finishUpgrade("tanks");
  assert.equal(getStorageCaps(p).propellant, 2200);

  p.credits = 1400;
  p.propellant = 150;
  finishUpgrade("foundry");
  assert.equal(getCreditRatePerHour(p), 220);
  assert.equal(getCollectorCaps(p).credits, 1000);

  p.collectors.credits = 250;
  const tap = collectFromBuilding(p, "foundry");
  assert.equal(tap.collected, 250);
  assert.equal(p.collectors.credits, 0);

  p.credits = 3200;
  finishUpgrade("pad");
  assert.equal(padCaps(level(p, "pad")).tonnes, 90);
  p.credits = 1500;
  p.propellant = 1400;
  assert.equal(launchIssue(p, "relay"), "");
});

test("v1, v2, and v4 saves migrate deterministically to v7 with Solar Foundry and hoppers", () => {
  const f1 = initial();
  f1.status = "flying";
  step(f1);
  const rawV1 = {
    version: 1,
    revision: 3,
    view: "map",
    flight: { ...f1 },
    log: [],
  };
  delete rawV1.flight.cargo;
  const m1 = validate(rawV1);
  assert.equal(m1.version, 7);
  assert.ok(STARTER_KINDS.every((k) => level(m1.program, k) === 1));
  assert.deepEqual(validate(m1), m1);

  const migratedV2 = validate({
    ...rawV1,
    version: 2,
    view: "site",
    program: { credits: 300, research: 5, elapsed: 0, buildings: [] },
  });
  assert.equal(migratedV2.version, 7);
  assert.equal(migratedV2.program.credits, 300);
  assert.equal(migratedV2.program.research, 5);
  assert.ok(STARTER_KINDS.every(k => level(migratedV2.program, k) === 1));
  assert.deepEqual(validate(migratedV2), migratedV2);

  const rawV4 = structuredClone(fresh());
  rawV4.version = 4;
  rawV4.program.buildings = rawV4.program.buildings.filter(
    (b) => b.kind !== "foundry",
  );
  delete rawV4.program.collectors;
  delete rawV4.program.lastRealTimestampMs;
  const m4 = validate(rawV4);
  assert.equal(m4.version, 7);
  assert.equal(level(m4.program, "foundry"), 1);
  assert.deepEqual(m4.program.collectors, { credits: 0, propellant: 0 });
  assert.deepEqual(validate(m4), m4);
});

test("program validator rejects invalid balances and over-cap hoppers but recovers finite over-cap wallets", () => {
  for (const edit of [
    (p) => (p.credits = -1),
    (p) => (p.credits = Infinity),
    (p) => (p.propellant = -5),
    (p) => (p.propellant = Infinity),
    (p) => (p.collectors.credits = 9999),
    (p) => (p.collectors.propellant = -1),
    (p) => (p.research = 1.5),
    (p) => (p.simTimeSec = Infinity),
    (p) => p.buildings.push({ ...p.buildings[0] }),
  ]) {
    const m = fresh();
    edit(m.program);
    assert.throws(() => validate(m));
  }
  const overCap = fresh();
  overCap.program.credits = 99999;
  overCap.program.propellant = 5000;
  const recovered = validate(overCap).program;
  assert.equal(recovered.credits, 2000);
  assert.equal(recovered.propellant, 750);
});
