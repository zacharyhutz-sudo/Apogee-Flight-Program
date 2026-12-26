import type { Snapshot } from "../persistence/save.ts";
import { SOUNDING_TARGET } from "../program/program.ts";
import { bodyParams, hasUpperStage, radius, thrustToWeight, orbit, speed, surfaceVelocity } from "../sim/flight.ts";

export interface FlightGuidePrompt {
  target: "base" | "throttle" | "command" | "resume" | "fuel" | "altitude" | "appe";
  text: string;
  title?: string;
  ack?: "apPeSeen";
}

export function flightPrompt(save: Snapshot, paused: boolean): FlightGuidePrompt | null {
  const { tutorial, program: p, flight: f } = save;
  if (p.campaign?.quiet && (tutorial.status!=="active" || p.sortie!=="sounding")) return null;
  if (!p.rewarded && (tutorial.status==="complete" || tutorial.status==="active" || p.campaign?.quiet===false) &&
      ["recovery","orbit","lunar_flyby","lunar_colony"].includes(p.sortie)) {
    const cue=(text:string,target:FlightGuidePrompt["target"]="altitude"):FlightGuidePrompt =>
      ({title:"Milo · Flight director",target,text});
    if (f.status==="lost" || f.status==="landed") return cue(p.retryPaid?
      "Your first attempt is covered. Return to base and open Program to try again.":"Check your flight recorder at the base before trying again.","base");
    if (paused) return cue("Flight paused. Resume when ready.","resume");
    if (f.stage===0 && hasUpperStage(f) && f.fuel[0]<=0) return cue("Booster empty. Tap Stage now.","command");
    const alt=radius(f)-bodyParams(f.body).R;
    const {vr,vt}=surfaceVelocity(f);
    const stock = !p.activePilotId && p.blueprints.some(b=>b.id===p.activeBlueprintId && b.version===1 && b.name===f.vehicleName);
    if (p.sortie==="recovery") {
      if (!f.hasChute || !f.hasLegs) return cue("For an easier landing, fit a chute and legs or choose Sparrow Rescue.","base");
      if (f.chuteRipped) return cue("The chute tore. Brake with engine thrust and deploy legs.","throttle");
      if (f.chuteDeployed) return cue(f.legsDeployed?"Canopy open. Keep the legs down through touchdown.":"Deploy landing legs before touchdown.","command");
      if (vr>=0) return f.throttle>0
        ? cue(orbit(f).ap>=21000 ? "Cut thrust now. Coast to the top of your arc." : "Climb vertically. Cut thrust at a predicted Ap of 22 km."+(stock&&f.vehicleName==="Sparrow Rescue"?" About 15 seconds at full power.":""),"throttle")
        : cue("Coast. On the way down, start braking at 10 km and keep the nose upright.");
      if (alt>10000) return cue("Point straight up. Start your braking burn as you descend through 10 km.");
      return speed(f)>=200 ? cue("Brake upright with thrust. Get below 200 m/s before opening the chute.","throttle")
        : cue("Below 200 m/s. Open the chute now and deploy the legs.","command");
    }
    if (p.sortie==="orbit") {
      const o=orbit(f);
      if (o.pe>=30000 && o.ap>600000) return cue("Your orbit is too high. Brake near Pe to lower Ap below 600 km.");
      if (stock && f.vehicleName==="Pioneer Orbital" && f.t<55) return cue("Keep full thrust upright until T+55 s. Then turn right to 95°.");
      return cue("Build horizontal speed. Aim just past level while climbing. Keep Ap above 38 km and raise Pe to 30 km.");
    }
    if (f.body==="moon") {
      if (!f.legsDeployed && f.hasLegs) return cue("Lunar approach. Extend landing legs. Cancel sideways drift with opposing thrust.","command");
      const target=Math.round(Math.max(6,Math.sqrt(7*Math.max(0,alt))));
      if (alt<100) return cue("Upright now. Keep lateral speed below "+(f.legsDeployed?10:5)+" m/s and ease down at "+(f.legsDeployed?6:3)+" m/s.");
      if (Math.abs(vt)>6) return cue("Tilt "+(vt>0?"left":"right")+" to cancel drift. Return upright near zero sideways speed.");
      return cue(vr>0?"Moving away from the Moon. Brake against your velocity.":
        (-vr>target?"Brake now. ":"Coast. ")+"Aim below "+target+" m/s down at this altitude.","throttle");
    }
    if(stock && f.vehicleName==="Luna Scout"){
      const [turn,angle,cut]=p.sortie==="lunar_flyby"?[22,50,127]:[30,48,177];
      if(f.t<turn) return cue("Launch upright at full power. At T+"+turn+" s turn right to "+angle+"°.");
      if(f.t<cut) return cue("Hold "+angle+"° at full thrust. Stage at burnout. Cut thrust near T+"+cut+" s.");
      if(f.throttle>0) return cue("Cut thrust now. Check your path on the orbital map.","throttle");
    }
    return cue("Track the Moon on the map. Coast toward its path and slow time before the encounter.");
  }
  const activeOrDone = tutorial.status === "active" || tutorial.status === "complete" || p.campaign?.quiet===false;
  const sounding = tutorial.status === "active" && p.sortie === "sounding";
  const hop =
    activeOrDone &&
    !tutorial.stagingSeen &&
    p.sortie === "hop" &&
    f.stage === 0 &&
    hasUpperStage(f);
  const needsApPe = activeOrDone && !tutorial.apPeSeen && f.status === "flying";

  if (!sounding && !hop && !needsApPe) return null;

  if (sounding && p.rewarded) {
    const report = p.soundingReport;
    const payout = report
      ? `+${report.creditsAwarded} credits and +${report.researchAwarded} RD.`
      : "Payout received.";
    return {
      target: "base",
      text: `Good reading! ${payout} Watch AP and PE in telemetry as you coast, or tap Base to plan your next build.`,
    };
  }

  if (f.status === "lost" || f.status === "landed") {
    return sounding
      ? {
          target: "base",
          text: `Peak altitude was ${(f.maxAlt / 1000).toFixed(1)} km. Return to Base and fly Sounding again at full throttle, straight up.`,
        }
      : null;
  }

  if (f.status === "pad") {
    if (!sounding && !hop) return null;
    if (thrustToWeight(f) <= 1) {
      return {
        target: "throttle",
        text: "We need more lift (TWR > 1.00). Raise the throttle until Launch lights up.",
      };
    }
    if (sounding && f.throttle < 1) {
      return {
        target: "throttle",
        text: "For this climb, slide the throttle to 100% (or tap ON/OFF to toggle saved thrust), then tap Launch.",
      };
    }
    return {
      target: "command",
      text: sounding
        ? "Throttle’s set. Keep her upright and tap Launch — or use Simulate free to practice with zero cost."
        : "Launch upright and hold full thrust. Separate the booster when Stage 1 runs dry.",
    };
  }

  if (paused) {
    return {
      target: "resume",
      text: "Flight paused. Tap Resume when you’re ready to continue.",
    };
  }

  // Urgent staging prompt always takes priority on a dry booster
  if (hop && f.fuel[0] <= 0) {
    return {
      target: "command",
      text: "Booster’s dry. Tap Stage to shed it and fly the upper stage.",
    };
  }

  // Explain AP (Apoapsis) and PE (Periapsis) right in the launch view once airborne
  const alt = Math.max(0, radius(f) - bodyParams(f.body).R);
  const apPeAlt = sounding ? 1500 : 1000;
  if (needsApPe && alt >= apPeAlt) {
    return {
      target: "appe",
      title: "Milo Voss · Orbit Telemetry",
      ack: "apPeSeen",
      text: "AP (Apoapsis) is your highest point. PE (Periapsis) is your lowest. For a stable orbit, raise PE above 30 km.",
    };
  }

  if (hop) {
    return {
      target: "fuel",
      text: "Watch S1 fuel. When it reaches zero, tap Stage to separate the booster.",
    };
  }

  if (sounding) {
    return {
      target: "altitude",
      text: `Watch ALT. Stay upright until you reach ${SOUNDING_TARGET / 1000} km. Hold the screen edges to steer.`,
    };
  }

  return null;
}
