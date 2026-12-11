import type Phaser from "phaser";
import type { Program } from "../../program/program";
import { project, type Tile } from "./isometricViewport";

export type Shore = { x: number; y: number; dx: number; dy: number };

// A single graphics layer, refreshed at sprite cadence, independent of camera FPS.
export function animateRange(
  g: Phaser.GameObjects.Graphics,
  shore: Shore[],
  program: Program,
  t: number,
) {
  g.clear();
  for (const [i, edge] of shore.entries()) {
    const phase = (t / 4 + i * 0.382) % 1;
    const { x, y, dx, dy } = edge;
    const reach = Math.round(9 - phase * 7);
    g.fillStyle(0xc7ffff, Math.sin(phase * Math.PI) * 0.77);
    for (let j = -3; j <= 3; j++) {
      g.fillRect(
        x + dx * reach * 2 + 2 * j,
        y + dy * reach - dx * dy * j,
        2,
        1,
      );
    }
  }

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

  // A slow eight-minute lighting cycle is visual only. Keep selection and HUD
  // above the tint so players can inspect or place buildings at dusk.
  const dusk = Math.max(0, -Math.cos((t * Math.PI) / 240));
  if (dusk) {
    g.fillStyle(0x07163b, dusk * 0.36).fillRect(-1400, -1100, 2800, 2400);
    for (let k = 1; k < 8; k += 2) {
      const lamp = project(k, 4);
      g.fillStyle(0xffc676, dusk * 0.23).fillEllipse(
        lamp.x - 13,
        lamp.y + 3,
        16,
        7,
      );
      g.fillStyle(0xffedaa, dusk).fillRect(lamp.x - 14, lamp.y - 4, 3, 2);
    }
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
  const now = Date.now();
  for (const b of program.buildings) {
    const pt = project(b.x, b.y);
    if (dusk > 0 && b.kind !== "pad" && b.kind !== "tanks") {
      g.fillStyle(0xffdc87, dusk * 0.98);
      for (let k = 0; k < 3; k++)
        g.fillRect(pt.x - 10 + k * 4, pt.y - 9 + k * 2, 2, 2);
    }
    if (b.kind === "pad" && t % 1.8 < 0.45) {
      g.fillStyle(0xff4937, 0.3).fillRect(pt.x - 20, pt.y - 44, 7, 7);
      g.fillStyle(0xffeb9d).fillRect(pt.x - 18, pt.y - 42, 3, 3);
    }
    if (b.kind === "refinery") {
      for (let i = 0; i < 4; i++) {
        const age = (t * 0.45 + i * 0.25) % 1;
        const w = 3 + Math.floor(7 * age);
        g.fillStyle(0xe0f5fc, 0.57 * (1 - age)).fillRect(
          pt.x + 7 + Math.round(age * age * 21),
          pt.y - 37 - Math.round(age * 24),
          w,
          w - 1,
        );
      }
    }
    if ((b.upgradingUntilMs ?? 0) > now) {
      for (const d of [-1, 1]) {
        g.fillStyle(0x17212d).fillRect(pt.x + d * 20 - 1, pt.y - 29, 4, 31);
        for (let i = 0; i < 6; i++)
          g.fillStyle(0xffbe47).fillRect(
            pt.x + d * 20,
            pt.y - 28 + i * 5,
            2,
            3,
          );
      }
      g.fillStyle(0xffcf6e).fillRect(pt.x - 20, pt.y - 30, 42, 2);
      g.fillStyle(0xffffdd).fillRect(
        pt.x - 20 + (Math.floor(t * 12) % 40),
        pt.y - 32,
        3,
        3,
      );
    }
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
