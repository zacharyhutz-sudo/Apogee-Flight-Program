import type Phaser from "phaser";
import type { Program } from "../../program/program";
import { project, type Tile } from "./isometricViewport";

import { cabinLight, coast, type Shore } from "./coast";
import { lighting, type Lighting } from "./rangeLighting";

type Graphics = Phaser.GameObjects.Graphics;

function glow(
  g: Graphics,
  x: number,
  y: number,
  alpha: number,
  color = 0xffbc56,
) {
  g.fillStyle(color, alpha * 0.12).fillCircle(x, y, 8);
  g.fillStyle(color, alpha * 0.24).fillCircle(x, y, 4);
  g.fillStyle(0xfff5b3, alpha).fillRect(x - 1, y - 1, 3, 2);
}

function crane(g: Graphics, x: number, y: number, t: number) {
  const hook = x - 10 + Math.round(8 * Math.sin(t * 0.8));
  const load = y - 37 + Math.round(5 * Math.cos(t * 1.6));
  g.fillStyle(0x17283a)
    .fillRect(x + 15, y - 53, 8, 56)
    .fillRect(x - 23, y - 54, 53, 5);
  g.fillStyle(0xfba135)
    .fillRect(x + 16, y - 52, 1, 54)
    .fillRect(x + 21, y - 52, 1, 54);
  for (let i = 0; i < 9; i++) {
    g.fillStyle(0xffc253)
      .fillRect(x + 16, y - i * 6, 6, 1)
      .fillRect(x + 17, y - i * 6 - 2, 2, 2)
      .fillRect(x + 19, y - i * 6 - 4, 2, 2);
    g.fillRect(x - 22 + i * 6, y - 53, 5, 2);
  }
  g.fillStyle(0xfec659)
    .fillRect(x + 12, y - 48, 11, 8)
    .fillRect(hook - 3, y - 51, 7, 4);
  g.fillStyle(0x193850)
    .fillRect(x + 13, y - 47, 6, 4)
    .fillRect(hook, y - 48, 1, load - y + 48);
  g.fillStyle(0x543723).fillRect(hook - 5, load, 11, 8);
  g.fillStyle(0xd89547).fillRect(hook - 4, load + 1, 9, 5);
  g.fillStyle(0xffda80)
    .fillRect(hook - 2, load + 1, 1, 5)
    .fillRect(hook + 2, load + 1, 1, 5);
  if (t % 2.4 < 0.6) glow(g, x + 19, y - 54, 0.95, 0xff5833);
  if (t % 3 < 0.5) {
    glow(g, x + 13, y - 7, 0.9, 0x7bcfff);
    for (let i = 0; i < 4; i++)
      g.fillStyle(0xffe6a5).fillRect(
        x + 10 - i * 2,
        y - 9 + Math.round((t % 3) * 18) + (i % 2) * 3,
        2,
        1,
      );
  }
}

export function animateRange(
  water: Graphics,
  g: Graphics,
  shore: Shore[],
  program: Program,
  t: number,
  mode: Lighting,
) {
  g.clear();
  const { sunset, night } = lighting(mode, t);
  const boat = coast(water, shore, t, night, sunset);

  // Maintenance truck follows the central causeway, turning back at either end.
  const trip = (t / 13) % 2;
  const dir = trip < 1 ? 1 : -1;
  const truck = project(0.55 + 5.9 * (1 - Math.abs(trip - 1)), 4 + 0.09 * dir);
  const x = Math.round(truck.x),
    y = Math.round(truck.y);
  g.fillStyle(0x061426, 0.55).fillEllipse(x, y + 1, 15, 5);
  for (const d of [-1, 1])
    g.fillStyle(0x111925).fillRect(x + 4 * d - 1, y + 2 * d - 1, 3, 3);
  g.fillStyle(0xe59231)
    .fillRect(x - 6, y - 6, 7, 5)
    .fillRect(x, y - 4, 6, 5);
  g.fillStyle(0xffda72)
    .fillRect(x - 6, y - 7, 6, 2)
    .fillRect(x, y - 5, 5, 2);
  const cab = x + dir * 3 - 2;
  g.fillStyle(0xe8f2ed).fillRect(cab, y + dir * 2 - 7, 5, 6);
  g.fillStyle(0x235471).fillRect(cab, y + dir * 2 - 6, 5, 2);
  g.fillStyle(0xfff4b0).fillRect(x + dir * 6, y + dir * 3 - 2, 2, 1);

  // A slower water tanker in the opposing lane.
  const route = (1.6 + t / 21) % 2;
  const heading = route < 1 ? 1 : -1;
  const tanker = project(
    0.6 + 5.8 * (1 - Math.abs(route - 1)),
    4 + 0.17 * heading,
  );
  const tx = Math.round(tanker.x),
    ty = Math.round(tanker.y);
  g.fillStyle(0x0d2235)
    .fillRect(tx - 6, ty - 3, 8, 4)
    .fillRect(tx + 1, ty, 6, 4);
  for (let i = -4; i <= 4; i += 2) {
    g.fillStyle(0x4983a5).fillRect(tx + i - 1, ty - 7 + i / 2, 3, 6);
    g.fillStyle(0xadedfa).fillRect(tx + i - 1, ty - 7 + i / 2, 3, 2);
  }
  const nose = tx + heading * 5;
  g.fillStyle(0xe6eff3).fillRect(nose - 2, ty + heading * 2 - 6, 5, 6);
  g.fillStyle(0x254059).fillRect(nose - 2, ty + heading * 2 - 5, 5, 2);
  // A pair of gulls crosses the inlet, well above the building hit targets.
  for (let bird = 0; bird < 2; bird++) {
    const x = Math.floor((t * 16) % 780) - 380 - bird * 13;
    const y = -36 + Math.round(9 * Math.sin(t * 0.45)) + bird * 6;
    const wing = Math.sin(t * 6 + bird) > 0 ? -1 : 1;
    g.fillStyle(0xc2ebef, 0.88)
      .fillRect(x, y, 3, 1)
      .fillRect(x - 2, y + wing, 2, 1)
      .fillRect(x + 3, y + wing, 2, 1);
  }

  // Stepped shadows drift over the water and across the island.
  for (let n = 0; n < 2; n++) {
    const cx = Math.floor((t * 7 + n * 493) % 1070) - 535;
    const cy = 40 + n * 115;
    g.fillStyle(0x092348, 0.085);
    for (const [dy, left, right] of [
      [-16, -22, 30],
      [-8, -44, 42],
      [0, -71, 51],
      [8, -62, 66],
      [16, -35, 48],
      [24, -21, 8],
    ]) {
      g.fillRect(cx + left, cy + dy, right - left, 8);
    }
  }
  // Grade scenery only. Selection, badges and HUD retain their contrast.
  if (sunset) {
    // Warm light fades towards the foreground as the inlet turns violet.
    g.fillStyle(0x752757, sunset * 0.22).fillRect(-2000, -1500, 4000, 3000);
    for (let i = 0; i < 16; i++) {
      g.fillStyle(0xff9957, sunset * 0.026).fillRect(
        -2000,
        -1500,
        4000,
        1440 + i * 20,
      );
    }
    for (let i = 0; i < 50; i++) {
      const x = -146 + ((i * 37) % 82) + Math.round(3 * Math.cos(t + i));
      const y = -103 + ((i * 23) % 124);
      g.fillStyle(
        0xffce85,
        sunset * (0.36 + 0.26 * Math.sin(t * 2 + i)),
      ).fillRect(x, y, 3 + (i % 13), 1);
    }
  }
  if (night) {
    g.fillStyle(0x061440, night * 0.58).fillRect(-2000, -1500, 4000, 3000);
    cabinLight(g, boat, night);
    for (let k = 1; k < 8; k += 2) {
      const lamp = project(k, 4);
      const lx = lamp.x - 13;
      g.fillStyle(0xffbf56, night * 0.17).fillEllipse(lx, lamp.y + 5, 26, 12);
      g.fillStyle(0xffcd71, night * 0.22).fillEllipse(lx, lamp.y + 5, 15, 6);
      glow(g, lx + 6, lamp.y - 8, night);
    }
    glow(g, x + dir * 6, y + dir * 3 - 2, night);
    glow(g, nose + heading * 2, ty + heading * 3 - 1, night);
  }
  if (t % 2 < 0.4) glow(g, nose, ty + heading * 2 - 7, 0.8);
  const now = Date.now();
  for (const b of program.buildings) {
    const pt = project(b.x, b.y);
    const tier = Math.min(3, Math.max(0, b.level - 1));
    const { x, y } = pt;
    if (b.kind === "command") {
      const roof = y - 30 - tier * 3;
      g.fillStyle(0xffed9a, night).fillRect(x - 2, roof + 11, 3, 5);
      for (let i = 0; i < 4; i++)
        g.fillRect(x + 2 + i * 4, roof + 10 - i * 2, 3, 4);
      if (t % 3 < 1) glow(g, x + 6, roof - 10, 0.9, 0xff4937);
    } else if (b.kind === "pad") {
      const top = y - 38 - tier * 3;
      if (t % 1.8 < 0.6) glow(g, x - 17, top, 1, 0xff4937);
      g.fillStyle(0xb5efff, 0.32 * night).fillTriangle(
        x - 7,
        y - 4,
        x + 5,
        top + 5,
        x + 13,
        y - 4,
      );
      glow(g, x - 6, y - 4, night);
    } else if (b.kind === "foundry") {
      glow(g, x - 8, y - 3, 0.63 + 0.2 * Math.sin(t * 3), 0xff6923);
    } else if (b.kind === "bank") {
      glow(g, x - 9, y - 7, night);
    } else if (b.kind === "tanks") {
      g.fillStyle(0xdfffff, 0.85)
        .fillRect(x - 10, y - 11 - tier, 4, 1)
        .fillRect(x - 9, y - 12 - tier, 1, 3);
      glow(g, x + 1, y - 3, night, 0x65fff1);
    } else if (b.kind === "tracking") {
      glow(g, x + 6, y - 32 - tier, night, 0xff5133);
    } else {
      for (let i = 0; i < 3; i++)
        g.fillStyle(0xffdc87, night).fillRect(
          x - 15 + i * 5,
          y - 9 + i * 2,
          3,
          2,
        );
    }
    if (b.kind === "refinery") {
      for (let i = 0; i < 4; i++) {
        const age = (t * 0.45 + i * 0.25) % 1;
        const w = 3 + Math.floor(7 * age);
        g.fillStyle(0xe0f5fc, 0.57 * (1 - age)).fillRect(
          pt.x + 11 + Math.round(age * age * 21),
          pt.y - 33 - tier * 2 - Math.round(age * 24),
          w,
          w - 1,
        );
      }
    }
    if ((b.upgradingUntilMs ?? 0) > now) crane(g, x, y, t);
  }
}

// The overlay follows the DOM inspector. Use its final bounds during the entry animation.
export function focusOffset(
  tile: Tile,
  origin: Tile,
  scale: number,
  panel: HTMLElement,
  width: number,
  height: number,
) {
  const pt = project(tile.x, tile.y);
  const side = height <= 475 && width > height;
  const left = side ? panel.offsetWidth + 36 : 0;
  const bottom = side ? height - 74 : height - panel.offsetHeight - 90;
  const targetY = 70 + (bottom - 70) * 0.55;
  return {
    x: (left + width) / 2 - origin.x - pt.x * scale,
    y: targetY - origin.y - (pt.y - 14) * scale,
  };
}
