import { memo } from "react";
import { lunarTerrain, LUNAR_SIZE, type LunarTile } from "../../program/lunar";
import { project } from "./isometricViewport";

export const LunarTerrain = memo(function LunarTerrain(){
  return <svg className="lunar-detail" viewBox="-300 -40 600 330" width="600" height="330" shapeRendering="crispEdges">
    {Array.from({length:LUNAR_SIZE**2},(_,i)=>{
      const tile = {x:i%LUNAR_SIZE,y:Math.floor(i/LUNAR_SIZE)};
      const p = project(tile.x,tile.y);
      const type = lunarTerrain(tile);
      return <g key={i} transform={`translate(${p.x} ${p.y})`}>
        {type==="crater" ? <>
          <ellipse rx="20" ry="10" fill="#25283c"/>
          <path d="M-20 1Q-16 14 5 10L17 5 21 0 10 5-9 6Z" fill="#8b92ac"/>
          <path d="M-15 0L-6-5 8-4 14 1 6 4-10 4Z" fill="#404457"/>
        </> : type==="ice" ? <>
          <path d="M-19 1L-8-6 4-3 14-4 22 1 8 7-6 5Z" fill="#86c4dd"/>
          <path d="M-17 1L-7-8-3-3 2-12 6 0 11-6 16 1 4 4Z" fill="#cfecf3"/>
          <path d="M2-12V1L7 1ZM-7-8V2L-2-1Z" fill="#779cc9"/>
        </> : type==="regolith" && <>
          {i%5===0 && <path d="M-19 2L-9-6-5-5 1-10 14 0 22 3 8 6Z" fill="#50556c"/>}
          {i%5===0 && <path d="M-19 2L-9-6-5-5 1-10-1-2-10 2Z" fill="#a7aabe"/>}
          <ellipse cx={i%23-11} cy={i%7-3} rx={2+i%4} ry={1+i%2} fill="#464c63" stroke="#9397a8" strokeWidth=".7"/>
          <path d="M-14 5l3-3 3 3h-6M8-4l2-2 2 2Z" fill="#bdbecc"/>
        </>}
      </g>;
    })}
  </svg>;
});

export function servicePath(from: LunarTile, to: LunarTile) {
  const start = project(from.x,from.y), end = project(to.x,to.y);
  const knee = project(from.x,to.y);
  return `M${start.x} ${start.y}L${knee.x} ${knee.y}L${end.x} ${end.y}`;
}
