import {useState} from "react";
import {ArrowLeft} from "lucide-react";
import {landingIssue,plot,pulse,release,type WindowPlan,type Lander} from "../program/piloting";
import {entry,launchIssue,type MarsAction,type Pathfinder} from "../program/mars";
import type {Program} from "../program/program";

const rad=Math.PI/180;
export function Trajectory({course,remaining}:{course:WindowPlan;remaining?:number}){
  const path=plot(0,course);
  const {point,E,drift,safe}=path;
  const time=remaining===undefined?0:Math.max(0,1-remaining/path.duration);
  const xyz=(i:number)=>{
    const [x,y]=point(i);
    return [154+58*x,100-58*y];
  };
  const mars=(t:number)=>[154+58*1.524*Math.cos(t),100-58*1.524*Math.sin(t)];
  const [endX,endY]=xyz(E), [mx,my]=mars(course.lead*rad+drift);
  const [px,py]=mars(course.lead*rad+drift*time);
  const M=time*(E-path.e*Math.sin(E));
  let u=M;
  for(let i=0;i<7;i++)u-=(u-path.e*Math.sin(u)-M)/(1-path.e*Math.cos(u));
  const [cx,cy]=xyz(u);
  const line=Array.from({length:81},(_,i)=>xyz(E*i/80).join(",")).join(" ");
  return <svg className="solar-chart" viewBox="0 0 320 200" role="img" aria-label="Transfer arc with target at Mars arrival">
    {Array.from({length:68},(_,i)=><circle key={i} cx={(i*157)%320} cy={(i*i*13)%200} r={i%6?.55:1.1} fill="#9cb9cf"/>)}
    <g fill="none" stroke="#477291"><circle cx="154" cy="100" r="58"/><circle cx="154" cy="100" r={58*1.524}/></g>
    <path d={`M154 100H212M154 100L${px} ${py}`} fill="none" strokeDasharray="3 4" stroke="#84b7c6"/>
    <polyline points={line} fill="none" stroke={safe?"#66eed4":"#ffc368"} strokeWidth="2.4"/>
    <circle cx="154" cy="100" r="15" fill="#ffb942" opacity=".22"/>
    <circle cx="154" cy="100" r="9" fill="#ffcf73"/>
    <circle cx="212" cy="100" r="6" fill="#56beed"/>
    <circle cx={px} cy={py} r="6" fill="#fa875c"/>
    <circle cx={mx} cy={my} r="8" fill="none" stroke="#ff925e" strokeWidth="1.8"/>
    <path d={`M${mx} ${my}L${endX} ${endY}`} stroke="#ffa680" strokeDasharray="3 3"/>
    <circle cx={endX} cy={endY} r="3" fill="#c9f9ed"/>
    {remaining!==undefined&&<circle cx={cx} cy={cy} r="4" fill="#fff" stroke="#153e54"/>}
    <g fontSize="10" fill="#b9d9f2"><text x="11" y="17">SOL / 01</text><text x="222" y="112">EARTH</text>
      <text x="11" y="180" fill="#ffaf83">○ Mars at arrival</text><text x="11" y="193" fill="#bdffef">● Intercept</text>
      <text x="307" y="188" textAnchor="end">{course.lead}° LEAD</text></g>
  </svg>
}

type PilotProps={back:()=>void;act:(a:MarsAction)=>void;note:string;practice?:boolean};
export function TransferPilot({p,act,note,back,practice}:PilotProps & {p:Program}){
  const [boost,setBoost]=useState(3000), [lead,setLead]=useState(35);
  const path=plot(p.simTimeSec,{boost,lead});
  const issue=practice?"":launchIssue(p,false) || (path.fuel>p.frontier!.depot?"Send a tanker or reduce the burn.":"");
  return <section className="expeditions pathfinder pilot">
    <div className="exp-nav">
      <button onClick={back}><ArrowLeft size={15}/>{practice?"Exit practice":"Guided transfer"}</button>
      <Trajectory course={{boost,lead}}/>
      <div className="exp-summary"><span>{practice?"PRACTICE":"TRANSFER BURN"}</span><span>{path.fuel}/{practice?160:p.frontier!.depot} fuel</span></div>
    </div>
    <div className="exp-body">
      <article><header>Departure boost<b>{boost} m/s</b></header>
        <input aria-label="Departure boost" type="range" min={2600} max={4000} step={25} value={boost} onChange={e=>setBoost(+e.target.value)}/>
        <small>{path.reaches?(path.fast?"Fast arrival · hotter entry":"Low-energy transfer"):"Increase the burn to reach 1.524 AU."} · Ap {path.far.toFixed(3)} AU</small>
      </article>
      <article><header>Mars lead at departure<b>{lead}°</b></header>
        <input aria-label="Mars lead" type="range" min={0} max={90} value={lead} onChange={e=>setLead(+e.target.value)}/>
        <div className="exp-tabs"><button disabled={!lead} onClick={()=>setLead(lead-1)}>−1°</button><button disabled={lead===90} onClick={()=>setLead(lead+1)}>+1°</button></div>
        <p role="status">{!path.reaches?"No crossing":path.safe?"Intercept locked":(path.error>0?"Reduce":"Increase")+" lead by "+Math.abs(path.error).toFixed(1)+"°"}</p>
        <small>Meet Mars within 1.25° of the crossing. The depot waits for your selected alignment.</small>
      </article>
      {practice?<p>Practice skips the wait and flies a 12° entry for you. No fuel cost or changes to your settlement.</p>:<p>Window in {Math.ceil(path.wait)}s · {path.duration}s cruise · compressed time</p>}
      {(note||issue)&&<p className="exp-issue">{note||issue}</p>}
      <button className="primary" disabled={!path.safe||!!issue} onClick={()=>act({mars:"pilot",boost,lead})}>{practice?"Simulate transfer":"Launch transfer · "+path.fuel+" fuel"}</button>
    </div>
  </section>
}

function DescentView({now,next,power}:{now:Lander;next:Lander;power:number}){
  const top=Math.max(30,now.h*1.18,next.h*1.15);
  const range=Math.max(110,Math.abs(now.x)+15,Math.abs(next.x)+15);
  const x=(v:number)=>160+133*v/range, y=(h:number)=>178-155*h/top;
  const pad=133*20/range;
  return <svg className="solar-chart" viewBox="0 0 320 210" role="img" aria-label="Mars lander, landing pad and end of selected maneuver">
    <defs><linearGradient id="mars-haze" x2="0" y2="1"><stop stopColor="#29213e"/><stop offset="1" stopColor="#ef9559"/></linearGradient></defs>
    <path d="M0 0H320V210H0Z" fill="url(#mars-haze)"/>
    <circle cx="263" cy="59" r="23" fill="#ffa45d" opacity=".26"/><circle cx="263" cy="59" r="13" fill="#ffe6b9"/>
    <path d="M0 122 30 107 85 135 110 128 180 150 247 105 267 110 320 84V210H0Z" fill="#a55043"/>
    <path d="M0 144 47 123 119 158 210 149 252 131 320 151V210H0Z" fill="#753647"/>
    <path d="M0 178H320V210H0Z" fill="#4f293b"/>
    <path d="M0 180H320V188L275 184 225 187 133 182 30 189 0 185Z" fill="#cc7552"/>
    <rect x={160-pad} y="25" width={2*pad} height="153" fill="#71f4dd" opacity=".14"/>
    <path d={`M${160-pad} 178h${2*pad}`} stroke="#92ffe4" strokeWidth="5"/>
    <g fill="#fff2d4" fontSize="10"><text x="10" y="15">RADAR · {top.toFixed(0)} m</text>
      <text x="310" y="15" textAnchor="end">T+ {now.elapsed.toFixed(1)} s</text>
      <text x="160" y="200" textAnchor="middle">UTOPIA  /  ±20 m</text></g>
    <path d={`M${x(now.x)} ${y(now.h)}L${x(next.x)} ${y(next.h)}`} stroke="#d3fff7" strokeDasharray="4 3" strokeWidth="2"/>
    <circle cx={x(next.x)} cy={y(next.h)} r="6" fill="none" stroke="#b6ffec" strokeWidth="2"/>
    <g transform={`translate(${x(now.x)} ${y(now.h)})`}>
      {power>0 && now.fuel>0 && <path d={`M-5-4L0 ${power*.18} 5-4Z`} fill="#ffd683"/>}
      <path d="M-16 0L-8-11H8L16 0M-20 0h8M12 0h8" stroke="#f6daa2" fill="none" strokeWidth="2"/>
      <path d="M-12-8V-16L-5-22H5L12-16V-8Z" fill="#f5eaff"/>
      <rect x="-12" y="-11" width="24" height="4" fill="#ffad43"/>
      <rect x="-6" y="-18" width="12" height="5" fill="#193650"/>
    </g>
  </svg>
}

export function LandingPilot({d,act,back,note,practice}:PilotProps & {d:Pick<Pathfinder,"speed"|"controls">}){
  const [power,throttle]=useState(0), [seconds,time]=useState(5), [trim,steer]=useState(0);
  const l=d.controls??release(d.speed), next=pulse(l,{power,seconds,trim});
  const margin=(v:Lander)=>v.h-Math.max(0,Math.max(0,v.down)**2-4)/(2*(15-3.71));
  const room=margin(l);
  const late=next.h>0 && margin(next)<-1;
  return <section className="expeditions pathfinder pilot">
    <div className="exp-nav">
      <button onClick={back}><ArrowLeft size={15}/>{practice?"Practice · Return to transfer":d.controls?"Reset to chute release":"Guided landing"}</button>
      <DescentView now={l} next={next} power={power}/>
      <div className="readings">
        <div>Height<strong>{l.h.toFixed(1)} m</strong></div>
        <div>{l.down<0?"Rising":"Down"}<strong>{Math.abs(l.down).toFixed(1)} m/s</strong></div>
        <div>Fuel Δv<strong>{l.fuel.toFixed(0)} m/s</strong></div>
        <div>Offset<strong>{l.x.toFixed(1)} m</strong></div>
        <div>Drift<strong>{l.vx.toFixed(1)} m/s</strong></div>
        <div>Brake room<strong>{room.toFixed(1)} m</strong></div>
      </div>
      <small>Touch down within 20 m at ≤5 m/s down and ≤2 m/s sideways. Trim left to reduce positive drift.</small>
    </div>
    <div className="exp-body">
      <article>
        <header>Throttle<b>{power}%</b></header>
        <input aria-label="Lander throttle" type="range" min={0} max={100} value={power} onChange={e=>throttle(+e.target.value)}/>
        <div className="exp-tabs">{[0,23,100].map((v,i)=><button key={v} aria-pressed={power===v} onClick={()=>throttle(v)}>{["Cut","Glide","Full"][i]}</button>)}</div>
        <header>Side trim · m/s<b>{trim>0?"+":""}{trim}</b></header>
        <div className="exp-tabs">{[-2,-1,0,1,2].map(v=><button key={v} disabled={Math.abs(v)>l.fuel} aria-pressed={trim===v} onClick={()=>steer(v)}>{v>0?"+":""}{v}</button>)}</div>
        <header>Command duration</header>
        <div className="exp-tabs">{[.25,1,3,5].map(v=><button key={v} aria-pressed={seconds===v} onClick={()=>time(v)}>{v}s</button>)}</div>
      </article>
      <p role="status" data-alert={late||(!next.h&&!!landingIssue(next))}>{next.h===0?(landingIssue(next)||"Safe touchdown forecast"):
        "Next · "+next.h.toFixed(1)+" m · "+Math.abs(next.down).toFixed(1)+" m/s "+(next.down<0?"up":"down")+" · offset "+next.x.toFixed(1)+" m · drift "+next.vx.toFixed(1)+" m/s · brake room "+margin(next).toFixed(1)+" m"}</p>
      {late&&<small className="exp-issue">Too little room to brake. Shorten the step or raise thrust.</small>}
      <button className="primary" onClick={()=>{act({mars:"pulse",seconds,power,trim});steer(0)}}>Fly {seconds}s</button>
      {note&&<p className="exp-issue">{note}</p>}
      <small>{l.h>40?"Coast until brake room approaches 15 m, then use full thrust. Shorten the next step before you reverse.":"Use glide near 2 m/s, then cut or brake in short steps."} The ring predicts the next position. Commands pause between steps.</small>
    </div>
  </section>;
}

// Practice holds only component state. It cannot launch an expedition, debit
// the save or overwrite the player's existing Pathfinder settlement.
export function PracticePilot({p,back}:{p:Program;back:()=>void}){
  const [start,begin]=useState<Lander>(),[lander,fly]=useState<Lander>();
  if(!lander||!start)return <TransferPilot p={p} back={back} practice note="" act={a=>{
    if(a.mars!=="pilot")return;
    const path=plot(p.simTimeSec,a);
    if(!path.safe)return;
    const l=release(entry(path.fast,12).speed);
    begin(l);fly(l);
  }}/>;
  if(lander.h===0)return <section className="expeditions pathfinder">
    <div className="exp-nav"><DescentView now={lander} next={lander} power={0}/></div>
    <div className="exp-body">
      <article><header>Practice complete</header>
        <p>{landingIssue(lander)||"Safe touchdown"}</p>
        <small>{lander.down.toFixed(1)} m/s down · {lander.vx.toFixed(1)} m/s drift · {lander.x.toFixed(1)} m offset</small>
      </article>
      <button onClick={()=>fly(start)}>Retry descent</button>
      <button onClick={back}>Exit practice</button>
    </div>
  </section>;
  return <LandingPilot practice d={{speed:start.down,controls:lander}} note="" back={()=>fly(undefined)}
    act={a=>{if(a.mars==="pulse")fly(pulse(lander,a))}}/>;
}
