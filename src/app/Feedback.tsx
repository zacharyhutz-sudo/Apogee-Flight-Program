import {useEffect,useState} from "react";
import {Volume2,VolumeX,Timer} from "lucide-react";
import type {Flight} from "../sim/flight";
type Setting="sound"|"countdown";
function read(key:Setting){
 try{return localStorage.getItem("apogee-ui:"+key)==="1"}catch{return false}
}
const settings={sound:read("sound"),countdown:read("countdown")};
let context: AudioContext|undefined;
function unlock(){
 if (!settings.sound || !window.AudioContext) return;
 try{
  context??=new AudioContext();
  if(context.state==="suspended")void context.resume().catch(()=>{});
 }catch{return;}
}
function cue(notes:number[],duration=.12){
 const audio=context;
 if(!settings.sound || !audio || audio.state==="closed")return;
 notes.forEach((freq,i)=>{
  const at=audio.currentTime+i*duration*.8;
  const osc=audio.createOscillator(), volume=audio.createGain();
  osc.type="triangle";osc.frequency.value=freq;
  volume.gain.setValueAtTime(0,at);
  volume.gain.linearRampToValueAtTime(.064,at+.009);
  volume.gain.exponentialRampToValueAtTime(.0001,at+duration);
  osc.connect(volume).connect(audio.destination);
  osc.start(at);osc.stop(at+duration+.01);
 });
}
export function Preferences(){
 const [prefs,set]=useState({...settings});
 function toggle(key:Setting){
  settings[key]=!settings[key];
  try{localStorage.setItem("apogee-ui:"+key,settings[key]?"1":"0")}catch{/* session only */}
  set({...settings});
  if(key==="sound"&&settings.sound){unlock();cue([440,660]);}
 }
 return <div className="preferences">
 <button aria-pressed={prefs.sound} onClick={()=>toggle("sound")}>{prefs.sound?<Volume2/>:<VolumeX/>}Sound {prefs.sound?"on":"off"}</button>
 <button aria-pressed={prefs.countdown} onClick={()=>toggle("countdown")}><Timer/>Countdown {prefs.countdown?"on":"off"}</button>
 </div>
}
export function useFlightFeedback(flight:Flight){
 useEffect(()=>{
  function click(e:MouseEvent){
   if(e.target instanceof Element && e.target.closest("button:enabled")){unlock();cue([520],.048);}
  }
  document.addEventListener("click",click,true);
  return ()=>document.removeEventListener("click",click,true);
 },[]);
 useEffect(()=>{
   if(flight.completion)cue([392,494,587,784],.22);
   else if(flight.status==="lost")cue([247,165,123],.22);
   else if(flight.status==="flying" && flight.t<.6)cue([80,100,124],.28);
   else if(flight.status==="flying" && flight.stage===1)cue([587,392]);
 },[flight.status,flight.completion,flight.stage]);
}
export function wantsCountdown(){return settings.countdown}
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
