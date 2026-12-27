// Coplanar, circular planetary orbits. Units are AU and 1 / Earth's mean
// motion. A tangential burn sets perihelion at Earth. Solve the outward
// crossing from eccentric anomaly, then compare the two arrival longitudes.
const marsR=1.524, rad=Math.PI/180;
export type WindowPlan={boost:number;lead:number};
export function plot(t:number,{boost,lead}:WindowPlan){
  const v=1+boost/29780;
  const a=1/(2-v*v), e=1-1/a, far=a*(1+e);
  const reaches=far>=marsR;
  const E=reaches?Math.acos((1-marsR/a)/e):Math.PI;
  const elapsed=(E-e*Math.sin(E))*a**1.5;
  const point=(angle:number)=>[a*(Math.cos(angle)-e),a*Math.sqrt(1-e*e)*Math.sin(angle)];
  const [x,y]=point(E);
  const drift=elapsed/marsR**1.5;
  const aim=(Math.atan2(y,x)-drift)/rad;
  const error=lead-aim;
  const miss=Math.hypot(x-marsR*Math.cos(lead*rad+drift),y-marsR*Math.sin(lead*rad+drift));
  const wait=((72-t*3-lead)%360+360)%360/3;
  const duration=Math.round(60*elapsed/(Math.PI*((1+marsR)/2)**1.5));
  const fuel=120+Math.max(0,Math.ceil((boost-3000)/25));
  return {a,e,E,far,point,drift,aim,error,miss,reaches,wait,duration,fuel,fast:boost>=3500,
    safe:reaches&&Math.abs(error)<=1.25};
}
export const validPlan=(q:WindowPlan)=>!!q&&Number.isInteger(q.boost)&&q.boost>=2600&&q.boost<=4000&&
  Number.isInteger(q.lead)&&q.lead>=0&&q.lead<=90&&plot(0,q).safe;

export type Lander={h:number;down:number;x:number;vx:number;fuel:number;elapsed:number};
export type Pulse={seconds:number;power:number;trim:number};
export function release(speed:number):Lander {
  return {h:1000,down:speed,x:-60,vx:3,fuel:260,elapsed:0};
}
export function validLander(l:Lander) {
  return !!l && [l.h,l.down,l.x,l.vx,l.fuel,l.elapsed].every(Number.isFinite) &&
    l.h>=0 && l.h<=12000 && Math.abs(l.x)<=50000 && Math.abs(l.vx)<=270 &&
    Math.abs(l.down)<600 && l.fuel>=0 && l.fuel<=260 && l.elapsed>=0 && l.elapsed<=300;
}
export const validPulse=(u:Pulse)=>[.25,1,3,5].includes(u.seconds) && Number.isInteger(u.power) &&
  u.power>=0 && u.power<=100 && [-2,-1,0,1,2].includes(u.trim);

// Constant-thrust arcs in local coordinates with positive speed downwards.
// Solve for first surface contact within a pulse so a long burn cannot
// jump through the ground and reappear on the way back up.
export function pulse(start:Lander,u:Pulse) {
  const l={...start};
  const trim=Math.sign(u.trim)*Math.min(l.fuel,Math.abs(u.trim));
  l.vx+=trim;
  l.fuel-=Math.abs(trim);
  const thrust=.15*u.power;
  const lit=thrust>0?Math.min(u.seconds,l.fuel/thrust):0;
  function arc(seconds:number,engine:number){
    if(l.h<=0||seconds<=0)return;
    const g=3.71-engine;
    const det=l.down*l.down+2*g*l.h;
    const root=det>=0?l.down+Math.sqrt(det):0;
    const contact=root>0?2*l.h/root:Infinity;
    const dt=Math.min(seconds,contact);
    l.h=contact<=seconds?0:Math.max(0,l.h-l.down*dt-g*dt*dt/2);
    l.down+=g*dt;
    l.x+=l.vx*dt;
    l.fuel=Math.max(0,l.fuel-engine*dt);
    l.elapsed+=dt;
  }
  arc(lit,thrust);
  arc(u.seconds-lit,0);
  return l;
}
export function landingIssue(l:Lander) {
  if(l.h>0)return "Still descending.";
  if(l.down>5)return "Hard impact. Start braking earlier.";
  if(Math.abs(l.vx)>2)return "Excess drift. Trim sideways speed to 2 m/s or less.";
  if(Math.abs(l.x)>20)return "Missed the pad. Aim within 20 m of center.";
  return "";
}
