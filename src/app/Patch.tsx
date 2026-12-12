import { CONTRACTS, CONTRACT_JOBS } from "../program/program";

export function Patch({name, earned=false}:{name:string; earned?:boolean}) {
  const i=CONTRACT_JOBS.findIndex(k=>CONTRACTS[k].name===name);
  const color=["#6bdfcb","#ffa942","#69bdff","#d09eff","#ff8876","#8be89f","#fed56c","#c7d7ff","#f8ace4"][i]??"#ffd27e";
  return <svg className="patch" viewBox="0 0 60 64" aria-hidden="true">
    <path d="M30 2 56 14V42L30 62 4 42V14Z" fill="#081628" stroke={color} strokeWidth="3"/>
    <path d="M30 7 51 17V39L30 55 9 39V17Z" fill="#17314a" stroke={color}/>
    <path d="M14 36Q30 25 46 36L30 50Z" fill={color} opacity=".75"/>
    <path d="M13 36Q30 25 47 36" fill="none" stroke="#c5f2ff" strokeWidth="2"/>
    {i>=7?<g><circle cx="35" cy="22" r="10" fill="#ccd1dd"/><circle cx="39" cy="19" r="8" fill="#17314a"/></g>:
    [2,3,5].includes(i)?<g transform={`rotate(${i===3?-42:i===2?-22:0} 30 28)`}><ellipse cx="30" cy="28" rx="20" ry={i===3?6:10} fill="none" stroke="white" strokeWidth="2"/><circle cx="48" cy="24" r="3" fill={color}/></g>:
    [4,6].includes(i)?<path fill="#ffe3b7" d="M16 25A14 13 0 0 1 44 25L36 23 30 35 24 23Z"/>:
    <g transform={`rotate(${i===1?34:0} 30 30)`}><path fill="#f5efe3" d="M30 10 35 20V28L39 36 30 32 21 36 25 28V20Z"/><path fill="#ff9838" d="M27 34H33L30 44Z"/><circle cx="30" cy="22" r="3" fill="#224369"/></g>}
    <path d="M15 17h2v3h-2zm28 9h3v2h-3z" fill="white"/>
    {earned&&<g><circle cx="47" cy="48" r="11" fill="#8be8b4" stroke="#091523" strokeWidth="2"/><path d="m42 48 4 4 7-9" fill="none" stroke="#123441" strokeWidth="3"/></g>}
  </svg>
}
