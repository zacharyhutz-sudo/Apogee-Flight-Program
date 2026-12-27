import {Preferences} from "./Feedback";
import {TraversePanel} from "./Traverse";
import {Truck} from "lucide-react";
import { Campaign } from "./Campaign";
import { Expeditions } from "./Expeditions";
import { Orbit } from "lucide-react";
import { ColonyPanel } from "./ColonyPanel";
import { colonyTier, colonyTiers } from "../program/lunar";
import { LunarProduction } from "./LunarProduction";
import "./outpost.css";
import { useState, useEffect } from "react";
import {
  House, Users, PackageCheck, Building2, Droplets, Flame, FlaskConical, Gem, List, Move, Rocket, Sun, TriangleAlert, X, Zap,
} from "lucide-react";
import {
  roverCache, LUNAR_FACILITIES, LUNAR_KINDS, LUNAR_SIZE, freeLunarPlot, lunarCanStandby, lunarCaps, lunarDraw,
  lunarLaunchIssue, lunarLevel, lunarNeedsSurvey, lunarPlacement, lunarPowerBalance, lunarRecoveryLoad,
  lunarProduction, lunarBenefit, lunarSuggestion, lunarStandbyIssue, lunarUpgradePreview, sameLunarTile,
  type LunarKind, type LunarTile,
} from "../program/lunar";
import { LunarScene } from "../game/scenes/LunarScene";
import { BaseNavigator, type BaseDestination } from "./BaseNavigator";
import { Dialog } from "./Dialog";
import { hasResumableFlight, type useMission } from "./useMission";

const icons = { habitat: House, hub: Building2, solar: Sun, extractor: Gem, isru: Flame, refuel: Rocket, science: FlaskConical };
const signed = (power: number) => power >= 0 ? `+${power}` : String(power);

export function LunarSite({ mission: m, bases, onBase }: {
  mission: ReturnType<typeof useMission>;
  bases: BaseDestination[];
  onBase: (base: BaseDestination) => void;
}) {
  const c = m.mission.program.lunar;
  const power = lunarPowerBalance(c);
  const caps = lunarCaps(c);
  const tier = colonyTier(c);
  const output = lunarProduction(c, m.mission.program.crew);
  const suggestion = lunarSuggestion(c);
  const [receipt, setReceipt] = useState(0);
  useEffect(() => {
    if (!receipt) return;
    const timer = setTimeout(() => setMessage(v=>v.startsWith("+") ? "" : v), 3300);
    return () => clearTimeout(timer);
  }, [receipt]);
  const [grid, setGrid]=useState(false);
  const [modal, setModal] = useState<"facilities" | "inspect" | "power" | "replace" | "production" | "colony" | "program" | "routes" | "rover" | null>(null);
  const [selected, setSelected] = useState<LunarKind>();
  const [placement, setPlacement] = useState<{ kind: LunarKind; tile: LunarTile; from?: LunarTile }>();
  const [message, setMessage] = useState("");
  const recovery = lunarRecoveryLoad(c);
  const survey = lunarNeedsSurvey(c);
  const installed = c.buildings.find(b => b.kind === selected);
  const launchIssue = lunarLaunchIssue(c);
  const resumable = hasResumableFlight(m.mission);
  const oreReady = Math.min(Math.floor(c.hoppers.ore), Math.max(0, Math.floor(caps.ore - c.exoticOre)));
  const iceReady = Math.min(Math.floor(c.hoppers.ice), Math.max(0, Math.floor(caps.ice - c.waterIce)));
  const propReady = Math.min(Math.floor(c.hoppers.propellant), Math.max(0, Math.floor(caps.propellant - c.propellant)));
  const researchReady = Math.floor(c.hoppers.research);
  const oreCollector = survey || !lunarLevel(c, "extractor") ? "hub" : "extractor";
  const collectLabel: Partial<Record<LunarKind, string>> = {
    [oreCollector]: [oreReady ? `${oreReady} Ore` : "", iceReady ? `${iceReady} Ice` : ""].filter(Boolean).join(" + "),
    isru: propReady ? `${propReady} Propellant` : "",
    science: researchReady ? `${researchReady} RD` : "",
  };

  const ready = Boolean(oreReady || iceReady || propReady || researchReady);
  function collect(kind: LunarKind | "all") {
    const text = m.collectLunarFacility(kind === "hub" ? "extractor" : kind);
    if (text) {
      setModal(null);
      setReceipt(n=>n+1);
      setMessage(text);
    }
  }

  const badges: Parameters<typeof LunarScene>[0]["badges"] = {};
  if (collectLabel[oreCollector]) badges[oreCollector] = { label: "◆", color: "#b2b5fa", collect: () => collect(oreCollector) };
  if (propReady) badges.isru = { label: "▲", color: "#7ee8de", collect: () => collect("isru") };
  if (researchReady) badges.science = { label: "R", color: "#f0d6fc", collect: () => collect("science") };

  function inspect(kind?: LunarKind) {
    setSelected(kind);
    setModal(null);
    setMessage("");
  }
  function chooseTile(tile: LunarTile) {
    if (placement) {
      setPlacement({ ...placement, tile });
      setMessage("");
    } else {
      inspect(c.buildings.find(b => sameLunarTile(b.tile, tile))?.kind);
    }
  }
  function beginPlacement(kind: LunarKind, from?: LunarTile) {
    const tile = from ?? freeLunarPlot(c, kind);
    if (!tile) {
      setMessage("No empty lunar plots.");
      return;
    }
    inspect();
    setPlacement({ kind, tile, from });
  }
  function confirmPlacement() {
    if (!placement) return;
    const { kind, tile, from } = placement;
    const issue = from ? m.editLunarFacility({ kind, tile, from }) : m.upgradeLunarFacility(kind, tile, 0);
    if (issue) {
      setMessage(issue);
      return;
    }
    setPlacement(undefined);
    inspect(kind);
    if (colonyTier(c)>tier) setMessage("Reached "+colonyTiers[colonyTier(c)].name+" · "+colonyTiers[colonyTier(c)].reward);
  }
  function toggleStandby(kind: LunarKind, standby: boolean) {
    const issue = m.editLunarFacility({ kind, standby });
    setMessage(issue || `${LUNAR_FACILITIES[kind].shortName} ${standby ? "on standby" : "online"}`);
  }
  function launch() {
    if (resumable) setModal("replace");
    else {
      const issue = m.launchFromMoon();
      if (issue) setMessage(issue);
    }
  }

  const placingCost = placement && !placement.from && lunarUpgradePreview(c,placement.kind).cost;
  const current = selected && LUNAR_FACILITIES[selected];
  const preview = selected ? lunarUpgradePreview(c, selected) : undefined;
  const kit=selected && roverCache(c,selected);
  const recoveryAction = recovery && <button className="secondary" onClick={() => toggleStandby(recovery.kind, true)}>
    Pause {LUNAR_FACILITIES[recovery.kind].shortName === "Moon Pad" ? "pad" : LUNAR_FACILITIES[recovery.kind].shortName}
    {" · "}{signed(-lunarDraw(recovery))} power
  </button>;

  return <main className="game lunar-game" aria-label="Lunar Outpost">
    <LunarScene powered={power.net>=0} grid={grid && !placement} colony={c} selected={placement?.tile ?? installed?.tile} placing={placement?.kind}
      badges={badges} onTile={chooseTile} />
    <div className="site-vignette" />
    <div className="site-hud lunar-hud">
      <header className="lunar-res-bar" aria-label="Lunar colony resources">
        {[
          { label: "Ore", title: "Exotic Ore", Icon: Gem, value: c.exoticOre, cap: caps.ore, rate: output.ore.hourly, color: "#b2b5fa" },
          { label: "Ice", title: "Water Ice", Icon: Droplets, value: c.waterIce, cap: caps.ice, rate: output.ice.hourly, color: "#a1ddeb" },
          { label: "Propellant", title: "Lunar Propellant", Icon: Flame, value: c.propellant, cap: caps.propellant, rate: output.propellant.hourly, color: "#7ee8de" },
        ].map(({ label, title, Icon, value, cap, color, rate }) => <button onClick={()=>setModal("production")} aria-label={title+" production"} className="res-pill lunar-resource" key={label} title={title}>
          <span><Icon size={14} style={{ color }} /><small>{label}</small></span>
          <strong key={receipt} className={message.includes(" "+(label==="Propellant"?"Lunar Prop":label)) && message.startsWith("+") ? "collected" : ""}>{Math.floor(value)}<small>/{cap}</small></strong>
          <small className="moon-rate" style={{color}}>{value >= cap ? "Full" : "+"+rate+"/h"}</small>
          <i style={{width:Math.min(100,value/cap*100)+"%", background:color}}/>
        </button>)}
        <button className={`res-pill lunar-resource lunar-power${power.net < 0 ? " deficit" : ""}`}
          onClick={() => setModal("power")} aria-label={`Power balance ${signed(power.net)}`} title="Power details">
          <span><Zap size={14} /><small>Power</small></span><strong>{signed(power.net)}</strong><small>{power.consumed}/{power.produced}</small>
        </button>
      </header>

      <div className="lunar-tools">
        <BaseNavigator bases={bases} current="sol/moon" visit={onBase} />
        {!placement && <button className="colony-open" title="Colony progress and crew" aria-label="Colony progress and crew" onClick={()=>setModal("colony")}><Users size={16}/>{colonyTiers[tier].name}</button>}
        <button className="lunar-facilities-btn" aria-label="Inspect Moon facilities" onClick={() => setModal("inspect")}><List /></button>
      </div>

      {(power.net < 0 || survey) && !placement && <section className="lunar-warning" aria-label="Lunar recovery">
        <div><TriangleAlert size={17} />
          <span>{power.net < 0 ? `Power short by ${-power.net}.` : "Extractor supplies needed."}
            {survey ? " Survey the surface from the Hub." : recovery ? " Pause the highlighted load to free up power." : ""}</span>
        </div>
        {recoveryAction}
        {survey && !recovery && <button onClick={() => inspect("hub")}>Surface survey</button>}
        {!survey && !recovery && <button onClick={() => inspect("extractor")}>Inspect extractor</button>}
      </section>}

      {placement && <section className="moon-inspector" aria-label="Choose lunar tile" tabIndex={0}
        onKeyDown={event => {
          const offset = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
          if (!offset || event.target !== event.currentTarget) return;
          event.preventDefault();
          chooseTile({
            x: Math.min(LUNAR_SIZE - 1, Math.max(0, placement.tile.x + offset[0])),
            y: Math.min(LUNAR_SIZE - 1, Math.max(0, placement.tile.y + offset[1])),
          });
        }}>
        {placingCost && <p className="moon-cost">{placingCost.ore} Ore · {placingCost.ice} Ice</p>}
        <h2>{placement.from ? "Move" : "Place"} {LUNAR_FACILITIES[placement.kind].shortName}</h2>
        <p>{lunarPlacement(c, placement.kind, placement.tile) || `Tile ${placement.tile.x + 1}, ${placement.tile.y + 1} · Tap a tile or use arrow keys`}</p>
        <div className="moon-actions">
          <button onClick={() => { setPlacement(undefined); inspect(placement.from ? placement.kind : undefined); }}>Cancel</button>
          <button className="primary" disabled={Boolean(lunarPlacement(c, placement.kind, placement.tile))}
            onClick={confirmPlacement}>Confirm placement</button>
        </div>
      </section>}

      {selected && preview && current && !placement && <section className="moon-inspector" aria-label="Lunar facility inspector">
        <header>
          <div><h2>{current.name}</h2><p>{installed ? `Lv ${installed.level}/4 · ${installed.standby ? "Standby" : `${signed(lunarDraw(installed))} power`}` : "Unbuilt"}</p></div>
          <button aria-label="Close lunar facility" onClick={() => inspect()}><X size={16} /></button>
        </header>
        <p>{current.role}</p>
        {preview.cost && <div className="moon-benefit">
          <strong>Level {preview.level+1}</strong> · {lunarBenefit(selected,preview.level+1)}
        </div>}
        {selected === "hub" && survey && <p>Surface survey · 15 Ore/h · 20 Ice/h<br />
          {c.hoppers.ore.toFixed(1)} Ore · {c.hoppers.ice.toFixed(1)} Ice readying
          {!oreReady && !iceReady && c.exoticOre < caps.ore && c.waterIce < caps.ice &&
            ` · Next unit in ${Math.ceil(Math.min((1 - c.hoppers.ore % 1) * 240, (1 - c.hoppers.ice % 1) * 180))}s`}
        </p>}
        {preview.cost && <p>{preview.cost.ore} Ore + {preview.cost.ice} Ice · Grid {signed(preview.grid)} → {signed(preview.projected)}
          {preview.standby && " · Builds on standby"}</p>}
        {preview.issues.length > 0 && <p className="moon-blocker">{preview.issues.join(" · ")}</p>}
        {selected && kit && preview.cost && <div className="rover-cache">
          <strong>{kit.name} · {kit.ore} ore + {kit.ice} ice</strong>
          {!c.rover ? <>
            <p>Free rover trip. Applies only to this build. You pay {preview.cost.ore-kit.ore} ore + {preview.cost.ice-kit.ice} ice on return.</p>
            <button onClick={()=>setMessage(m.sendRover(selected))}>Send rover · {kit.minutes} min</button>
          </> : c.rover.kind!==selected ? <p>Rover assigned to {LUNAR_FACILITIES[c.rover.kind].shortName}.</p> :
            c.rover.left>0 ? <>
              <progress aria-label="Rover trip" value={kit.minutes*60-c.rover.left} max={kit.minutes*60}/>
              <p>Returns in {Math.floor(c.rover.left/60)}m {Math.ceil(c.rover.left%60)}s · Building now skips delivery.</p>
            </> : <p>Cargo applied to price above. Collect mined supplies if needed.</p>}
          {(oreReady>0 || iceReady>0)&&<button onClick={()=>collect("all")}>Collect mined supplies</button>}
        </div>}
        {installed?.standby && <p>Power on · Grid {signed(power.net)} → {signed(power.net + lunarDraw(installed))}</p>}
        <div className="moon-actions">
          {collectLabel[selected] && <button className="secondary" onClick={() => collect(selected)}>Collect {collectLabel[selected]}</button>}
          {installed?.tile && <button aria-label="Move facility" onClick={() => beginPlacement(selected, installed.tile)}><Move size={16} />Move</button>}
          {installed && lunarCanStandby(selected) && <button
            disabled={Boolean(lunarStandbyIssue(c, selected, !installed.standby))}
            onClick={() => toggleStandby(selected, !installed.standby)}>
            {installed.standby ? "Power on" : "Standby"}
          </button>}
          {preview.cost && <button className="primary" disabled={preview.issues.length > 0} onClick={() => {
            if (installed) {
              const issue = m.upgradeLunarFacility(selected, undefined, installed.level);
              setMessage(issue || (colonyTier(c)>tier ? "Reached "+colonyTiers[colonyTier(c)].name : `${current.shortName} upgraded`));
            } else beginPlacement(selected);
          }}>{installed ? "Upgrade" : "Place facility"}</button>}
          {selected === "refuel" && !launchIssue && <button onClick={launch}><Rocket size={16} />Launch</button>}
        </div>
      </section>}

      {!message && !selected && !placement && !grid && !survey && power.net >= 0 && suggestion &&
        <button className="lunar-tip" aria-label="View recommended facility" onClick={()=>inspect(suggestion[0])}>
          <span>Next · {LUNAR_FACILITIES[suggestion[0]].shortName}</span>
          <small>{!c.rover&&roverCache(c,suggestion[0])?"Send a rover for construction supplies":suggestion[1]}</small>
        </button>}
      {message && <div key={receipt} className="moon-feedback" role="status">{message}
        <button aria-label="Dismiss message" onClick={() => setMessage("")}><X size={14}/></button>
      </div>}
      {grid && !placement && !selected && <button className="grid-close" onClick={()=>setGrid(false)}><Zap/> Power grid <X/></button>}
      <footer className="site-dock lunar-dock">
        <button className="secondary" onClick={() => setModal("facilities")}><Building2 />Build</button>
        <button aria-label="Expeditions" onClick={()=>setModal("routes")}><Orbit/>Routes</button>
        <button aria-label="Drive lunar rover" onClick={()=>setModal("rover")}><Truck/>Rover</button>
        <button className="moon-collect" disabled={!ready} onClick={()=>collect("all")}><PackageCheck/>Collect all</button>
        <button className="primary" onClick={() => launchIssue ? inspect("refuel") : launch()}
          title={launchIssue || "Launch from Moon"}><Rocket />{launchIssue ? "Moon Pad" : "Launch"}</button>
        {resumable && <button onClick={m.resumeMoonFlight} aria-label="Resume flight"><Rocket />Resume</button>}
      </footer>
    </div>

    {modal === "program" && <Dialog title="Space Program" close={()=>setModal(null)}>
      <Campaign m={m} go={plan=>setModal(plan.action==="routes"?"routes":"facilities")}/>
    </Dialog>}
    {modal==="rover" && <Dialog title="Lunar traverse" close={()=>setModal(null)}><TraversePanel w="moon" m={m}/></Dialog>}
    {modal === "routes" && <Dialog title="Expeditions" close={()=>setModal(null)}><Expeditions m={m}/></Dialog>}
    {modal === "colony" && <Dialog title="Lunar colony" close={()=>setModal(null)}>
      <button onClick={()=>setModal("program")}>Space Program</button>
      <ColonyPanel m={m} inspect={inspect}/>
      <Preferences/>
    </Dialog>}
    {modal === "production" && <Dialog title="Lunar production" close={()=>setModal(null)}>
      <LunarProduction output={output} colony={c} ready={ready} collect={()=>collect("all")}/>
    </Dialog>}
    {(modal === "facilities" || modal === "inspect") && <Dialog
      title={modal === "inspect" ? "Installed facilities" : "Lunar facilities"} close={() => setModal(null)}>
      {modal==="facilities" && suggestion && <button className="moon-next" aria-label="Inspect suggested facility" onClick={()=>{setPlacement(undefined);inspect(suggestion[0])}}>
        <strong>Next · {LUNAR_FACILITIES[suggestion[0]].shortName}</strong>
        <span>{!c.rover&&roverCache(c,suggestion[0])?"Send a rover for construction supplies":suggestion[1]}</span>
      </button>}
      <ul className="moon-facility-list">{LUNAR_KINDS.filter(kind => modal === "facilities" || lunarLevel(c, kind)).map(kind => {
        const def = LUNAR_FACILITIES[kind], Icon = icons[kind];
        const level = lunarLevel(c, kind);
        return <li key={kind}><button onClick={() => { setPlacement(undefined); inspect(kind); }}>
          <Icon size={18}/><span><strong>{def.name}</strong><small>{def.role}</small></span>
          <small>{level ? `Lv ${level}` : "Unbuilt"}</small>
        </button></li>;
      })}</ul>
    </Dialog>}
    {modal === "power" && <Dialog title="Lunar power" close={() => setModal(null)}>
      <div className="moon-power-sheet">
        <button aria-pressed={grid} onClick={()=>{setGrid(!grid);setModal(null)}}><Zap/>{grid?"Hide":"Show"} power overlay</button>
        <p>{power.produced} generated · {power.consumed} used · {signed(power.net)} net</p>
        <ul>{c.buildings.map(b => <li key={b.kind}>
          <button onClick={() => { setPlacement(undefined); inspect(b.kind); }}>
            {LUNAR_FACILITIES[b.kind].name}<strong>{b.standby ? "Standby" : signed(lunarDraw(b))}</strong>
          </button>
          {lunarCanStandby(b.kind) && <button className="grid-toggle"
            aria-label={(b.standby?"Enable ":"Pause ")+LUNAR_FACILITIES[b.kind].name}
            disabled={Boolean(lunarStandbyIssue(c,b.kind,!b.standby))}
            onClick={()=>toggleStandby(b.kind,!b.standby)}>{b.standby?"Power on":"Pause"}</button>}
        </li>)}</ul>
        {recoveryAction}
        {survey && <button onClick={() => { setPlacement(undefined); inspect("hub"); }}>Open Surface survey</button>}
      </div>
    </Dialog>}
    {modal === "replace" && <Dialog title="Replace flight?" tone="warning" close={() => setModal(null)}>
      <p className="moon-replace-copy">Launching a new flight from the Moon replaces your current flight.</p>
      <div className="moon-actions moon-replace-copy">
        <button onClick={() => setModal(null)}>Cancel</button>
        <button className="primary" onClick={() => { const issue = m.launchFromMoon(true); if (issue) { setMessage(issue); setModal(null); } }}>
          Launch from Moon
        </button>
      </div>
    </Dialog>}
  </main>;
}
