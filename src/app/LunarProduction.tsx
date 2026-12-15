import { ICE_PER_PROP, lunarProduction, type LunarColony } from "../program/lunar";

function duration(hours: number) {
  const minutes = Math.ceil(hours * 60);
  return minutes < 60 ? minutes + "m" : Math.floor(minutes / 60) + "h " + minutes % 60 + "m";
}

export function LunarProduction({ output, colony, collect, ready }: {
  output: ReturnType<typeof lunarProduction>; colony: LunarColony; collect: () => void; ready: boolean;
}) {

  const names = { ore: "Exotic ore", ice: "Water ice", propellant: "Propellant", research: "Research data" };
  return <section className="lunar-output">
    <p>Collect from each facility into storage. Research goes straight to your program.</p>
    {(Object.keys(output) as Array<keyof typeof output>).map(key => {
      const { amount, capacity, hourly } = output[key];
      const left = capacity - amount;
      const supply = colony.waterIce / ICE_PER_PROP;
      const facility = colony.buildings.find(b=>b.kind === (key === "research" ? "science" : "isru"));
      const state = left <= 0 ? "Full" : hourly
        ? key === "propellant" && supply < left ? "Ice runs out in " + duration(supply / hourly)
          : "Full in " + duration(left / hourly)
        : key === "ore" || key === "ice" ? "Idle"
        : !facility ? "Unbuilt" : facility.standby ? "Standby"
        : key === "propellant" && !colony.waterIce ? "Needs ice" : "Idle";
      return <article key={key}>
        <div><strong>{names[key]}</strong><b>+{hourly}/h</b></div>
        <progress aria-label={names[key]} value={amount} max={capacity}/>
        <div><span>{Math.floor(amount)} / {capacity}</span><span>{state}</span></div>
      </article>;
    })}
    <button className="primary" disabled={!ready} onClick={collect}>Collect all</button>
    <small>Estimates use current rates. Excess stays at the facility when storage fills.</small>
  </section>;
}
