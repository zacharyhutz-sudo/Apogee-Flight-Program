import type { LunarKind } from "../../program/lunar";

function Dome({x,y,size=1}:{x:number;y:number;size?:number}) {
  return <g transform={`translate(${x} ${y}) scale(${size})`}>
    <path fill="#35445b" d="M-14 0 0-7 14 0V4L0 11-14 4Z"/>
    <path fill="#a9b9ca" d="M-14 0 0-7 14 0 0 7Z"/>
    <path fill="#e7f3f1" d="M-11 0V-6L-7-12-2-15H4L9-10 11-5V0L0 5Z"/>
    <path fill="#7893ac" d="M1-15H4L9-10 11-5V0L0 5 5-5Z"/>
    <path fill="#4683a0" d="M-10-6-6-11-2-12 2-6-2-3Z"/>
    <path stroke="#224463" strokeWidth="2" d="M-11-3-1 1 10-3"/>
    <path stroke="#ffc673" strokeDasharray="2 2" strokeWidth="2" d="M-10-2-1 2 9-2"/>
  </g>;
}

export function LunarExpansion({kind, level}:{kind:LunarKind;level:number}) {
  if (kind!=="habitat" && level<2) return null;
  return <svg width="80" height="104" viewBox="-40 -80 80 104" shapeRendering="crispEdges"
    style={{position:"absolute",inset:0}} data-expansion={kind} data-level={level}>
    {kind==="habitat" && <>
      <path fill="#34465c" d="M-28 0 0-14 28 0V4L0 18-28 4Z"/>
      <path fill="#7b93ac" d="M-28 0 0-14 28 0 0 14Z"/>
      <Dome x={0} y={-4} size={1.22}/>
    </>}
    {level>=2 && (kind==="solar" ?
      <path fill="#648ddd" stroke="#bedaf1" d="M-27 4-12-3 2 4-13 11Z"/> :
      kind==="habitat" ? <Dome x={-15} y={2} size={.65}/> :
      <g>
        <path fill="#455d77" d="M-24 1-16-3-8 1V7L-16 11-24 7Z"/>
        <path fill="#d5dde6" d="M-24 1-16-3-8 1-16 5Z"/>
        <path fill="#8299ae" d="M-24 1-16 5V11L-24 7Z"/>
        <path stroke="#ffd384" d="M-22 5-17 7"/>
      </g>)}
    {level>=3 && (kind==="habitat" ? <Dome x={14} y={3} size={.72}/> :
      <g transform="translate(16 1)">
        <path fill="#64748c" d="M-6-12H6V3L0 6-6 3Z"/>
        <path fill="#c0d5dc" d="M-6-12H0V6L-6 3Z"/>
        <ellipse rx="6" ry="3" cy="-12" fill="#e1eff0"/>
        <path stroke={kind==="extractor"?"#ffa758":"#65deeb"} strokeWidth="2" d="M-6-7 0-4 6-7"/>
      </g>)}
    {level>=4 && <g>
      <path stroke="#c7e0ec" strokeWidth="2" d="M-12 1V-29M-16-22H-8M-17-18H-7"/>
      <path fill="#ffbd55" d="M-14-30H-10V-27H-14Z"/>
      <path fill="#9bafc6" d="M-11 8 1 2 10 7-2 13Z"/>
      <path fill="#30578e" d="M-8 8 1 4 7 7-2 11Z"/>
    </g>}
  </svg>;
}
