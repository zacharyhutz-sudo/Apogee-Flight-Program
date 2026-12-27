// Sound belongs to the device. Loading a pilot's save never changes this mixer.
import { useSyncExternalStore } from "react";

const defaults = {sound:false, music:false, countdown:false, calm:false, effectsLevel:55, musicLevel:34};
type Prefs = typeof defaults;
function read<K extends keyof Prefs>(key:K):Prefs[K] {
  try {
    const raw=localStorage.getItem("apogee-ui:"+key);
    if(raw!==null){
      if(typeof defaults[key]==="boolean")return (raw==="1") as Prefs[K];
      if(/^\d+$/.test(raw)&&+raw<=100)return Number(raw) as Prefs[K];
    }
  } catch { /* A private tab may have no durable storage. */ }
  return defaults[key];
}
let prefs={...defaults};
for(const key of Object.keys(defaults) as (keyof Prefs)[])Object.assign(prefs,{[key]:read(key)});
const listeners=new Set<()=>void>();
function subscribe(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn)}}
export const usePreferences=()=>useSyncExternalStore(subscribe,()=>prefs);
export const wantsCountdown=()=>prefs.countdown;
export const calm=()=>prefs.calm;
function applyMotion(){document.documentElement.classList.toggle("calm",prefs.calm)}
if(typeof document!=="undefined")applyMotion();

let ctx:AudioContext|undefined;
let fx:GainNode|undefined,score:GainNode|undefined;
let thrust=0,atPad=false,hidden=false;
type Clip={file:string;buffer?:AudioBuffer;source?:AudioBufferSourceNode;pending?:boolean;failed?:boolean};
const music:Clip={file:"first-light"},engine:Clip={file:"ignition"};
function ramp(param:AudioParam,value:number,seconds:number){
  if(!ctx)return;
  param.cancelScheduledValues(ctx.currentTime);
  param.setTargetAtTime(value,ctx.currentTime,seconds);
}
function load(clip:Clip){
  const audio=ctx;
  if(!audio||clip.pending||clip.failed||clip.buffer)return;
  clip.pending=true;
  fetch(import.meta.env.BASE_URL+"audio/"+clip.file+".mp3").then(r=>{
    if(!r.ok)throw Error("Missing clip");
    return r.arrayBuffer();
  }).then(b=>audio.decodeAudioData(b)).then(buffer=>{
    clip.buffer=buffer;
    mix();
  }).catch(()=>{clip.failed=true}).finally(()=>{clip.pending=false});
}
function stop(clip:Clip){
  const source=clip.source;
  if(!source)return;
  clip.source=undefined;
  source.stop();
  source.disconnect();
}
function loop(clip:Clip,dest:GainNode,start:number,offset=0){
  if(!ctx||!clip.buffer||clip.source)return;
  const source=ctx.createBufferSource();
  source.buffer=clip.buffer;
  source.loop=true;
  source.loopStart=start;
  source.loopEnd=clip.buffer.duration;
  source.connect(dest);
  source.start(0,offset);
  clip.source=source;
}
let motor:GainNode|undefined,filter:BiquadFilterNode|undefined;
let ignition=false;
function mix(){
  if(!ctx||!fx||!score||!motor||!filter)return;
  const audible=!hidden&&!document.hidden;
  const effects=audible&&prefs.sound&&prefs.effectsLevel>0;
  const playing=audible&&prefs.music&&prefs.musicLevel>0;
  ramp(fx.gain,effects?prefs.effectsLevel/100:0,.012);
  if(playing){
    load(music);
    loop(music,score,0);
  } else stop(music);
  ramp(score.gain,playing?prefs.musicLevel/100*(effects&&thrust>0 ? .55 : 1):0,.32);
  if(effects&&(atPad||thrust>0))load(engine);
  if(effects&&thrust>0){
    // The initial valve snap only plays at liftoff. Restarts use the sustained bed.
    loop(engine,filter,3,ignition?0:3);
    if(engine.source){
      ignition=false;
      ramp(engine.source.playbackRate,.78+thrust*.22,.1);
    }
    ramp(filter.frequency,500+thrust*8500,.05);
    ramp(motor.gain,.08+.65*thrust,.06);
  }else{
    ramp(motor.gain,0,.035);
    const old=engine.source;
    if(old){
      old.stop(ctx.currentTime+.17);
      old.onended=()=>old.disconnect();
      engine.source=undefined;
    }
  }
}
export function unlock(){
  if((!prefs.sound&&!prefs.music)||!window.AudioContext||document.hidden||hidden)return;
  try{
    if(!ctx){
      ctx=new AudioContext({latencyHint:"interactive"});
      fx=ctx.createGain();score=ctx.createGain();motor=ctx.createGain();filter=ctx.createBiquadFilter();
      fx.gain.value=score.gain.value=motor.gain.value=0;
      fx.connect(ctx.destination);score.connect(ctx.destination);filter.connect(motor).connect(fx);
      mix();
    }
    if(ctx.state!=="running")void ctx.resume().catch(()=>{});
  }catch{ /* Sound is optional, including on restricted web views. */ }
}
export function changePreference<K extends keyof Prefs>(key:K,value:Prefs[K]){
  prefs={...prefs,[key]:value};
  try{localStorage.setItem("apogee-ui:"+key,typeof value==="boolean"?value?"1":"0":String(value))}catch{/* tab only */}
  if(key==="calm")applyMotion();
  if(key==="music")music.failed=false;
  if(key==="sound")engine.failed=false;
  unlock();mix();listeners.forEach(fn=>fn());
  if(key==="sound"&&value)cue([440,660]);
}
export function setEngine(amount:number,pad:boolean,launch:boolean){
  thrust=amount;atPad=pad;ignition=launch;mix();
}
export function foreground(visible:boolean){
  hidden=!visible;
  if(!ctx)return;
  if(hidden){void ctx.suspend().catch(()=>{});return}
  unlock();mix();
}
export function cue(notes:number[],duration=.12){
  const audio=ctx;
  if(!prefs.sound||!audio||!fx||hidden||document.hidden||audio.state==="closed")return;
  for(const [i,freq] of notes.entries()){
    const at=audio.currentTime+i*duration*.8;
    const osc=audio.createOscillator(),volume=audio.createGain();
    osc.type="triangle";osc.frequency.value=freq;
    volume.gain.setValueAtTime(0,at);
    volume.gain.linearRampToValueAtTime(.1,at+.007);
    volume.gain.exponentialRampToValueAtTime(.0001,at+duration);
    osc.connect(volume).connect(fx);
    osc.start(at);osc.stop(at+duration+.01);
  }
}
