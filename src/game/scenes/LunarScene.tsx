import { LunarExpansion } from "./LunarExpansion";
import { LunarTerrain, servicePath } from "./LunarDetails";
import { useEffect, useRef } from "react";
import {
  lunarDraw, LUNAR_KINDS, LUNAR_SIZE, lunarTerrain, lunarPlacement, sameLunarTile,
  type LunarColony, type LunarKind, type LunarTile,
} from "../../program/lunar";
import { isometricViewport, project } from "./isometricViewport";

type Badge = { label: string; color: string; collect: () => void };

interface Props {
  grid:boolean;
  powered:boolean;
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
        if (current.grid) {
          const meter = current.colony.buildings.find(b=>{
            if (!b.tile) return false;
            const p = project(b.tile.x,b.tile.y);
            return Math.abs(art.x-p.x)<20 && Math.abs(art.y-p.y+41)<14;
          });
          if (meter?.tile) { current.onTile(meter.tile); return; }
        }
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

  const hub = buildings.find(b=>b.kind==="hub");
  const destination = buildings.find(b=>b.kind==="extractor") ?? buildings.find(b=>b.kind==="solar");
  return <div className="moon-canvas" role="img" aria-label="Isometric Moon base" ref={host}>
    <div className="lunar-stars" style={{backgroundImage:"url("+import.meta.env.BASE_URL+"art/space.png)"}}/>
    <div className="earthrise" aria-hidden="true"/>
    <div className="moon-board" ref={board} aria-hidden="true">
      {tiles.map(tile => <div key={`${tile.x},${tile.y}`} className="moon-sprite" style={sprite(terrainIndex(tile), tile)} />)}
      <LunarTerrain/>
      <div className="solar-wash"/>
      {buildings.map(b=>{
        const p=project(b.tile.x,b.tile.y);
        return <div key={b.kind} className="lunar-shadow" style={{left:p.x,top:p.y}}/>;
      })}
      {tiles.map(tile => {
        const selected = sameLunarTile(tile, props.selected);
        const invalid = props.placing && lunarPlacement(props.colony, props.placing, tile);
        if (!selected && (!props.placing || invalid)) return null;
        const at = project(tile.x, tile.y);
        return <div key={`${tile.x},${tile.y}`} style={{ left: at.x - 32, top: at.y - 16 }}
          className={`moon-tile${selected ? " selected" : ""}${invalid ? " invalid" : ""}`} />;
      })}
      {buildings.length>1 && <svg className="power-lines" width="600" height="330" viewBox="-300 -40 600 330">
        {buildings.map(b=>{
          if (!hub || b===hub) return null;
          const route = servicePath(hub.tile,b.tile);
          return <g key={b.kind} fill="none">
            <path d={route} stroke="#323747" strokeWidth="5"/>
            <path d={route} stroke={props.grid?(b.standby?"#ff9977":"#75fcff"):"#9497ad"}
              strokeWidth="2" strokeDasharray={b.standby?"4 3":undefined}/>
            {props.grid && props.powered && !b.standby && <path className="grid-flow" style={{animationDirection:b.kind==="solar"?"reverse":"normal"}} d={route} stroke="white" strokeWidth="2" strokeDasharray="4 18"/>}
          </g>;
        })}
      </svg>}
      {hub && destination && !props.placing && <div className="lunar-rover"
        style={{offsetPath:`path("${servicePath(hub.tile,destination.tile)}")`,offsetRotate:"0deg"}}/>}
      {buildings.map(b => <div key={b.kind} className={`moon-sprite facility-${b.kind}${b.standby ? " standby" : ""}`}
        style={sprite(8 + LUNAR_KINDS.indexOf(b.kind), b.tile)}>
          <LunarExpansion kind={b.kind} level={b.level}/>
          {!b.standby && (props.powered || b.kind==="solar") && <i className="facility-light"/>}
      </div>)}
      {props.placing && props.selected && <div className="moon-sprite ghost"
        style={sprite(8 + LUNAR_KINDS.indexOf(props.placing), props.selected)}>
          <LunarExpansion kind={props.placing} level={buildings.find(b=>b.kind===props.placing)?.level ?? 1}/>
      </div>}
      {!props.placing && buildings.map(b => {
        const at = project(b.tile.x, b.tile.y);
        if(props.grid){
          const draw=lunarDraw(b);
          return <span key={b.kind} className="grid-reading" style={{left:at.x,top:at.y-41,color:b.standby?"#ff9b88":draw>0?"#80eed1":"#ffdb92"}}>{b.standby?"Off":(draw>0?"+":"")+draw}</span>
        }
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
