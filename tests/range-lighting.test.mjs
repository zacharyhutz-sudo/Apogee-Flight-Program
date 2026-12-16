import test from "node:test";
import assert from "node:assert/strict";
import { lighting, readLighting, rememberLighting } from "../src/game/scenes/rangeLighting.ts";

test("automatic Earth light passes through both twilights in eight minutes", () => {
  for (const [second, mode] of [[0, "Day"], [120, "Dusk"], [240, "Night"], [360, "Dusk"], [480, "Day"]]) {
    const actual = lighting("Auto", second);
    const expected = lighting(mode, 77);
    for (const key of ["night", "sunset"]) {
      assert.ok(Math.abs(actual[key] - expected[key]) < 1e-10);
    }
  }
  for (let t = 0; t < 480; t++) {
    for (const strength of Object.values(lighting("Auto", t))) {
      assert.ok(strength >= 0 && strength <= 1);
    }
    for (const mode of ["Day", "Dusk", "Night"]) {
      assert.deepEqual(lighting(mode, t), lighting(mode, 0));
    }
  }
});

test("Earth lighting defaults to automatic when storage is unavailable", () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get() { throw new Error("Storage disabled"); },
  });
  try {
    assert.doesNotThrow(() => rememberLighting("Night"));
    assert.equal(readLighting(), "Auto");
  } finally {
    if (descriptor) Object.defineProperty(globalThis, "localStorage", descriptor);
    else delete globalThis.localStorage;
  }
});
