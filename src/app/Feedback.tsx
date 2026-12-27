import {useEffect,useRef,useState} from "react";
import {Volume2,VolumeX,Timer,Music2,Feather} from "lucide-react";
import {burning,type Flight} from "../sim/flight";
import {changePreference,cue,foreground,setEngine,unlock,usePreferences} from "./sound";
export {wantsCountdown} from "./sound";

export function Preferences(){
 const prefs=usePreferences();
 return <section className="mixer" aria-label="Sound and display">
   <div className="preferences">
     <button aria-pressed={prefs.sound} onClick={()=>changePreference("sound",!prefs.sound)}>{prefs.sound?<Volume2/>:<VolumeX/>}Sound {prefs.sound?"on":"off"}</button>
     <button aria-pressed={prefs.music} onClick={()=>changePreference("music",!prefs.music)}><Music2/>Music {prefs.music?"on":"off"}</button>
     <button aria-pressed={prefs.countdown} onClick={()=>changePreference("countdown",!prefs.countdown)}><Timer/>Countdown {prefs.countdown?"on":"off"}</button>
     <button aria-pressed={prefs.calm} onClick={()=>changePreference("calm",!prefs.calm)}><Feather/>Reduce motion {prefs.calm?"on":"off"}</button>
   </div>
   {(["effectsLevel","musicLevel"] as const).map(key=>(key==="musicLevel"?prefs.music:prefs.sound)&&
     <label key={key}><span>{key==="musicLevel"?"First Light":"Effects"}</span>
       <input aria-label={key==="musicLevel"?"Music volume":"Effects volume"} type="range" min="0" max="100"
         value={prefs[key]} onChange={e=>changePreference(key,Number(e.target.value))}
         onPointerUp={()=>{if(key==="effectsLevel")cue([660])}}/>
       <output>{prefs[key]}%</output>
     </label>)}
 </section>
}
export function useFlightFeedback(flight:Flight,inFlight:boolean,paused:boolean){
 const last=useRef({flight,status:flight.status,stage:flight.stage,completion:flight.completion,chute:flight.chuteDeployed,legs:flight.legsDeployed});
 useEffect(()=>{
   function click(e:MouseEvent){
     if(e.target instanceof Element && e.target.closest("button:enabled")){unlock();cue([520],.048);}
   }
   const hide=()=>foreground(false),show=()=>foreground(!document.hidden);
   document.addEventListener("click",click,true);
   document.addEventListener("visibilitychange",show);
   window.addEventListener("pagehide",hide);
   window.addEventListener("pageshow",show);
   return ()=>{
     document.removeEventListener("click",click,true);
     document.removeEventListener("visibilitychange",show);
     window.removeEventListener("pagehide",hide);
     window.removeEventListener("pageshow",show);
     setEngine(0,false,false);
   };
 },[]);
 const amount=inFlight&&!paused&&!flight.completion&&!flight.approach&&burning(flight)?flight.throttle:0;
 useEffect(()=>{
   const prev=last.current;
   const same=prev.flight===flight;
   const launch=same&&prev.status==="pad"&&flight.status==="flying";
   setEngine(amount,inFlight&&flight.status==="pad",launch);
   if(inFlight&&same){
     if(!prev.completion&&flight.completion)cue([392,494,587,784],.22);
     else if(prev.status!==flight.status&&flight.status==="lost")cue([247,165,123],.22);
     else if(prev.status!==flight.status&&flight.status==="landed")cue([440,660,880],.17);
     else if(prev.stage!==flight.stage)cue([587,392]);
     else if(!prev.chute&&flight.chuteDeployed)cue([330,490],.18);
     else if(prev.legs!==flight.legsDeployed)cue([180,280],.09);
   }
   last.current={flight,status:flight.status,stage:flight.stage,completion:flight.completion,chute:flight.chuteDeployed,legs:flight.legsDeployed};
 },[amount,inFlight,flight,flight.status,flight.completion,flight.stage,flight.chuteDeployed,flight.legsDeployed]);
}
export function Countdown({cancel,launch}:{cancel:()=>void;launch:()=>void}){
 const [count,set]=useState(3);
 useEffect(()=>{
   if(document.hidden){cancel();return;}
   if(!count){launch();return;}
   cue([count===1?880:440]);
   const timer=setTimeout(()=>set(n=>n-1),800);
   const abort=()=>{if(document.hidden)cancel()};
   document.addEventListener("visibilitychange",abort);
   return ()=>{clearTimeout(timer);document.removeEventListener("visibilitychange",abort)};
 },[count]);
 return <div className="countdown"><strong key={count} role="timer">T−{count}</strong><button onClick={cancel}>Cancel launch</button></div>
}
