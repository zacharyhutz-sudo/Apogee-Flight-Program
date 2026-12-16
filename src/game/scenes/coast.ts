import type Phaser from "phaser";

export type Shore = { x: number; y: number; dx: number; dy: number };
type Graphics = Phaser.GameObjects.Graphics;

// Keep the launch outside even the fully reclaimed island. Sample the same
// route for the wake so it bends around the southern point with the vessel.
function channel(x: number) {
  return 270 - Math.round(Math.min(190, Math.abs(x)) / 2);
}

export function coast(
  g: Graphics,
  shore: Shore[],
  t: number,
  night: number,
  sunset: number,
) {
  g.clear();
  for (const [i, { x, y, dx, dy }] of shore.entries()) {
    const phase = (t / 4.8 + i * 0.382) % 1;
    const reach = Math.round(10 - phase * 8);
    const width = 2 + Math.round(4 * Math.sin(phase * Math.PI));
    g.fillStyle(0xc7ffff, Math.sin(phase * Math.PI) * 0.78);
    for (let j = -width; j <= width; j++) {
      const r = reach + (Math.abs(j) > 3 ? 1 : 0);
      g.fillRect(x + dx * r * 2 + 2 * j, y + dy * r - dx * dy * j, 2, 1);
    }
    if (phase < 0.65)
      g.fillStyle(0xa9f2ee, 0.32).fillRect(x + dx * 22, y + dy * 11, 5, 1);
  }

  // Broken reflections, with a warm path across open water at sunset.
  for (let i = 0; i < 160; i++) {
    const y = ((i * 137) % 722) - 230;
    const x = ((i * 311) % 866) - 433 + Math.round(4 * Math.sin(t + i));
    if (Math.abs(x) + 2 * Math.abs(y - 115) < 278) continue;
    const light = Math.max(0, Math.sin(t * 1.6 + i * 13));
    if (light > 0) {
      const warm = Math.abs(x + 132 - y * 0.18) < 55 && sunset > 0.1;
      g.fillStyle(warm ? 0xffc371 : 0xb6f6ff, light * (warm ? 0.88 : 0.4));
      g.fillRect(x, y, 3 + (i % 10), 1).fillRect(x + 5, y + 2, 3, 1);
    }
  }

  for (const sign of [-1, 1]) {
    const x = sign * 162,
      y = 42 + Math.round(Math.sin(t * 2 + sign));
    g.fillStyle(0x124564, 0.65).fillEllipse(x, y + 2, 15, 4);
    g.fillStyle(0xf76c43)
      .fillRect(x - 4, y - 2, 9, 4)
      .fillRect(x - 1, y - 8, 3, 7);
    g.fillStyle(0xfff7ce).fillRect(x - 2, y - 5, 5, 2);
    if ((t + sign * 0.45) % 3 < 1) {
      g.fillStyle(0xffef89).fillRect(x - 1, y - 10, 3, 2);
      g.fillStyle(0xffb142, night * 0.7)
        .fillRect(x - 2, y + 5, 6, 1)
        .fillRect(x, y + 8, 3, 1);
    }
  }

  const x = Math.round((t * 9 + 265) % 800) - 400;
  const y = channel(x) + Math.round(Math.sin(t * 2));
  g.fillStyle(0x0a3c59, 0.6).fillEllipse(x, y + 2, 34, 6);
  for (let i = 0; i < 17; i++) {
    const wx = x - 12 - i * 2,
      wy = channel(wx);
    const spread = Math.round(i * 0.45 + Math.sin(i + t * 3));
    g.fillStyle(0xdafafa, 0.78 * (1 - i / 17))
      .fillRect(wx, wy - spread, 3, 1)
      .fillRect(wx, wy + spread, 3, 2);
  }
  g.fillStyle(0x152f45)
    .fillRect(x - 14, y - 4, 29, 6)
    .fillRect(x + 14, y - 5, 4, 3);
  g.fillStyle(0xef6540)
    .fillRect(x - 12, y, 25, 2)
    .fillRect(x - 11, y - 10, 8, 5);
  g.fillStyle(0xffb344).fillRect(x - 11, y - 11, 8, 2);
  g.fillStyle(0xf2f5df)
    .fillRect(x - 15, y - 6, 33, 2)
    .fillRect(x, y - 13, 10, 8)
    .fillRect(x + 2, y - 20, 1, 8);
  g.fillStyle(0x18516d)
    .fillRect(x + 1, y - 11, 4, 3)
    .fillRect(x + 6, y - 11, 4, 3)
    .fillRect(x - 1, y - 14, 12, 2);
  g.fillStyle(0xff6b39).fillRect(x - 3, y - 20, 5, 3);
  return { x, y };
}

export function cabinLight(
  g: Graphics,
  { x, y }: { x: number; y: number },
  night: number,
) {
  g.fillStyle(0xffdf76, night)
    .fillRect(x + 6, y - 11, 4, 3)
    .fillRect(x + 4, y + 6, 7, 1)
    .fillRect(x + 7, y + 9, 3, 1);
}
