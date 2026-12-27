import {cue,calm} from "./sound";
import {useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState} from "react";
import {ArrowLeft,BatteryCharging,BookOpen,ChevronDown,ChevronLeft,ChevronRight,ChevronUp,Home,Pickaxe} from "lucide-react";
import {charge,description,hold,home,kits,routes,terrain,width,zones,type Kit,type Tile,type World,type SurfaceOrder} from "../program/traverse";
import type {useMission} from "./useMission";
import "./traverse.css";

const center=(id:number)=>[id%width*40+20,Math.floor(id/width)*40+20];
const coord=(id:number)=>"ABCDEFGHI"[id%width]+(Math.floor(id/width)+1);
const parts=Object.keys(kits) as Kit[];

function Hardware({kind}:{kind:"base"|Kit}){
  return <g shapeRendering="crispEdges">
    <ellipse cy="10" rx="16" ry="5" fill="#121425" opacity=".55"/>
    {kind==="base"?<>
      <path d="M-14 11L-9 0H9L14 11M-17 11H-11M11 11H17" stroke="#f6d09a" strokeWidth="3" fill="none"/>
      <path d="M-11 4V-7L-5-14H5L11-7V4Z" fill="#fcf3dc"/>
      <path d="M-11-1H11V5H-11Z" fill="#eda354"/>
      <path d="M-6-9H6V-4H-6Z" fill="#143954"/>
    </>:kind==="solar"?<>
      <path d="M0 10V-10" stroke="#dadcf4" strokeWidth="4"/>
      <path d="M-14-11H14V4H-14Z" fill="#194b99" stroke="#91daff" strokeWidth="2"/>
      <path d="M-6-11V4M0-11V4M6-11V4M-14-4H14" stroke="#8bc8ec"/>
    </>:kind==="rack"?<>
      <path d="M-14-5H14V9H-14Z" fill="#ec9447"/><path d="M-14-10H14V-4H-14Z" fill="#ffe5ab"/>
      <path d="M-9-10V9M8-10V9" stroke="#61455a" strokeWidth="3"/>
    </>:<>
      <path d="M-14 8a14 17 0 0 1 28 0Z" fill="#d6f4e8"/>
      <path d="M-12 1H12V6H-12Z" fill="#39788a"/>
      <path d="M0-8V-16" stroke="#e7f0ff" strokeWidth="2"/><circle cy="-15" r="2" fill="#ff785e"/>
    </>}
  </g>
}

function Rock({t,spent}:{t:Tile;spent:boolean}){
  const color=t.deposit==="ore"?"#ffbd66":t.deposit==="ice"?"#77eaff":"#e2a5ff";
  if(t.terrain==="crater")return <g transform={`rotate(${t.variant*19})`}>
    <ellipse cy="2" rx="16" ry="13" fill="#ecd8cb" opacity=".45"/>
    <ellipse cy="-1" rx="16" ry="13" fill="#18172c" opacity=".65"/>
    <ellipse cx="-2" cy="3" rx="12" ry="8" fill="#a99baf" opacity=".27"/>
  </g>;
  return <>
    {t.terrain==="ridge"&&<path d="M-18 11-10-7-4 0 4-12 18 11Z" fill="#282337" opacity=".48" stroke="#ffe0bc" strokeOpacity=".38"/>}
    {t.deposit && (spent ? <path d="M-5 1l4 4 7-9" fill="none" stroke="#9efae1" strokeWidth="3"/>:
      <g>
        <circle r="14" fill="#101b30" opacity=".86" stroke={color}/>
        {t.deposit==="science"?<path d="M0-10 3-3 10 0 3 3 0 10-3 3-10 0-3-3Z" fill={color}/>:
        t.deposit==="ice"?<path d="M0-9V9M-8-5 8 5M-8 5 8-5" stroke={color} strokeWidth="3"/>:
        <path d="M-9 6-6-5 0-9 8-4 9 6Z" fill={color}/>}
      </g>)}
  </>;
}

export function TraversePanel({m,w,back}:{m:ReturnType<typeof useMission>;w:World;back?:()=>void}){
  const p=m.mission.program, r=p.traverses?.[w], mars=p.frontier?.mars.pathfinder;
  const [tab,show]=useState<"Drive"|"Build"|"Log">("Drive"),[target,aim]=useState<number|null>(null);
  const [note,say]=useState(""),[tow,confirm]=useState(false);
  const [seed]=useState(()=>Date.now()>>>0);
  const [drive,animate]=useState<number[]>([]);
  const begin=useCallback((node:SVGAnimateMotionElement|null)=>node?.beginElement?.(),[]);
  const wrap=useRef<HTMLElement>(null);
  useLayoutEffect(()=>{const d=wrap.current?.closest("dialog");if(d)d.scrollTop=0},[tab,!!r]);
  const tiles=useMemo(()=>terrain(r?.seed??seed,w,r?.zone??0),[seed,r?.seed,r?.zone,w]);
  const pos=r?.pos??home, map=r?.maps[r.zone], built=map?.posts??{};
  const here=tiles[pos],to=target??pos;
  const {cost,prev}=useMemo(()=>routes(tiles,pos),[tiles,pos]);
  const path:number[]=[];
  if(target!==null && Number.isFinite(cost[to]))for(let i=to;i>=0;i=prev[i])path.unshift(i);
  const isSpent=(id:number)=>!!(map?.banked.includes(id)||r?.cargo.includes(id));
  const mod=(id:number)=>parts.find(k=>built[k]===id);
  const canSample=here.deposit&&!isSpent(pos);
  const supplies=()=>[w==="moon"?p.lunar.exoticOre:mars!.ore,w==="moon"?p.lunar.waterIce:mars!.water,p.research];
  const [ore,ice]=supplies();
  const resource=w==="moon"?"ice":"water";
  function act(a:SurfaceOrder){
    const before=supplies(), field=a.field;
    const err=m.runExpedition(a);
    aim(null);confirm(false);
    if(err){say(err);return}
    if(field==="sample")cue([770,1030],.1);
    if(field==="install")cue([260,390,520]);
    if(field==="move"&&r?.pos===home)cue([430,645]);
    if(a.field==="move" && !calm() && !window.matchMedia("(prefers-reduced-motion: reduce)").matches){
      const route:number[]=[];
      for(let i=a.to;i>=0;i=prev[i])route.unshift(i);
      animate(route);
    }else animate([]);
    if(field==="sample")say(description(w,here).join(" · "));
    else if(field==="tow")say("Rover recovered. Dropped samples can be collected again.");
    else if(field==="move" && r?.pos===home){
      const adds=supplies().map((n,i)=>Math.round(n-before[i]));
      say("Recharged · "+adds.map((n,i)=>"+"+n+" "+["ore",resource,"RD"][i]).join(" · "));
    }else if(field==="install")say(kits[a.kit].label+" installed at "+coord(pos)+".");
    else say("");
  }
  function step(offset:number){
    if((offset===1 && pos%9===8)||(offset===-1 && pos%9===0))return;
    const id=pos+offset;
    if(!tiles[id]||tiles[id].terrain==="crater")return;
    act({world:w,field:"move",to:id});
  }
  useEffect(()=>{
    if(!r||tab!=="Drive")return;
    const key=(e:KeyboardEvent)=>{
      const n=({ArrowLeft:-1,ArrowRight:1,ArrowUp:-9,ArrowDown:9} as Record<string,number>)[e.key];
      if(n && !e.metaKey && !e.altKey && !e.ctrlKey){e.preventDefault();if(!e.repeat)step(n)}
    };
    window.addEventListener("keydown",key);
    return ()=>window.removeEventListener("keydown",key);
  });
  const [x,y]=center(pos), dest=tiles[to], kit=mod(to);
  const name=to===home?"Lander":kit?kits[kit].label:isSpent(to)?"Sample logged":description(w,dest)[0];
  const enough=r&&cost[to]<=r.energy;
  const safe=r&&cost[to]+routes(tiles,to).cost[home]<=r.energy;
  const colors=w==="moon"?["#595d77","#626883","#737992","#656d86"]:["#995242","#ad6448","#bb6d50","#b06146"];
  return <section ref={wrap} className={"traverse "+w}>
    <div className="field-map">
      {back&&<button onClick={back}><ArrowLeft size={16}/>Settlement</button>}
      <header><strong>{zones[w][r?.zone??0]}</strong><small>{map?.banked.length??0}/6 returned</small></header>
      <svg viewBox="0 0 360 360" role="group" aria-label="Rover map">
        {tiles.map(t=>{
          const [cx,cy]=center(t.id), post=mod(t.id);
          const v=t.variant;
          return <g key={t.id} transform={`translate(${cx} ${cy})`} role="button"
            aria-label={coord(t.id)+" "+(t.id===home?"Lander":post?kits[post].label:t.terrain==="crater"?"Crater":isSpent(t.id)?"Logged":description(w,t)[0])}
            aria-disabled={!r||t.terrain==="crater"} onClick={()=>{
              if(!r)return;
              if(t.terrain==="crater"){say("Crater wall. Pick a different tile.");aim(null);return}
              aim(t.id===pos?null:t.id);say("");confirm(false);show("Drive");
            }}>
            <rect x="-20" y="-20" width="40" height="40" fill={colors[v%4]} stroke="#16182e" strokeOpacity=".3"/>
            <path d={`M-20 ${v-6} L${v-7} -10 20 ${5-v}V20H-20Z`} fill="#161128" opacity=".1"/>
            <path transform={`rotate(${v*90})`} fill="#fff2d7" opacity=".37" d="M-15 11h4v2h-4zM11-10h2v2h-2zM-8-14h2v1h-2zM13 15h3v1h-3z"/>
            <Rock t={t} spent={isSpent(t.id)}/>
            {t.id===home?<Hardware kind="base"/>:post?<Hardware kind={post}/>:null}
          </g>
        })}
        <g pointerEvents="none">
          {target!==null&&<>
            <polyline points={path.map(i=>center(i).join(",")).join(" ")} stroke="#141825" strokeWidth="5" fill="none"/>
            <polyline points={path.map(i=>center(i).join(",")).join(" ")} stroke={enough?"#8bffe4":"#ff9575"} strokeDasharray="5 4" strokeWidth="3" fill="none"/>
            <rect x={center(to)[0]-18} y={center(to)[1]-18} width="36" height="36" fill="none" stroke="#ffdd88" strokeWidth="3"/>
          </>}
          {r&&<g transform={`translate(${x} ${y})`}><g className="field-buggy">
            {drive.length>1&&<animateMotion key={drive.join("-")} begin="indefinite" ref={begin}
              path={"M"+drive.map(i=>{const [dx,dy]=center(i);return (dx-x)+" "+(dy-y)}).join(" L")}
              dur={Math.min(.65,drive.length*.08)+"s"}/>}
            <rect x="-18" y="-18" width="36" height="36" fill="#142b3c" stroke="#83ffe6" strokeWidth="2" rx="7"/>
            {[-10,0,10].map(i=><path key={i} transform={`translate(0 ${i})`} d="M-14-4h6v8h-6zM8-4h6v8H8z" fill="#070e1c" stroke="#8a99b1"/>)}
            <rect x="-9" y="-11" width="18" height="22" fill="#f1e6cb"/>
            <path d="M-9-4H9V3H-9Z" fill="#fa9d41"/><path d="M-5-9H5V-5H-5ZM-5 5H5V10H-5Z" fill="#254972"/>
          </g></g>}
        </g>
      </svg>
      <div className="field-key"><span>⬟ Ore</span><span>✳ {w==="moon"?"Ice":"Water"}</span><span>✦ Science</span><span>◉ Crater</span></div>
    </div>
    <div className="field-controls">
      {!r||!map?<><strong>Scout rover · {w==="moon"?"Moon":"Mars"}</strong>
        <p>Drive to a deposit, collect a sample and bring it back to the lander. Return three samples to open another sector.</p>
        <button className="primary" onClick={()=>act({field:"start",world:w,seed})}>Deploy rover</button>
      </>:<>
        <header><span><BatteryCharging size={16}/> {r.energy}/{charge}</span><span>Cargo {r.cargo.length}/{hold(map)}</span><span>{Math.floor(ore)} ore · {Math.floor(ice)} {resource}</span></header>
        <nav>{(["Drive","Build","Log"] as const).map(k=><button key={k} aria-pressed={k===tab} onClick={()=>{show(k);aim(null);say("");confirm(false)}}>{k}</button>)}</nav>
        {note&&<p role="status">{note}</p>}
        {tab==="Drive"?<>
          <header><strong>{coord(to)} · {name}</strong><small>{target===null?"Current tile":Number.isFinite(cost[to])?cost[to]+" energy":"No route"}</small></header>
          {target!==null ? <>
            <button disabled={!enough} className="primary" onClick={()=>act({field:"move",world:w,to})}>Drive to {coord(to)}</button>
            {!safe && <p className="field-warn">{enough?"Low return charge. Consider a solar mast.":"Beyond battery range."}</p>}
          </>:canSample?<button className="primary" disabled={r.cargo.length>=hold(map)} onClick={()=>act({field:"sample",world:w})}><Pickaxe size={15}/>{r.cargo.length>=hold(map)?"Cargo full":"Collect sample"}</button>:
          <p>Tap a tile to plot a route or steer with the arrows. Ridges cost two energy.</p>}
          <div className="drive-pad">{[[-1,ChevronLeft,"West"],[-9,ChevronUp,"North"],[9,ChevronDown,"South"],[1,ChevronRight,"East"]].map(([n,icon,label])=>{
            const Icon=icon as typeof ChevronUp,id=pos+Number(n);
            return <button key={String(label)} aria-label={"Drive "+label} onClick={()=>step(Number(n))} disabled={!tiles[id]||tiles[id].terrain==="crater"||Math.abs(id%9-pos%9)>1||cost[id]>r.energy}><Icon size={18}/></button>
          })}</div>
          {pos!==home && (cost[home]<=r.energy?<button onClick={()=>act({field:"move",world:w,to:home})}><Home size={15}/>Return to lander · {cost[home]} energy</button>:
            <button onClick={()=>tow?act({field:"tow",world:w}):confirm(true)}>{tow?"Confirm tow · leave samples":"Emergency tow"}</button>)}
          {pos===home && <><p>Returning recharges the rover. Local storage limits apply. Finish all six sites for 10 bonus RD.</p>
            {zones[w].map((name,i)=><button key={name} aria-pressed={r.zone===i} disabled={i>=r.maps.length&&(i>r.maps.length||r.maps[i-1].banked.length<3)} onClick={()=>act({field:"zone",world:w,to:i})}>{name} · {r.maps[i]?.banked.length??0}/6</button>)}</>}
        </>:tab==="Build"?<>
          <p>Install modules at the rover’s location on an empty tile. Each sector has its own outpost.</p>
          {parts.map(k=><article key={k}><p>{kits[k].detail}</p><button disabled={pos===home||!!here.deposit||!!mod(pos)||built[k]!==undefined||ore<kits[k].cost}
            onClick={()=>act({world:w,field:"install",kit:k})}>{kits[k].label} · {built[k]!==undefined?coord(built[k]!):kits[k].cost+" ore"}</button></article>)}
        </>:<>
          <strong><BookOpen size={16}/> Field journal</strong>
          {!map.banked.length&&<p>Return samples to record your findings.</p>}
          {map.banked.map(id=><article key={id}><strong>{coord(id)} · {description(w,tiles[id])[0]}</strong><p>{description(w,tiles[id])[1]}</p></article>)}
        </>}
      </>}
    </div>
  </section>;
}
