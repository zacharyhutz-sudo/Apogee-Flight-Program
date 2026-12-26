import {fresh} from "../../src/persistence/save.ts";
import {payLaunch,prepare,settle} from "../../src/program/program.ts";
import {command} from "../../src/sim/navigation.ts";
import {flyToOrbit} from "./manual-orbit.mjs";

export function rendezvous(data,rescue) {
  const trim=rescue?["up","up","up"]:["down","down"];
  for (const action of [{kind:"meet",laps:6,rescue},...trim,"fast","fast","fast","fast","slow","slow","dock"]) {
    const result=command(data.program,data.flight,action);
    if (result.error) throw Error(result.error);
  }
}

export function docked() {
  const data=fresh(),p=data.program;
  Object.assign(p,{credits:4000,propellant:750,research:25});
  data.flight=prepare(p,"orbit");
  const err=payLaunch(p);
  if (err) throw Error(err);
  flyToOrbit(data.flight,{afterStep:()=>settle(p,data.flight)});
  delete data.flight.completion;
  data.view="map";
  data.tutorial.status="off";
  rendezvous(data);
  return data;
}
