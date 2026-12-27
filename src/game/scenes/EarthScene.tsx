import { calm } from "../../app/sound";
import { useEffect, useRef } from "react";
import { animateRange, focusOffset } from "./rangeLife";
import type { Shore } from "./coast";
import type { Lighting } from "./rangeLighting";
import Phaser from "phaser";
import {
  FACILITIES,
  SIZE,
  TIER2_KINDS,
  getCollectorCaps,
  getStorageCaps,
  level,
  placement,
  tileTerrain,
  type Program,
  type Kind,
} from "../../program/program";

import { isometricViewport, project, type Tile } from "./isometricViewport";
export type { Tile } from "./isometricViewport";

export interface CollectBurst {
  x: number;
  y: number;
  text: string;
  color: string;
  seq: number;
  resource: "credits" | "propellant";
}

const frames: Record<Kind, number> = {
  command: 8,
  pad: 12,
  refinery: 16,
  tanks: 20,
  office: 24,
  vab: 28,
  tracking: 32,
  lab: 36,
  foundry: 40,
  bank: 46,
};
const LAMP_FRAME = 44;
const LOCKED_PAD_FRAME = 45;

function terrainSignature(p: Program) {
  return (p.reclaimedTiles ?? []).join("|") + ";" + (p.clearedTiles ?? []).join("|");
}

// Resume the visual clock when returning from another view in this session.
let rangeTimeMs = 0;

interface Props {
  covered:boolean;
  lighting: Lighting;
  program: Program;
  selected: Tile | null;
  placing: Kind | null;
  movingFrom?: Tile | null;
  onTile: (t: Tile) => void;
  guideFoundries?: boolean;
  collectBurst?: CollectBurst | null;
  zoom?: number;
  recenter?: number;
}

export function EarthScene(props: Props) {
  const host = useRef<HTMLDivElement>(null),
    state = useRef(props);
  const renderer=useRef<Phaser.Game|null>(null);
  state.current = props;

  useEffect(() => {
    const el = host.current!;
    let zoomState = props.zoom ?? 0, home = props.recenter ?? 0;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const reduced={get matches(){return media.matches||calm()}};
    let focusKey = "", offsetX = 0, offsetY = 0, goal = {x:0,y:0};
    const badgeHits: Array<{ tile: Tile; x: number; y: number }> = [];
    const camera = isometricViewport(el, (tile, art) => {
      if (!state.current.placing) {
        const hit = badgeHits.find(badge => Math.abs(art.x - badge.x) <= 12 && Math.abs(art.y - badge.y) <= 13);
        const building = hit?.tile ?? [...state.current.program.buildings]
          .sort((a, b) => b.x + b.y - a.x - a.y)
          .find(b => {
            const pt = project(b.x, b.y);
            const tall = b.kind === "pad" ? 44
              : b.kind === "vab" || b.kind === "foundry" || b.kind === "refinery" ? 40 : 26;
            return Math.abs(art.x - pt.x) < 19 && art.y > pt.y - tall && art.y < pt.y + 8;
          });
        if (building) tile = { x: building.x, y: building.y };
      }
      if (tile.x >= 0 && tile.y >= 0 && tile.x < SIZE && tile.y < SIZE) state.current.onTile(tile);
    }, (width, height) => game.scale.resize(width, height), undefined, 1.22);

    class Site extends Phaser.Scene {
      board!: Phaser.GameObjects.Container;
      ground!: Phaser.Textures.CanvasTexture;
      badges: Phaser.GameObjects.Image[] = [];
      terrainSig = "";
      shore: Shore[] = [];
      life!: Phaser.GameObjects.Graphics;
      tick = -1;
      water!: Phaser.GameObjects.Graphics;
      lastLight?: Lighting;
      frozenWork = "";
      label!: Phaser.GameObjects.Text;
      lastLabel = "";
      marker!: Phaser.GameObjects.Graphics;
      overlay!: Phaser.GameObjects.Graphics;
      ghost!: Phaser.GameObjects.Image;
      buildings!: Phaser.GameObjects.Container;
      fx!: Phaser.GameObjects.Container;
      crewGfx!: Phaser.GameObjects.Graphics;
      crew: Array<{
        x: number;
        y: number;
        tx: number;
        ty: number;
        speed: number;
        pause: number;
        suit: number;
        helmet: boolean;
        phase: number;
      }> = [];
      lastBurstSeq = 0;
      signature = "";
      previous = new Set<string>();
      ready = false;

      preload() {
        for (const resource of ["credits", "propellant"])
          this.load.image(resource, import.meta.env.BASE_URL + "art/" + resource + ".png");
        this.load.spritesheet(
          "terrain",
          import.meta.env.BASE_URL + "art/site.png",
          { frameWidth: 80, frameHeight: 104 },
        );
      }

      rebuildTerrain(prog: Program) {
        // Bake the static island once in board coordinates. Rebuild after clearing or reclaiming land.
        const ground = this.ground;
        const ctx = ground.context;
        const left = 592, top = 224;
        this.shore = [];
        ctx.clearRect(0, 0, ground.width, ground.height);
        const stamp = (frame: number, x: number, y: number) =>
          ground.drawFrame("terrain", frame, left + x - 40, top + y - 80, false);
        // Overlapping shallow-water contours surround the current island footprint.
        for (const [radius, color] of [[58, "#2788a4"], [49, "#2798ad"], [41, "#40b2b7"]] as const) {
          ctx.fillStyle = color;
          ctx.beginPath();
          for (let x = 0; x < SIZE; x++) {
            for (let y = 0; y < SIZE; y++) {
              if (tileTerrain(prog, x, y) === "water") continue;
              const pt = project(x, y);
              const cx = left + pt.x, cy = top + pt.y + 4;
              ctx.moveTo(cx + radius, cy);
              ctx.ellipse(cx, cy, radius, radius * 0.52, 0, 0, Math.PI * 2);
            }
          }
          ctx.fill();
        }
        for (let sum = -8; sum < 24; sum++)
          for (let x = -5; x <= 12; x++) {
            const y = sum - x;
            if (y < -5 || y > 12) continue;
            const pt = project(x, y),
              t = tileTerrain(prog, x, y);
            const frame =
              t === "water"
                ? 7
                : t === "grove"
                  ? 6
                  : t === "rock"
                    ? 5
                    : t === "road"
                      ? 4
                      : Math.abs(x * 13 + y * 7) % 4;
            if (t === "water") {
              // Sparse, reproducible glints break up the repeating diamond grid offshore.
              const seed = ((x + 17) * 73856093 ^ (y + 17) * 19349663) >>> 0;
              if (seed % 4 !== 0) {
                ctx.fillStyle = seed % 3 ? "#4999af" : "#61abba";
                const wx = left + pt.x - 12 + seed % 24;
                const wy = top + pt.y - 5 + (seed >>> 5) % 10;
                ctx.fillRect(wx, wy, 3 + (seed >>> 9) % 8, 1);
                if (seed % 5 === 0) ctx.fillRect(wx + 4, wy - 1, 4, 1);
              }
            } else {
              stamp(frame, pt.x, pt.y);
            }
          }
        ctx.strokeStyle = "#d2f4d6";
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = 0; x < SIZE; x++)
          for (let y = 0; y < SIZE; y++) {
            if (tileTerrain(prog, x, y) === "water") continue;
            const pt = project(x, y);
            for (const [dx, dy, ax, ay, bx, by] of [
              [1, 0, 32, 0, 0, 16],
              [0, 1, 0, 16, -32, 0],
              [-1, 0, -32, 0, 0, -16],
              [0, -1, 0, -16, 32, 0],
            ]) {
              if (tileTerrain(prog, x + dx, y + dy) !== "water") continue;
              const drop = dx + dy > 0 ? 7 : 0;
              // Midpoint and outward normal in isometric space.
              this.shore.push({x:pt.x+(ax+bx)/2,y:pt.y+(ay+by)/2+drop,dx:dx-dy,dy:dx+dy});
              ctx.moveTo(left + pt.x + ax, top + pt.y + ay + drop);
              ctx.lineTo(left + pt.x + bx, top + pt.y + by + drop);
            }
            if (y === 4 && x % 2 === 1) stamp(LAMP_FRAME, pt.x - 13, pt.y + 4);
          }
        ctx.stroke();
        ground.refresh();
      }

      create() {
        this.board = this.add.container(0, 0);
        this.ground = this.textures.createCanvas("ground", 1184, 660)!;
        this.board.add(this.add.image(-592, -224, "ground").setOrigin(0));
        this.rebuildTerrain(state.current.program);
        this.terrainSig = terrainSignature(state.current.program);
        this.marker = this.add.graphics();
        this.water = this.add.graphics();
        this.board.add(this.water);
        this.board.add(this.marker);
        this.buildings = this.add.container(0, 0);
        this.board.add(this.buildings);
        this.life = this.add.graphics();
        this.board.add(this.life);
        this.label = this.add.text(0,0,"",{
          fontFamily:"IBM Plex Mono, monospace", fontSize:"12px", fontStyle:"bold",
          padding:{x:8,y:5}, color:"#ffda84", backgroundColor:"#0b1727"
        }).setOrigin(.5,1).setVisible(false);
        this.overlay = this.add.graphics();
        this.board.add(this.overlay);
        this.fx = this.add.container(0, 0);
        this.board.add(this.fx);
        this.crewGfx = this.add.graphics();
        this.board.add(this.crewGfx);
        const starts: Array<[number, number, number, boolean]> = [
          [1.2, 4.0, 0xf6f1e3, true],
          [3.1, 4.0, 0x4fd1a5, false],
          [4.8, 3.8, 0xf6f1e3, true],
          [2.4, 3.6, 0xf28c28, false],
          [3.8, 4.2, 0x6ea6c9, false],
          [5.6, 4.0, 0xf6f1e3, true],
        ];
        this.crew = starts.map(([x, y, suit, helmet], i) => ({
          x,
          y,
          tx: x,
          ty: y,
          speed: 0.42 + (i % 3) * 0.1,
          pause: 0.4 + i * 0.5,
          suit,
          helmet,
          phase: i * 1.3,
        }));
        this.ghost = this.add
          .image(0, 0, "terrain", 8)
          .setOrigin(0.5, 80 / 104)
          .setAlpha(0.65);
        this.board.add(this.ghost);
        this.ready = true;
      }

      update(time: number, delta: number) {
        if (!this.ready) return;
        const p = state.current;
        const nextZoom = p.zoom ?? 0;
        const nextHome = p.recenter ?? 0;
        if (zoomState !== nextZoom) {
          camera.zoomBy(1.25 ** (nextZoom - zoomState));
          zoomState = nextZoom;
        }
        if (home !== nextHome) {
          camera.reset();
          home = nextHome;
        }
        const w = this.scale.width, h = this.scale.height;
        const panel = p.selected ? el.parentElement?.querySelector<HTMLElement>(".inspector") : null;
        const nextFocus = p.selected && panel ? [p.selected.x,p.selected.y,w,h,panel.offsetHeight,panel.offsetWidth].join() : "";
        if (nextFocus !== focusKey) {
          focusKey = nextFocus;
          camera.setOffset(0,0);
          goal = panel && p.selected ? focusOffset(p.selected,camera.origin(),camera.size(),panel,w,h) : {x:0,y:0};
        }
        // The first collection prompt is actionable as soon as the inspector closes.
        // Finish recentering before showing its targets, even on a slow phone.
        const blend = reduced.matches || (p.guideFoundries && !p.selected)
          ? 1 : 1 - Math.exp(-delta / 72);
        offsetX += (goal.x-offsetX)*blend;
        offsetY += (goal.y-offsetY)*blend;
        camera.setOffset(offsetX,offsetY);
        const o = camera.origin();
        this.board
          .setPosition(Math.round(o.x), Math.round(o.y))
          .setScale(camera.size());

        const tSig = terrainSignature(p.program);
        if (tSig !== this.terrainSig) {
          this.terrainSig = tSig;
          this.rebuildTerrain(p.program);
          this.tick = -1;
        }
        if (!reduced.matches) rangeTimeMs += delta;
        const tick = Math.floor(rangeTimeMs / 100);
        const work = reduced.matches ? p.program.buildings
          .filter(b => (b.upgradingUntilMs ?? 0) > Date.now())
          .map(b => b.x + "," + b.y).join("|") : "";
        if (tick !== this.tick || p.lighting !== this.lastLight || work !== this.frozenWork) {
          animateRange(this.water, this.life, this.shore, p.program, tick/10, p.lighting);
          this.lastLight = p.lighting;
          this.frozenWork = work;
          this.tick = tick;
        }
        const mcLv = level(p.program, "command");
        const buildingKeys = p.program.buildings.map(b => [b.kind,b.level,b.x,b.y].join());
        const key = mcLv + ":" + buildingKeys.join("|");
        if (key !== this.signature) {
          if (this.signature && !reduced.matches) {
            for (const b of p.program.buildings) {
              if (this.previous.has([b.kind,b.level,b.x,b.y].join())) continue;
              const pt = project(b.x,b.y);
              for (let i=0;i<10;i++) {
                const dust = this.add.rectangle(pt.x+(i-5)*5,pt.y,4,4,i%2?0xffdb79:0xe0e1c9);
                this.fx.add(dust);
                this.tweens.add({targets:dust,x:dust.x+(i-5)*3,y:pt.y-10-i%3*9,alpha:0,duration:600,onComplete:()=>dust.destroy()});
              }
            }
          }
          this.previous = new Set(buildingKeys);
          this.signature = key;
          this.tick = -1;
          this.buildings.removeAll(true);

          const items: Array<{
            x: number;
            y: number;
            frame: number;
            alpha: number;
            tint?: number;
          }> = [];

          for (const k of TIER2_KINDS) {
            if (level(p.program, k) === 0) {
              const pos = FACILITIES[k].defaultPos;
              const occupied = p.program.buildings.some(
                (b) => b.x === pos.x && b.y === pos.y,
              );
              if (!occupied) {
                items.push({
                  x: pos.x,
                  y: pos.y,
                  frame: LOCKED_PAD_FRAME,
                  alpha: mcLv >= 2 ? 0.92 : 0.65,
                  tint: mcLv >= 2 ? 0xb4f0d8 : 0x9db0b8,
                });
              }
            }
          }

          for (const b of p.program.buildings) {
            items.push({
              x: b.x,
              y: b.y,
              frame: frames[b.kind] + Math.min(3, Math.max(0, b.level - 1)),
              alpha: 1,
            });
          }

          items.sort((a, b) => a.x + a.y - (b.x + b.y));
          for (const it of items) {
            const pt = project(it.x, it.y);
            const img = this.add
              .image(pt.x, pt.y, "terrain", it.frame)
              .setOrigin(0.5, 80 / 104)
              .setAlpha(it.alpha);
            if (it.tint) img.setTint(it.tint);
            this.buildings.add(img);
          }
        }

        // Spawn rising floating text when player taps to collect
        if (p.collectBurst && p.collectBurst.seq !== this.lastBurstSeq) {
          this.lastBurstSeq = p.collectBurst.seq;
          const pt = project(p.collectBurst.x, p.collectBurst.y);
          const target = el.parentElement?.querySelector<HTMLElement>(".res-pill."+p.collectBurst.resource);
          if (target && !reduced.matches) {
            const dest = target.getBoundingClientRect(), rect = el.getBoundingClientRect();
            for(let i=0;i<3;i++) {
              const token = this.add.image(o.x+pt.x*camera.size()+i*5,o.y+(pt.y-34)*camera.size(),p.collectBurst.resource).setDisplaySize(18,18);
              this.tweens.add({targets:token,delay:i*65,duration:410,ease:"Quad.easeIn",
                x:dest.left-rect.left+18,y:dest.top-rect.top+18,
                onComplete:()=>{ token.destroy(); if(!i) target.animate([{backgroundColor:"#476478"},{backgroundColor:"#0b1829"}],350); }
              });
            }
          }
          const txt = this.add
            .text(pt.x, pt.y - 34, p.collectBurst.text, {
              fontFamily: "IBM Plex Mono, monospace",
              fontSize: "9px",
              fontStyle: "bold",
              color: p.collectBurst.color,
              stroke: "#0d1722",
              strokeThickness: 2.5,
            })
            .setOrigin(0.5);
          this.fx.add(txt);
          this.tweens.add({
            targets: txt,
            y: pt.y - (reduced.matches ? 34 : 58),
            alpha: 0,
            duration: 950,
            ease: "Cubic.easeOut",
            onComplete: () => txt.destroy(),
          });
        }

        // Animated pixel base crew strolling along roads and between facilities
        this.crewGfx.clear();
        const dtCrew = reduced.matches ? 0 : Math.min(delta, 80) / 1000;
        for (const c of this.crew) {
          if (c.pause > 0) {
            c.pause -= dtCrew;
            if (c.pause <= 0) {
              const blds = p.program.buildings;
              if (blds.length && Math.random() < 0.55) {
                const targetB = blds[Math.floor(Math.random() * blds.length)];
                c.tx = Phaser.Math.Clamp(targetB.x + (Math.random() - 0.5) * 0.7, 0.8, 6.4);
                c.ty = Phaser.Math.Clamp(targetB.y + 0.45 + (Math.random() - 0.5) * 0.35, 1.2, 5.6);
              } else {
                c.tx = 1.0 + Math.random() * 5.2;
                c.ty = 3.85 + (Math.random() - 0.5) * 0.3;
              }
            }
          } else {
            const dx = c.tx - c.x;
            const dy = c.ty - c.y;
            const dist = Math.hypot(dx, dy);
            if (dist < 0.06) {
              c.pause = 1.4 + Math.random() * 2.8;
            } else {
              const stepDist = Math.min(dist, c.speed * dtCrew);
              c.x += (dx / dist) * stepDist;
              c.y += (dy / dist) * stepDist;
              c.phase += dtCrew * 11;
            }
          }
          const pt = project(c.x, c.y);
          const bobPx = c.pause > 0 ? 0 : Math.abs(Math.sin(c.phase)) * 1.4;
          const sx = Math.round(pt.x);
          const sy = Math.round(pt.y - bobPx);
          this.crewGfx.fillStyle(0x090e14, 0.45).fillEllipse(sx, Math.round(pt.y) + 1, 5, 2.5);
          this.crewGfx.fillStyle(0x1b2633, 1).fillRect(sx - 1, sy - 2, 1, 2).fillRect(sx + 1, sy - 2, 1, 2);
          this.crewGfx.fillStyle(c.suit, 1).fillRect(sx - 1, sy - 5, 3, 3);
          this.crewGfx.fillStyle(c.helmet ? 0xf6f1e3 : 0xe5b895, 1).fillRect(sx - 1, sy - 7, 3, 2);
          if (c.helmet) {
            this.crewGfx.fillStyle(0xf28c28, 1).fillRect(sx, sy - 7, 2, 1);
          }
        }

        // Overlays: Cryo Tank fill gauge + Clash-of-Clans bobbing collect bubbles
        this.overlay.clear();
        const storageCaps = getStorageCaps(p.program);
        const hopperCaps = getCollectorCaps(p.program);
        const bob = reduced.matches ? 0 : Math.round(Math.sin(time * 0.003) * 1.25);
        badgeHits.length = 0;

        for (const tanksBuilding of p.program.buildings.filter((b) => b.kind === "tanks")) {
          const ratio = Phaser.Math.Clamp(
            p.program.propellant / Math.max(1, storageCaps.propellant),
            0,
            1,
          );
          const pt = project(tanksBuilding.x, tanksBuilding.y);
          const barW = 24;
          const bx = pt.x - barW / 2;
          const by = pt.y - 29 - tanksBuilding.level * 2;
          this.overlay.fillStyle(0x10202b, 0.85);
          this.overlay.fillRoundedRect(bx - 1, by - 1, barW + 2, 5, 2);
          this.overlay.fillStyle(ratio >= 0.99 ? 0xf3a953 : 0x72d6c6, 0.95);
          this.overlay.fillRect(bx, by, Math.max(1, Math.round(barW * ratio)), 3);
        }

        for (const bankBuilding of p.program.buildings.filter((b) => b.kind === "bank")) {
          const ratio = Phaser.Math.Clamp(
            p.program.credits / Math.max(1, storageCaps.credits),
            0,
            1,
          );
          const pt = project(bankBuilding.x, bankBuilding.y);
          const barW = 24;
          const bx = pt.x - barW / 2;
          const by = pt.y - 29 - bankBuilding.level * 2;
          this.overlay.fillStyle(0x10202b, 0.85);
          this.overlay.fillRoundedRect(bx - 1, by - 1, barW + 2, 5, 2);
          this.overlay.fillStyle(ratio >= 0.99 ? 0xff9483 : 0xf5b82e, 0.95);
          this.overlay.fillRect(bx, by, Math.max(1, Math.round(barW * ratio)), 3);
        }

        const nowMs = Date.now();
        for (const b of p.program.buildings) {
          if (typeof b.upgradingUntilMs !== "number" || b.upgradingUntilMs <= nowMs) continue;
          const totalMs = Math.max(1000, (b.upgradingDurationSec ?? 60) * 1000);
          const progress = Phaser.Math.Clamp(1 - (b.upgradingUntilMs - nowMs) / totalMs, 0.04, 1);
          const pt = project(b.x, b.y);
          const barW = 28;
          const bx = pt.x - barW / 2;
          const by = pt.y - 36 - b.level * 2;
          this.overlay.fillStyle(0x1a150e, 0.92);
          this.overlay.fillRoundedRect(bx - 1, by - 1, barW + 2, 6, 2);
          this.overlay.fillStyle(0xffd166, 1);
          this.overlay.fillRect(bx, by, Math.max(2, Math.round(barW * progress)), 4);
        }

        const drawCollectBubble = (
          b: { x: number; y: number; level: number },
          amount: number,
          hopperCap: number,
          storageFull: boolean,
          resource: "credits" | "propellant",
        ) => {
          if (amount < 1) return;
          const pt = project(b.x, b.y);
          const cx = pt.x;
          const cy = pt.y - 42 - b.level * 2 + bob;
          const fillColor = resource === "credits" ? 0xf2b558 : 0x57d7c4;
          const fullHopper = amount >= hopperCap * 0.98;
          const ringColor = storageFull
            ? 0xf07c6b
            : fullHopper
              ? 0xffefd0
              : fillColor;
          this.overlay.fillStyle(0x172932, 1)
            .fillTriangle(cx - 4, cy + 9, cx + 4, cy + 9, cx, cy + 14)
            .fillRoundedRect(cx - 11, cy - 10, 22, 21, 4)
            .lineStyle(fullHopper ? 2 : 1, ringColor, 1)
            .strokeRoundedRect(cx - 11, cy - 10, 22, 21, 4);
          const index = badgeHits.length;
          if (!this.badges[index]) {
            this.badges[index] = this.add.image(0, 0, resource);
            this.board.add(this.badges[index]);
          }
          this.badges[index].setTexture(resource).setPosition(cx, cy)
            .setVisible(true).setAlpha(storageFull ? 0.65 : 1);
          badgeHits.push({ tile: b, x: cx, y: cy });
        };

        for (const foundryB of p.program.buildings.filter((b) => b.kind === "foundry")) {
          drawCollectBubble(
            foundryB,
            Math.floor(p.program.collectors.credits),
            hopperCaps.credits,
            p.program.credits >= storageCaps.credits,
            "credits",
          );
        }
        for (const refineryB of p.program.buildings.filter((b) => b.kind === "refinery")) {
          drawCollectBubble(
            refineryB,
            Math.floor(p.program.collectors.propellant),
            hopperCaps.propellant,
            p.program.propellant >= storageCaps.propellant,
            "propellant",
          );
        }
        for (let i = badgeHits.length; i < this.badges.length; i++) this.badges[i].setVisible(false);

        this.marker.clear();
        this.ghost.setVisible(false);
        if (p.guideFoundries) {
          for (const b of p.program.buildings.filter(b => b.kind === "foundry")) {
            const pos = project(b.x, b.y);
            this.marker.lineStyle(2, 0xffcf79, 1)
              .strokeCircle(pos.x, pos.y - 42 - b.level * 2 + bob, 16);
          }
        }
        if (p.placing) {
          for (let tx = 0; tx < SIZE; tx++)
            for (let ty = 0; ty < SIZE; ty++) {
              if (placement(p.program, p.placing, tx, ty, p.movingFrom)) continue;
              const q = project(tx, ty);
              this.marker
                .lineStyle(1, 0xc6e3bb, 0.55)
                .beginPath()
                .moveTo(q.x, q.y - 15)
                .lineTo(q.x + 30, q.y)
                .lineTo(q.x, q.y + 15)
                .lineTo(q.x - 30, q.y)
                .closePath()
                .strokePath();
            }
        }
        this.label.setVisible(false);
        if (p.selected) {
          const { x, y } = project(p.selected.x, p.selected.y);
          const current = p.program.buildings.find(b=>b.x===p.selected!.x && b.y===p.selected!.y);
          if (current || p.placing) {
            const title = p.placing ? FACILITIES[p.placing].shortName : FACILITIES[current!.kind].shortName + " · LV " + current!.level;
            if (title !== this.lastLabel) {this.label.setText(title); this.lastLabel=title;}
            const labelY = o.y + (y-49)*camera.size();
            this.label.setPosition(Math.round(o.x+x*camera.size()),Math.round(labelY)).setVisible(labelY>87);
          }
          const bad = p.placing
            ? placement(p.program, p.placing, p.selected.x, p.selected.y, p.movingFrom)
            : "";
          const c = bad ? 0xf28e77 : p.placing ? 0xa8f2c5 : 0xffcb84;
          this.marker
            .lineStyle(2, c)
            .fillStyle(c, 0.24)
            .beginPath()
            .moveTo(x, y - 16)
            .lineTo(x + 32, y)
            .lineTo(x, y + 16)
            .lineTo(x - 32, y)
            .closePath()
            .fillPath()
            .strokePath();
          // Bright front corners stay visible in front of tall sprites.
          this.overlay.fillStyle(c,1);
          for (const side of [-1,1]) {
            for (let i=0;i<6;i++) {
              this.overlay.fillRect(x+side*(32-2*i)-1,y+i,3,3);
            }
          }
          if (p.placing)
            this.ghost
              .setVisible(true)
              .setPosition(x, y)
              .setFrame(frames[p.placing])
              .setTint(bad ? 0xf19888 : 0xb8f1c4);
        }
      }
    }

    const game = new Phaser.Game({
      type: Phaser.CANVAS,
      parent: el,
      transparent: true,
      pixelArt: true,
      roundPixels: true,
      width: el.clientWidth,
      height: el.clientHeight,
      scene: Site,
      banner: false,
      audio: { noAudio: true },
      input: { keyboard: false, mouse: false, touch: false },
      fps: { target: 60, limit: matchMedia("(pointer:coarse)").matches ? 30 : 60 },
    });

    renderer.current=game;
    return () => {
      renderer.current=null;
      camera.destroy();
      if(game.loop.started && !game.loop.running)game.loop.wake();
      game.destroy(true);
    };
  }, []);

  // Simulation and saving run independently of this purely visual loop.
  // Suspend the island behind modal sheets after its first frame has rendered.
  useEffect(()=>{
    const game=renderer.current;
    if(!game)return;
    const covered=()=>{if(state.current.covered)game.loop.sleep()};
    if(props.covered) game.events.once(Phaser.Core.Events.POST_RENDER,covered);
    else if(game.loop.started&&!game.loop.running)game.loop.wake();
    return ()=>{game.events.off(Phaser.Core.Events.POST_RENDER,covered)};
  },[props.covered]);

  return (
    <div
      ref={host}
      className="earth-canvas"
      role="img"
      aria-label="Isometric Earth launch site"
    />
  );
}
