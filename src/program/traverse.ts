import type {Program} from "./program.ts";
import {lunarCaps} from "./lunar.ts";

export type World="moon"|"mars";
export const zones={
  moon:["Shackleton Rim","Leibnitz Ridge","Haworth Basin"],
  mars:["Utopia Plain","Ismenius Rise","Deuteronilus Hills"]
};
export const kits={
  solar:{label:"Solar mast",cost:10,detail:"Recharge at this tile."},
  rack:{label:"Cargo bay",cost:15,detail:"Carry four samples per trip."},
  lab:{label:"Field lab",cost:20,detail:"Double research on new samples."},
};
export type Kit=keyof typeof kits;
export const width=9, home=40, charge=24;
type Sector={banked:number[];posts:Partial<Record<Kit,number>>};
export interface Traverse {
  seed:number;
  zone:number;
  maps:Sector[];
  pos:number;
  energy:number;
  cargo:number[];
}
export type SurfaceOrder={world:World} & (
  {field:"start";seed?:number} | {field:"sample"|"tow"} | {field:"move"|"zone";to:number} | {field:"install";kit:Kit}
);
export type Deposit="ore"|"ice"|"science";
export interface Tile {id:number;terrain:"dust"|"ridge"|"crater";variant:number;deposit?:Deposit;record?:number}
const notes={
  moon:[
    ["Glass beads","Tiny spheres of impact glass mark a buried ejecta blanket."],
    ["Pale crust","A bright anorthosite fragment lies beneath the darker regolith."],
    ["Basalt vein","The exposed rock contains a narrow band of iron-rich minerals."],
    ["Cold trap","A shaded pocket contains frost just below the surface."],
    ["Melt sheet","Overlapping layers of once-molten rock trace two separate impacts."],
    ["Solar wind","The outer rims of these grains contain implanted hydrogen."]
  ],
  mars:[
    ["Channel bed","Rounded gravel outlines a buried stream channel."],
    ["Salt terrace","Thin salt crusts follow the edges of a former pool."],
    ["Mud cracks","Polygonal cracks cut across layers of fine sediment."],
    ["Buried ice","The radar return changes abruptly under a blanket of scree."],
    ["Clay seam","A seam of hydrated minerals records prolonged contact with water."],
    ["Wind record","Alternating bands of polished stone preserve two wind directions."]
  ]
};
export function description(w:World,t:Tile) {
  if(t.deposit==="science")return notes[w][t.record!];
  if(t.deposit==="ice")return ["Ice lens",w==="moon"?"18 water ice":"18 water"];
  if(t.deposit==="ore")return ["Mineral vein","24 ore"];
  return [t.terrain==="ridge"?"Rocky ridge":"Open ground",""];
}
const integer=(v:number,lo:number,hi:number)=>Number.isSafeInteger(v)&&v>=lo&&v<=hi;
const neighbors=(i:number)=>[i-width,i+width,i%width?i-1:-1,i%width<width-1?i+1:-1].filter(n=>n>=0&&n<81);
const newSector=():Sector=>({banked:[],posts:{}});

export function startTraverse(seed:number):Traverse {
  return {seed,zone:0,maps:[newSector()],pos:home,energy:charge,cargo:[]};
}

// Dijkstra over the four drive directions. The route preview and the actual
// drive use the same edge weights, including the extra cost of crossing scree.
export function routes(tiles:Tile[],from:number){
  const cost=Array<number>(81).fill(Infinity), prev=Array<number>(81).fill(-1);
  const done=new Set<number>();
  cost[from]=0;
  for(let n=0;n<81;n++){
    let i=-1;
    for(let j=0;j<81;j++) if(!done.has(j)&&cost[j]<Infinity&&(i<0||cost[j]<cost[i]))i=j;
    if(i<0) break;
    done.add(i);
    for(const j of neighbors(i)){
      if(tiles[j].terrain==="crater")continue;
      const d=cost[i]+(tiles[j].terrain==="ridge"?2:1);
      if(d<cost[j]){cost[j]=d;prev[j]=i}
    }
  }
  return {cost,prev};
}

export function terrain(seed:number,w:World,zone:number):Tile[]{
  let state=(seed+zone*13007+(w==="mars"?37799:0))>>>0;
  function random(){
    state=(Math.imul(1664525,state)+1013904223)>>>0;
    return state/4294967296;
  }
  const tiles:Tile[]=Array.from({length:81},(_,id)=>{
    const roll=random();
    return {id,terrain:id===home?"dust":roll<.13?"crater":roll<.36?"ridge":"dust",variant:Math.floor(random()*8)};
  });
  // Keep the spokes from the lander open even on heavily cratered seeds.
  for(const t of tiles)if(t.id%9===4||Math.floor(t.id/9)===4)t.terrain="dust";
  const {cost}=routes(tiles,home);
  const pool=tiles.filter(t=>t.id!==home && cost[t.id]<=10 && cost[t.id]>1);
  for(let i=0;i<6;i++){
    const index=Math.floor(random()*pool.length);
    const [t]=pool.splice(index,1);
    t.deposit=(["ore","ice","science"] as const)[i%3];
    if(t.deposit==="science")t.record=zone*2+Math.floor(i/3);
  }
  return tiles;
}

export const hold=(s:Sector)=>s.posts.rack!==undefined?4:2;
export const unlocked=(p:Program,w:World)=>w==="moon"?p.lunar.unlocked:p.frontier?.mars.pathfinder?.stage==="surface";

export function fieldOrder(p:Program,a:SurfaceOrder):string {
  const w=a.world;
  if((w!=="moon"&&w!=="mars")||!unlocked(p,w))return "Land here first.";
  const r=p.traverses?.[w];
  if(a.field==="start"){
    const seed=a.seed??(Date.now()>>>0);
    if(r)return "Rover already deployed.";
    if(!integer(seed,0,4294967295))return "Invalid terrain seed.";
    (p.traverses??={})[w]=startTraverse(seed);
    return "";
  }
  if(!r)return "Deploy the rover first.";
  const s=r.maps[r.zone], tiles=terrain(r.seed,w,r.zone), t=tiles[r.pos];
  const mars=p.frontier?.mars.pathfinder, moon=p.lunar;
  if(a.field==="zone"){
    if(r.pos!==home||!integer(a.to,0,2)||a.to>r.maps.length||
      (a.to===r.maps.length && r.maps[a.to-1].banked.length<3))return "Return to base with three samples to unlock the next sector.";
    if(a.to===r.maps.length)r.maps.push(newSector());
    r.zone=a.to;
  }else if(a.field==="sample"){
    if(!t.deposit||s.banked.includes(r.pos)||r.cargo.includes(r.pos))return "No new sample here.";
    if(r.cargo.length>=hold(s))return "Return to unload first.";
    r.cargo.push(r.pos);
  }else if(a.field==="install"){
    if(!Object.hasOwn(kits,a.kit)||s.posts[a.kit]!==undefined||r.pos===home||t.deposit||
      Object.values(s.posts).includes(r.pos))return "Choose an empty tile away from the lander.";
    const cost=kits[a.kit].cost;
    if((w==="moon"?moon.exoticOre:mars!.ore)<cost)return "Insufficient local ore.";
    if(w==="moon")moon.exoticOre-=cost;else mars!.ore-=cost;
    s.posts[a.kit]=r.pos;
    if(a.kit==="solar")r.energy=charge;
  }else if(a.field==="tow"){
    if(r.pos===home)return "Already at base.";
    r.cargo=[];r.pos=home;r.energy=charge;
  }else if(a.field==="move"){
    if(!integer(a.to,0,80)||a.to===r.pos)return "Choose another destination.";
    const required=routes(tiles,r.pos).cost[a.to];
    if(required>r.energy)return "Route out of range.";
    r.energy-=required;r.pos=a.to;
    if(r.pos===home||s.posts.solar===r.pos)r.energy=charge;
    if(r.pos===home && r.cargo.length){
      const ore=r.cargo.filter(i=>tiles[i].deposit==="ore").length*24;
      const ice=r.cargo.filter(i=>tiles[i].deposit==="ice").length*18;
      const science=r.cargo.filter(i=>tiles[i].deposit==="science").length;
      if(w==="moon"){
        const caps=lunarCaps(moon);
        moon.exoticOre+=Math.min(ore,Math.max(0,caps.ore-moon.exoticOre));
        moon.waterIce+=Math.min(ice,Math.max(0,caps.ice-moon.waterIce));
      }else{
        mars!.ore=Math.min(120,mars!.ore+ore);
        mars!.water=Math.min(120,mars!.water+ice);
      }
      s.banked.push(...r.cargo);r.cargo=[];
      p.research+=(s.posts.lab!==undefined?2:1)*(science*7+ore/24+ice/18)+(s.banked.length===6?10:0);
    }
  }else return "Unknown command.";
  return "";
}

export function validTraverses(p:Program){
  if(p.traverses===undefined)return true;
  if(!p.traverses || typeof p.traverses!=="object" || Array.isArray(p.traverses))return false;
  return Object.entries(p.traverses).every(([w,r])=>{
    if((w!=="moon" && w!=="mars")||!unlocked(p,w)||!r||!integer(r.seed,0,4294967295)||
      !Array.isArray(r.maps)||!integer(r.maps.length,1,3)||!integer(r.zone,0,r.maps.length-1)||
      !integer(r.energy,0,charge)||!integer(r.pos,0,80)||!Array.isArray(r.cargo)||
      (r.pos===home && (r.cargo.length||r.energy!==charge)))return false;
    return r.maps.every((s:Sector,i:number)=>{
      if(!s||!s.posts||typeof s.posts!=="object"||Array.isArray(s.posts)||!Array.isArray(s.banked)||
        (i<r.maps.length-1&&s.banked.length<3)|| (i===r.zone&&r.cargo.length>hold(s)))return false;
      const tiles=terrain(r.seed,w,i),cost=routes(tiles,home).cost;
      const samples=[...s.banked,...(i===r.zone?r.cargo:[])];
      const places=Object.values(s.posts);
      return (i!==r.zone||Number.isFinite(cost[r.pos])) &&
        samples.length<=6 && new Set(samples).size===samples.length &&
        samples.every(id=>integer(id,0,80)&&tiles[id].deposit) &&
        new Set(places).size===places.length &&
        Object.keys(s.posts).every(k=>Object.hasOwn(kits,k)) &&
        places.every(id=>integer(id,0,80)&&id!==home&&!tiles[id].deposit&&Number.isFinite(cost[id]));
    });
  });
}
