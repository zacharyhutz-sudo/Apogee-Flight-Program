import { useEffect, useRef } from "react";
import {
  LUNAR_KINDS, LUNAR_SIZE, lunarTerrain, lunarPlacement, sameLunarTile,
  type LunarColony, type LunarKind, type LunarTile,
} from "../../program/lunar";
import { isometricViewport, project } from "./isometricViewport";

type Badge = { label: string; color: string; collect: () => void };

interface Props {
  colony: LunarColony;
  selected?: LunarTile;
  placing?: LunarKind;
  badges: Partial<Record<LunarKind, Badge>>;
  onTile: (tile: LunarTile) => void;
}

const tiles = Array.from({ length: LUNAR_SIZE ** 2 }, (_, i) => ({
  x: i % LUNAR_SIZE, y: Math.floor(i / LUNAR_SIZE),
})).sort((a, b) => a.x + a.y - b.x - b.y);

const terrainIndex = (tile: LunarTile) => {
  const terrain = lunarTerrain(tile);
  return terrain === "crater" ? 6 : terrain === "ice" ? 5 : terrain === "track" ? 4
    : (tile.x * 13 + tile.y * 7) % 4;
};

const sprite = (index: number, tile: LunarTile) => {
  const { x, y } = project(tile.x, tile.y);
  return {
    left: x - 40, top: y - 80,
    backgroundPosition: `${-80 * (index % 8)}px ${-104 * Math.floor(index / 8)}px`,
  };
};

export function LunarScene(props: Props) {
  const host = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  latest.current = props;

  useEffect(() => {
    const camera = isometricViewport(host.current!, (tile, art, scale) => {
      const current = latest.current;
      if (!current.placing) {
        const elements = board.current!.querySelectorAll<HTMLElement>("[data-collect-kind]");
        const hit = Array.from(elements).find(el => {
          const x = Number(el.dataset.x), y = Number(el.dataset.y);
          return Math.abs(art.x - x) <= Math.max(15, 20 / scale) &&
            Math.abs(art.y - y) <= Math.max(13, 18 / scale);
        });
        if (hit) {
          current.badges[hit.dataset.collectKind as LunarKind]?.collect();
          return;
        }
        const touched = current.colony.buildings.flatMap(b => b.tile ? [{ tile: b.tile }] : [])
          .sort((a, b) => b.tile.x + b.tile.y - a.tile.x - a.tile.y).find(building => {
          const p = project(building.tile.x, building.tile.y);
          return Math.abs(art.x - p.x) < 22 && art.y > p.y - 33 && art.y < p.y + 9;
        });
        if (touched?.tile) tile = touched.tile;
      }
      if (tile.x >= 0 && tile.x < LUNAR_SIZE && tile.y >= 0 && tile.y < LUNAR_SIZE) current.onTile(tile);
    }, () => {}, paint);
    function paint() {
      const { x, y } = camera.origin();
      board.current!.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) scale(${camera.size()})`;
    }
    paint();
    return camera.destroy;
  }, []);

  const buildings = props.colony.buildings.flatMap(b => b.tile ? [{ ...b, tile: b.tile }] : [])
    .sort((a, b) => a.tile.x + a.tile.y - b.tile.x - b.tile.y);

  return <div className="moon-canvas" role="img" aria-label="Isometric Moon base" ref={host}>
    <div className="moon-board" ref={board} aria-hidden="true">
      {tiles.map(tile => <div key={`${tile.x},${tile.y}`} className="moon-sprite" style={sprite(terrainIndex(tile), tile)} />)}
      {tiles.map(tile => {
        const selected = sameLunarTile(tile, props.selected);
        const invalid = props.placing && lunarPlacement(props.colony, props.placing, tile);
        if (!selected && (!props.placing || invalid)) return null;
        const at = project(tile.x, tile.y);
        return <div key={`${tile.x},${tile.y}`} style={{ left: at.x - 32, top: at.y - 16 }}
          className={`moon-tile${selected ? " selected" : ""}${invalid ? " invalid" : ""}`} />;
      })}
      {buildings.map(b => <div key={b.kind} className={`moon-sprite${b.standby ? " standby" : ""}`}
        style={sprite(8 + LUNAR_KINDS.indexOf(b.kind), b.tile)} />)}
      {props.placing && props.selected && <div className="moon-sprite ghost"
        style={sprite(8 + LUNAR_KINDS.indexOf(props.placing), props.selected)} />}
      {!props.placing && buildings.map(b => {
        const at = project(b.tile.x, b.tile.y);
        const badge = props.badges[b.kind];
        if (!badge && !b.standby) return null;
        const y = at.y - 43;
        return <span key={b.kind} className={`moon-badge${badge ? " ready" : ""}`}
          data-collect-kind={badge ? b.kind : undefined} data-x={at.x} data-y={y}
          style={{ left: at.x, top: y, color: badge?.color }}>{badge?.label ?? "Ⅱ"}</span>;
      })}
    </div>
  </div>;
}
