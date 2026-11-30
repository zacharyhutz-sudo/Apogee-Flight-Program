import { useState } from "react";
import { Check, ChevronDown, Globe, Moon } from "lucide-react";
import { lunarPowerBalance } from "../program/lunar";
import type { Program } from "../program/program";
import { Dialog } from "./Dialog";

export interface BaseDestination {
  id: string;
  system: string;
  systemId: string;
  name: string;
  view?: "site" | "lunar";
  status?: string;
}

export function ownedBases(program: Program): BaseDestination[] {
  const earth = { id: "sol/earth", system: "Sol", systemId: "sol", name: "Earth", view: "site" } as const;
  if (!program.lunar.unlocked) return [earth];
  return [earth, {
    id: "sol/moon", system: "Sol", systemId: "sol", name: "Moon", view: "lunar",
    status: lunarPowerBalance(program.lunar).net < 0 ? "Power deficit" : undefined,
  }];
}

const recentBaseIds: string[] = [];

export function BaseNavigator({ bases, current, visit }: {
  bases: BaseDestination[];
  current: string;
  visit: (base: BaseDestination) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<string[]>([]);
  const here = bases.find(base => base.id === current);
  if (!here || bases.length < 2) return null;

  const query = search.trim().toLowerCase();
  const matches = bases.filter(base => `${base.system} ${base.name}`.toLowerCase().includes(query));
  const groups = new Map<string, BaseDestination[]>();
  for (const base of matches) {
    const group = groups.get(base.systemId) ?? [];
    groups.set(base.systemId, [...group, base]);
  }
  const rows = [...groups].sort(([a], [b]) => Number(b === here.systemId) - Number(a === here.systemId));
  const recent = recentBaseIds.flatMap(id => bases.find(base => base.id === id) ?? []);
  const close = () => setOpen(false);

  function row(base: BaseDestination, showSystem = false) {
    return <li key={base.id}><button aria-current={base.id === current ? "location" : undefined} onClick={() => {
      const next = [base.id, current, ...recentBaseIds];
      recentBaseIds.splice(0, recentBaseIds.length, ...[...new Set(next)].slice(0, 3));
      close();
      visit(base);
    }}>
      {base.view === "lunar" ? <Moon size={17} /> : <Globe size={17} />}
      <strong>{base.name}{showSystem && <small> · {base.system}</small>}</strong>
      {base.status && <small>{base.status}</small>}
      {base.id === current && <Check size={17} aria-label="Current base" />}
    </button></li>;
  }

  return <>
    <button className="base-chip" aria-haspopup="dialog" aria-label={`Switch base · ${here.name}`}
      onClick={() => { setSearch(""); setExpanded([here.systemId]); setOpen(true); }}>
      {here.view === "lunar" ? <Moon size={16} /> : <Globe size={16} />}
      {here.name}<ChevronDown size={15} />
    </button>
    {open && <Dialog title="Bases" close={close}>
      <div className="base-directory">
        {bases.length >= 6 && <input aria-label="Search bases" placeholder="Search bases or systems"
          value={search} onChange={e => setSearch(e.target.value)} />}
        {!query && groups.size > 1 && recent.length > 0 &&
          <section><h3>Recent</h3><ul>{recent.map(base => row(base, true))}</ul></section>}
        {rows.map(([id, group]) => {
          const show = Boolean(query) || expanded.includes(id);
          return <section key={id}>
            {rows.length === 1 ? <h3>{group[0].system}</h3> :
              <button className="base-system" aria-expanded={show} onClick={() =>
                setExpanded(ids => ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id])}>
                {group[0].system}<ChevronDown size={16} />
              </button>}
            {show && <ul>{group.map(base => row(base))}</ul>}
          </section>;
        })}
        {rows.length === 0 && <p>No bases match your search.</p>}
      </div>
    </Dialog>}
  </>;
}
