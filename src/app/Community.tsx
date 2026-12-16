import {living} from "../program/ecology";
import { useState } from "react";
import { ArrowLeft, Sprout, Users, ArrowRightLeft } from "lucide-react";
import {
  colony,
  label,
  landscape,
  science,
  type Network,
} from "../program/stars";
import {
  community,
  outlook,
  farmCost,
  focuses,
  safe,
  cycleSeconds,
  shipment,
  reserve,
  civicIssue,
  cargos,
  type Cargo,
  type CivicAction,
  type Focus,
} from "../program/society";
import type { useMission } from "./useMission";
import "./community.css";

function View({ n, id }: { n: Network; id: number }) {
  const b = colony(n, id)!,
    s = community(b);
  const c = landscape(n.seed, id, b.level);
  const green = c.kind !== "Basalt" && s.stability >= 40 && (!b.ecosystem || b.ecosystem.life>=40);
  const ground = green ? (b.level === 2 ? "#365e50" : "#455a54") : "#424356";
  return (
    <svg
      viewBox="0 0 320 112"
      className="solar-chart"
      role="img"
      aria-label={label(id,n.seed) + " habitat with " + s.farms + " greenhouses"}
    >
      <defs>
        <linearGradient id="local-sky" x2="0" y2="1">
          <stop stopColor="#101833" />
          <stop offset="1" stopColor={s.stability < 40 ? "#db7453" : c.color} />
        </linearGradient>
      </defs>
      <rect width="320" height="112" fill="url(#local-sky)" />
      {Array.from({ length: 54 }, (_, i) => (
        <circle
          key={i}
          cx={(i * 147 + n.seed) % 320}
          cy={(i * i) % 59}
          r={i % 5 ? 0.5 : 1}
          fill="#e6effb"
        />
      ))}
      <circle cx="257" cy="29" r="17" fill={c.color} />
      <path
        d="M248 15Q275 24 248 44A17 17 0 0 0 248 15"
        fill="#1b243f"
        opacity=".6"
      />
      <path
        fill="#32395b"
        d="M0 59 37 39 60 52 83 34 107 44 153 28 197 63 235 46 272 52 310 30 320 34V99H0Z"
      />
      <path fill={ground} d="M0 69 80 63 176 76 320 55V112H0Z" />
      <path
        d="M0 91 110 84 173 89 320 78M134 86 172 112"
        stroke="#a2bdb8"
        strokeWidth="5"
        fill="none"
      />
      {Array.from({ length: s.people / 4 }, (_, i) => {
        const x = 16 + (i % 8) * 22,
          y = i < 8 ? 74 : 87,
          h = 17 + ((i * 13) % 24);
        return (
          <g key={i} transform={"translate(" + x + " " + y + ")"}>
            <rect
              x="0"
              y={-h}
              width="17"
              height={h}
              fill="#b3c4d1"
              stroke="#192b42"
              strokeWidth="2"
            />
            <rect x="11" y={-h} width="5" height={h} fill="#61748f" />
            <path
              d={"M5 " + (4 - h) + "V-3"}
              stroke={s.shortage ? "#b35932" : "#20536b"}
              strokeWidth="7"
              strokeDasharray="4 3"
            />
            <rect x="4" y={-h - 4} width="7" height="3" fill="#ffd275" />
          </g>
        );
      })}
      {Array.from({ length: s.farms }, (_, i) => (
        <g key={i} transform={"translate(" + (191 + i * 60) + " 82)"}>
          <path
            d="M0 0A28 24 0 0 1 56 0Z"
            fill="#83d9c5"
            stroke="#1d2e44"
            strokeWidth="2"
          />
          <path d="M3 -8H53M28 -24V0" stroke="#3b7388" strokeWidth="2" />
          <path
            d="M7 -3H49"
            stroke="#226e4e"
            strokeWidth="6"
            strokeDasharray="6 2"
          />
        </g>
      ))}
      <path
        d="M0 100 22 92 87 102 110 112H0ZM199 112 267 93 320 88V112Z"
        fill="#1f3440"
      />
      {green &&
        Array.from({ length: Math.floor(s.stability / 8) }, (_, i) => (
          <path
            key={i}
            transform={"translate(" + (214 + i * 9) + " " + (106 - i) + ")"}
            fill="#72b289"
            d="M0 0 4 -12 9 0Z"
          />
        ))}
    </svg>
  );
}

export function Community({
  m,
  id,
  back,
}: {
  m: ReturnType<typeof useMission>;
  id: number;
  back: () => void;
}) {
  const n = m.mission.program.frontier!.stars!;
  const b = colony(n, id)!,
    s = community(b),
    c = landscape(n.seed, id, b.level);
  const others = n.sites.flatMap((site, i) =>
    i !== id && site && "base" in site ? [i] : [],
  );
  const [tab, setTab] = useState("Food");
  const [dest, setDest] = useState(others[0] ?? -1);
  const [cargo, setCargo] = useState<Cargo>("food");
  const [note, say] = useState("");
  const { harvest, demand, capacity, net } = outlook(b, c.kind);
  const cost = farmCost(s.farms);
  const route = s.route;
  const inbound = others.filter((i) => colony(n, i)?.society?.route?.to === id);
  const warning = s.shortage
    ? "Food shortage"
    : s.stability < 40
      ? "Ecology stressed"
      : net < 0
        ? "Using reserves"
        : "Stable";
  const farm: CivicAction = { star: "civic", id, action: "farm" };
  const reason = civicIssue(n, farm);
  function act(a: CivicAction, msg: string) {
    say(m.runExpedition(a) || msg);
  }
  const target = others.includes(dest) ? dest : others[0];
  const receiver = colony(n, route?.to ?? target);
  const selected = route?.cargo ?? cargo;
  const destination = receiver ? (
    <small>
      Destination ·{" "}
      {selected === "food"
        ? community(receiver).food
        : Math.floor(receiver[selected])}
      /{selected === "food" ? 100 : 180} {selected} ·{" "}
      {community(receiver).people} people
    </small>
  ) : null;
  const change = (key: string) => {
    say("");
    setTab(key);
  };
  return (
    <section className="expeditions stellar citizens">
      <div className="exp-nav">
        <button onClick={back}>
          <ArrowLeft size={16} /> Back to {label(id,n.seed)}
        </button>
        <View n={n} id={id} />
        <div className="exp-summary">
          <span>
            <Users size={15} />
            {s.people}/{capacity} residents
          </span>
          <span>{Math.ceil(cycleSeconds - (n.elapsed ?? 0))}s to harvest</span>
        </div>
        <div className="civic-meters">
          <div>
            Food <strong>{s.food}/100</strong>
            <progress value={s.food} max={100} aria-label="Stored food" />
          </div>
          <div>
            Stability <strong>{s.stability}%</strong>
            <progress
              value={s.stability}
              max={100}
              aria-label="Ecological stability"
            />
          </div>
        </div>
      </div>
      <div className="exp-body" key={tab}>
        <div className="exp-tabs">
          {["Food", "Focus", "Trade"].map((t) => (
            <button key={t} aria-pressed={t === tab} onClick={() => change(t)}>
              {t}
            </button>
          ))}
        </div>
        {note && <p role="status">{note}</p>}
        {tab === "Food" && (
          <>
            <article>
              <header>
                <Sprout size={18} />
                {warning}
                <b>
                  {net > 0 ? "+" : ""}
                  {net} / season
                </b>
              </header>
              <p>
                Harvest {harvest} · Consumption {demand} · Before trade{living(b)?" · Includes 4 food from the biosphere":""}
              </p>
              <small>
                {s.stability < 40
                  ? "Harvests are halved. Choose Restoration under Focus to recover."
                  : s.shortage || net < 0
                    ? "Switch to Farming, build a greenhouse or import food."
                    : s.paused
                      ? "Growth paused. Food and research production continue."
                      : s.people === capacity
                        ? "Housing full. Greenhouses and planetary projects add room."
                        : s.food < 20
                          ? "Store 20 food to restart growth."
                          : "Four more residents after " +
                            (2 - s.growth) +
                            " healthy season" +
                            (s.growth ? "" : "s") +
                            "."}
              </small>
              <small>
                Each season lasts two minutes. Growth requires 20 food after
                meals and at least 40% stability.
              </small>
              <button
                onClick={() => act({ star: "civic", id, action: "growth" }, "")}
              >
                {s.paused ? "Resume growth" : "Pause growth"}
              </button>
            </article>
            <article>
              <header>
                Greenhouses<b>{s.farms}/2</b>
              </header>
              <p>Each adds 4 food per season and 8 homes.</p>
              {s.farms < 2 && (
                <>
                  <small>
                    {Math.floor(b.metal)} metal · {Math.floor(b.ice)} ice
                    available
                  </small>
                  <button
                    className="primary"
                    disabled={!!reason}
                    onClick={() => act(farm, "Greenhouse online.")}
                  >
                    Build · {cost.metal} metal + {cost.ice} ice
                  </button>
                  {reason && <small>{reason}</small>}
                </>
              )}
            </article>
          </>
        )}
        {tab === "Focus" && (
          <>
            <article>
              <header>
                {focuses[s.focus].name}
                <b>+{science(b, id, n.seed)} RD/h</b>
              </header>
              <p>{focuses[s.focus].detail}</p>
              {b.ecosystem&&<small>Restoration improves soil and speeds recovery. Industry lowers fertility and caps biodiversity at 48.{living(b)?" Living world adds 10 RD/h.":""}</small>}
              <small>
                {safe(b)
                  ? "Each four residents above 12 add 1 RD/h."
                  : "Industry and research bonuses paused. Feed everyone and restore stability to 40%."}{" "}
                Below 40% stability, harvests halve.
              </small>
            </article>
            {(Object.keys(focuses) as Focus[]).map((k) => (
              <button
                className="focus-choice"
                key={k}
                aria-pressed={k === s.focus}
                onClick={() =>
                  act({ star: "civic", id, action: "focus", focus: k }, "")
                }
              >
                <strong>{focuses[k].name}</strong>
                <span>{focuses[k].detail}</span>
              </button>
            ))}
          </>
        )}
        {tab === "Trade" && (
          <>
            <article>
              <header>
                <ArrowRightLeft size={16} />
                Outgoing route
              </header>
              {route ? (
                <>
                  <p>
                    {label(id,n.seed)} → {label(route.to,n.seed)} · {route.cargo}
                  </p>
                  {destination}
                  <p>
                    Last shipment {route.last} · Total sent {route.total}
                  </p>
                  <small>
                    Up to {shipment(route.cargo)} each harvest. Shipments wait
                    for surplus and room at the destination.
                  </small>
                  <button
                    onClick={() =>
                      act(
                        { star: "civic", id, action: "stop" },
                        "Route stopped.",
                      )
                    }
                  >
                    Stop route
                  </button>
                </>
              ) : others.length ? (
                <>
                  <label>
                    Destination
                    <select
                      value={target}
                      onChange={(e) => setDest(+e.target.value)}
                    >
                      {others.map((i) => (
                        <option value={i} key={i}>
                          {label(i,n.seed)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="exp-tabs">
                    {cargos.map((k) => (
                      <button
                        key={k}
                        aria-pressed={k === cargo}
                        onClick={() => setCargo(k)}
                      >
                        {k[0].toUpperCase() + k.slice(1)}
                      </button>
                    ))}
                  </div>
                  {destination}
                  <p>
                    Up to {shipment(cargo)} {cargo} per harvest
                  </p>
                  <small>
                    Keep {reserve(cargo)} {cargo} at home
                    {cargo === "food" ? " after meals" : ""}. Only send what
                    fits at the destination.
                  </small>
                  <button
                    className="primary"
                    onClick={() =>
                      act(
                        {
                          star: "civic",
                          id,
                          action: "route",
                          to: target,
                          cargo,
                        },
                        "Route established.",
                      )
                    }
                  >
                    Start route
                  </button>
                </>
              ) : (
                <p>Settle another world to open trade.</p>
              )}
            </article>
            <article>
              <header>
                Imports<b>{inbound.length} routes</b>
              </header>
              {!inbound.length && (
                <small>
                  Start a route from another colony to deliver supplies here.
                </small>
              )}
              {inbound.map((i) => {
                const r = colony(n, i)!.society!.route!;
                return (
                  <p key={i}>
                    {label(i,n.seed)} · {r.last} {r.cargo} last harvest
                  </p>
                );
              })}
            </article>
          </>
        )}
      </div>
    </section>
  );
}
