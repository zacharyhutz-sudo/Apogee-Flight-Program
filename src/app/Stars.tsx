import { Biosphere, biosphere } from "./Biosphere";
import { living, habitability } from "../program/ecology";
import { Sprout } from "lucide-react";
import {
  Comparison,
  Galaxy,
  ProbeStatus,
  Signal,
  Report,
  Surface,
  duration,
} from "./Explore";
import {
  known,
  probeFor,
  probeCost,
  probeTime,
  sectorOf,
  sectorNames,
  limit,
} from "../program/galaxy";
import { Community } from "./Community";
import { community, industry, labs, outlook, safe } from "../program/society";
import { useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, Orbit, Radio, Telescope } from "lucide-react";
import {
  science,
  stars,
  vesselName,
  starAt,
  planet,
  landscape,
  colony,
  distance,
  flights,
  home,
  kits,
  label,
  project,
  returns,
  starIssue,
  stock,
  system,
  travel,
  yards,
  buildTime,
  archive,
  ship,
  yard,
  type Kit,
  type Network,
  type StarAction,
  type Voyage,
} from "../program/stars";
import type { useMission } from "./useMission";
import "./stars.css";

function clock(seconds: number) {
  const t = Math.ceil(seconds);
  return Math.floor(t / 60) + "m " + String(t % 60).padStart(2, "0") + "s";
}

function Chart({
  n,
  id,
  choose,
}: {
  n: Network;
  id: number;
  choose: (id: number) => void;
}) {
  const active = system(id);
  const sector = sectorOf(id);
  const indices = sector
    ? Array.from({ length: 5 }, (_, i) => sector * 5 + 1 + i)
    : [0, 1, 2, 3, 4, 5];
  const local = indices.map((i) => starAt(i, n.seed));
  return (
    <div className="star-chart" role="group" aria-label="Star map">
      <svg viewBox="0 0 360 180" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <radialGradient id="dust">
            <stop stopColor="#635dab" stopOpacity=".54" />
            <stop offset="1" stopColor="#284b85" stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse
          cx="170"
          cy="95"
          rx="275"
          ry="69"
          transform="rotate(-28 170 95)"
          fill="url(#dust)"
        />
        {Array.from({ length: 155 }, (_, i) => (
          <circle
            key={i}
            cx={(i * 137) % 359}
            cy={(i * i * 7 + 9 * i) % 179}
            r={i % 9 ? 0.55 : 1.1}
            fill="#cbe9fb"
            opacity={i % 5 ? 0.55 : 0.9}
          />
        ))}
        {!sector &&
          stars
            .slice(1)
            .map((s, i) => (
              <path
                key={i}
                d={"M57.6 90L" + 3.6 * s.x + " " + 1.8 * s.y}
                fill="none"
                stroke="#578ab4"
                strokeDasharray="2 5"
                opacity=".6"
              />
            ))}
        {n.sites.map((site, i) => {
          if (!site || !("base" in site) || !site.base.society?.route)
            return null;
          if (
            sectorOf(i) !== sector ||
            sectorOf(site.base.society.route.to) !== sector
          )
            return null;
          const a = starAt(system(i), n.seed),
            b = starAt(system(site.base.society.route.to), n.seed);
          const x = a.x * 3.6,
            y = a.y * 1.8;
          return (
            <path
              key={i}
              stroke="#77eacc"
              strokeWidth="1.5"
              fill="none"
              strokeDasharray="5 3"
              d={
                system(i) === system(site.base.society.route.to)
                  ? "M" + x + " " + y + "c-40 -35 40 -35 0 0"
                  : "M" +
                    x +
                    " " +
                    y +
                    "Q" +
                    (x + b.x * 3.6) / 2 +
                    " " +
                    ((y + b.y * 1.8) / 2 - 28) +
                    " " +
                    b.x * 3.6 +
                    " " +
                    b.y * 1.8
              }
            />
          );
        })}
        {flights(n).map((v) => {
          if (sectorOf(v.from) !== sector || sectorOf(v.id) !== sector)
            return null;
          const a = starAt(system(v.from), n.seed),
            b = starAt(system(v.id), n.seed),
            u = 1 - v.left / travel(v.from, v.id, n.seed);
          if (u < 0) return null;
          return (
            <g key={v.id} stroke="#ffc558" fill="#ffc558">
              <path
                d={
                  "M" +
                  a.x * 3.6 +
                  " " +
                  a.y * 1.8 +
                  "L" +
                  b.x * 3.6 +
                  " " +
                  b.y * 1.8
                }
                strokeDasharray="3 3"
              />
              <path
                transform={
                  "translate(" +
                  ((1 - u) * a.x + u * b.x) * 3.6 +
                  " " +
                  ((1 - u) * a.y + u * b.y) * 1.8 +
                  ") rotate(" +
                  (Math.atan2(b.y - a.y, (b.x - a.x) * 2) * 180) / Math.PI +
                  ")"
                }
                d="M5 0 -4 -3 -2 0 -4 3Z"
              />
            </g>
          );
        })}
      </svg>
      {local.map((s, slot) => {
        const i = indices[slot];
        const settled =
          i === 0 ||
          n.sites.some((site, j) => system(j) === i && site && "base" in site);
        return (
          <button
            key={s.name}
            style={{ left: s.x + "%", top: s.y + "%" }}
            aria-pressed={i === active}
            aria-label={"Select " + s.name}
            onClick={() => choose(i === 0 ? home : (i - 1) * 3)}
          >
            <i style={{ color: s.color }} />
            <span>
              {s.name}
              {settled
                ? " •"
                : probeFor(n, (i - 1) * 3)
                  ? " …"
                  : known(n, (i - 1) * 3)
                    ? " ✓"
                    : " ?"}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function Globe({ n, id }: { n: Network; id: number }) {
  const c = planet(n.seed, id),
    b = colony(n, id),
    level = b?.level ?? 0;
  const deep = c.kind === "Basalt",
    wet = c.kind === "Ocean";
  const seed = (n.seed % 877) + id * 93;
  return (
    <svg className="star-globe" viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <clipPath id="disk">
          <circle cx="50" cy="50" r="40" />
        </clipPath>
        <radialGradient id="shade" cx=".23" cy=".21" r=".85">
          <stop stopColor="#fff" stopOpacity=".38" />
          <stop offset=".54" stopColor="#182641" stopOpacity=".08" />
          <stop offset="1" stopColor="#050b1c" stopOpacity=".95" />
        </radialGradient>
      </defs>
      <circle
        cx="50"
        cy="50"
        r="41"
        fill={c.color}
        stroke={level === 2 ? "#9ef9d3" : c.color}
        strokeWidth="2"
      />
      <g clipPath="url(#disk)">
        <rect
          x="9"
          y="9"
          width="82"
          height="82"
          fill={
            b?.ecosystem
              ? b.ecosystem.water >= 50
                ? "#317ca6"
                : c.color
              : wet
                ? "#286fc1"
                : level && !deep
                  ? "#489eb8"
                  : c.color
          }
        />
        {Array.from({ length: 23 }, (_, i) => {
          const x = ((seed + i * 139) % 89) + 5,
            y = ((seed * 7 + i * i * 17) % 78) + 11;
          return deep ? (
            <g key={i}>
              <circle
                cx={x}
                cy={y}
                r={(i % 7) + 2}
                fill="#726589"
                stroke="#c7b9df"
              />
              {level > 0 && i % 3 === 0 && (
                <circle cx={x} cy={y} r={level} fill="#ffdb85" />
              )}
            </g>
          ) : (
            <path
              key={i}
              transform={
                "translate(" +
                x +
                " " +
                y +
                ") scale(" +
                ((wet ? 0.28 : 0.6) + (i % 5) * 0.11) +
                ")"
              }
              fill={
                b?.ecosystem
                  ? b.ecosystem.life >= 60
                    ? "#54b77f"
                    : b.ecosystem.soil >= 45
                      ? "#95bb70"
                      : "#c99a6c"
                  : level === 2
                    ? "#77bd77"
                    : level
                      ? "#b8ac71"
                      : wet
                        ? "#8ccecc"
                        : "#7b465d"
              }
              opacity={level ? 0.9 : 0.42}
              d="M-14 0 -4 -7 8 -6 16 3 5 6 2 13 -7 7Z"
            />
          );
        })}
        {!deep && (
          <path
            fill="#e6fcff"
            opacity=".77"
            d="M10 11H88L78 21 57 19 40 25 18 20ZM14 90 30 81 57 83 69 77 83 91Z"
          />
        )}
        <circle cx="50" cy="50" r="41" fill="url(#shade)" />
      </g>
      {b?.yard && (
        <g transform="rotate(-28 50 50)">
          <ellipse
            cx="50"
            cy="50"
            rx="52"
            ry="15"
            stroke="#a5ddeb"
            fill="none"
          />
          <rect x="85" y="56" width="10" height="5" fill="#ffbd62" />
        </g>
      )}
    </svg>
  );
}

function Transit({ id, v, n }: { id: number; v: Voyage; n: Network }) {
  const time = travel(v.from, id, n.seed),
    build = v.left > time;
  const years = Math.floor(
    (1 - v.left / time) * distance(v.from, id, n.seed) * 10,
  );
  return (
    <article>
      <header>
        {build ? "Assembling ship" : "In transit"}
        <b>{clock(v.left)}</b>
      </header>
      <p>
        {vesselName(id)} · {label(v.from, n.seed)} → {label(id, n.seed)}
      </p>
      <small>
        {kits[v.kit].name} · {kits[v.kit].metal} metal + {kits[v.kit].ice} ice
      </small>
      <progress
        aria-label="Voyage progress"
        max={time + buildTime}
        value={time + buildTime - v.left}
      />
      <small>
        {build
          ? "Launch in " + clock(v.left - time)
          : system(v.from) === system(id)
            ? "Local transfer"
            : "Year " +
              years +
              " · Generation " +
              (Math.floor(years / 25) + 1)}{" "}
        · Automatic landing
      </small>
    </article>
  );
}

export function StarPanel({
  m,
  back,
  initial,
}: {
  initial: number;
  m: ReturnType<typeof useMission>;
  back: () => void;
}) {
  const f = m.mission.program.frontier!,
    n = f.stars;
  const [id, pick] = useState(initial);
  const [managing, manage] = useState(false);
  const [view, setView] = useState<"galaxy" | "compare" | "list" | "chart">(
    "chart",
  );
  const overview = view === "galaxy",
    compare = view === "compare",
    list = view === "list";
  const [bio, inspect] = useState(false);
  const [surface, visit] = useState(false);
  function mode(next: typeof view) {
    setView(next);
    setNote("");
  }

  const [origin, setOrigin] = useState<number>(home);
  const [kit, pack] = useState<Kit>("foundry");
  const [note, setNote] = useState("");
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!panel.current) return;
    panel.current.scrollTop = 0;
    const dialog = panel.current.closest("dialog");
    if (dialog) dialog.scrollTop = 0;
  }, [id, view, !!n, managing, surface, bio]);
  function choose(i: number) {
    pick(i);
    mode("chart");
    if (n && i !== home)
      setOrigin(
        yards(n).sort((a, b) => travel(a, i, n.seed) - travel(b, i, n.seed))[0],
      );
  }
  function command(a: StarAction, title: string, style = "primary") {
    const why = starIssue(f, a);
    return (
      <div className="stellar-action">
        <button
          disabled={!!why}
          className={style}
          onClick={() => {
            const error = m.runExpedition(a);
            setNote(
              error ||
                (a.star === "download" ? "Research transferred to Earth." : ""),
            );
            if (!error && a.star === "yard" && a.id === home) choose(0);
          }}
        >
          {title}
        </button>
        {why && <small>{why}</small>}
      </div>
    );
  }
  const funds = (i: number) => {
    const w = stock(f, i)!;
    return (
      <small>
        {label(i, n?.seed)} · {Math.floor(w.metal)} metal · {Math.floor(w.ice)}{" "}
        ice
      </small>
    );
  };
  if (!n)
    return (
      <section className="expeditions stellar">
        <div className="exp-nav">
          <button onClick={back}>
            <ArrowLeft size={15} /> Expeditions
          </button>
          <svg
            viewBox="0 0 320 154"
            role="img"
            aria-label="Orbital shipyard above Callisto"
            className="solar-chart"
          >
            {Array.from({ length: 72 }, (_, i) => (
              <circle
                key={i}
                cx={(i * 71) % 320}
                cy={(i * i) % 140}
                r={i % 5 ? 0.7 : 1.4}
                fill="#c8daee"
              />
            ))}
            <circle
              cx="105"
              cy="364"
              r="255"
              fill="#526383"
              stroke="#cbedff"
              strokeWidth="4"
            />
            <path d="M0 142 39 125 118 136 155 120 231 156H0" fill="#35425c" />
            <g transform="rotate(-13 160 72)" stroke="#91acc8" fill="#345581">
              {[0, 1, 2, 3].map((i) => (
                <g key={i} transform={"translate(" + (80 + 50 * i) + " 0)"}>
                  <path d="M-8 17H10V119H-8Z" />
                  <path d="M1 17V119M-8 28H10M-8 37H10M-8 98H10M-8 109H10" />
                </g>
              ))}
              <path fill="#a1b5c7" d="M41 60H251L282 69 251 78H41Z" />
              <path fill="#e19e57" d="M38 53H59V85H38Z M146 49H175V88H146Z" />
              <ellipse
                cx="161"
                cy="68"
                rx="19"
                ry="52"
                strokeWidth="5"
                stroke="#c5e9fc"
                fill="none"
              />
            </g>
          </svg>
        </div>
        <div className="exp-body">
          <article>
            <header>
              <Orbit size={17} /> Callisto orbital shipyard
            </header>
            <p>
              Luma is already surveyed. Send probes to uncover new worlds across
              12 sectors, then launch generation ships from your own colonies.
            </p>
            {funds(home)}
            <strong>
              Construction · {yard.metal} metal + {yard.ice} ice
            </strong>
            {command({ star: "yard", id: home }, "Build orbital shipyard")}
            <small>
              Callisto produces 18 metal and 18 ice per minute. Each ship needs
              another 120 metal and 90 ice.
            </small>
          </article>
        </div>
      </section>
    );
  if (bio && known(n, id) && id !== home)
    return <Biosphere m={m} id={id} back={() => inspect(false)} />;
  if (surface && known(n, id) && id !== home)
    return <Surface n={n} id={id} back={() => visit(false)} />;
  const pins = n.atlas?.pins ?? [];
  const surveyed = n.atlas?.charted.length ?? 5;
  const settled = n.sites.filter((s) => s && "base" in s).length;
  const pending = flights(n),
    data = returns(n);
  const c =
    id === home ? null : landscape(n.seed, id, colony(n, id)?.level ?? 0);
  const base = colony(n, id),
    work = project(n, id),
    site = n.sites[id];
  const env = c && known(n, id) ? biosphere(n, id) : null;
  const forecast = base && work ? landscape(n.seed, id, base.level + 1) : null;
  const first = (system(id) - 1) * 3;
  if (managing && base)
    return <Community m={m} id={id} back={() => manage(false)} />;
  const towns = n.sites.flatMap((s, i) =>
    s && "base" in s ? [{ i, b: s.base, s: community(s.base) }] : [],
  );
  const residents = towns.reduce((sum, t) => sum + t.s.people, 0);
  const routes = towns.filter((t) => t.s.route).length;
  const risk = (i: number, b: (typeof towns)[number]["b"]) =>
    !safe(b) ? 2 : outlook(b, planet(n.seed, i).kind).net < 0 ? 1 : 0;
  const attention = towns.filter((t) => risk(t.i, t.b) > 0).length;
  return (
    <section className="expeditions stellar">
      <div className="exp-nav">
        <div className="exp-tabs">
          <button onClick={back}>
            <ArrowLeft size={15} /> Back
          </button>
          <button aria-pressed={overview} onClick={() => mode("galaxy")}>
            Galaxy
          </button>
          <button
            aria-pressed={list}
            onClick={() => {
              setNote("");
              mode("list");
            }}
          >
            Network
          </button>
        </div>
        {overview ? (
          <Galaxy n={n} choose={choose} />
        ) : (
          <div className={compare ? "compare-map" : undefined}>
            <Chart n={n} id={id} choose={choose} />
          </div>
        )}
        <div className="exp-tabs local-controls">
          <button
            aria-pressed={!overview && !compare && !list}
            onClick={() => mode("chart")}
          >
            {sectorNames[sectorOf(id)]} map
          </button>
          <button aria-pressed={compare} onClick={() => mode("compare")}>
            Compare ({pins.length})
          </button>
        </div>
        <div className="exp-summary">
          <span>
            {settled}/{surveyed * 3} settled
          </span>
          <span>{pending.length} en route</span>
        </div>
        {list && (
          <small>
            Each shipyard can assemble one ship at a time. Departed ships travel
            independently.
          </small>
        )}
      </div>
      <div className="exp-body" ref={panel}>
        {note && <p role="status">{note}</p>}
        {overview ? (
          <>
            <ProbeStatus n={n} choose={choose} />
            <article>
              <header>
                Galaxy atlas
                <b>
                  {surveyed}/{limit / 3} systems
                </b>
              </header>
              <p>
                {limit} worlds · {settled} colonies
              </p>
              <small>
                Gold lines show interstellar voyages. Green lines show trade.
                Stars marked ? still need a probe.
              </small>
            </article>
          </>
        ) : compare ? (
          <Comparison
            n={n}
            choose={choose}
            unpin={(i) => command({ star: "pin", id: i }, "Unpin", "")}
          />
        ) : list ? (
          <>
            <article>
              <header>
                <Radio size={17} /> Colony research <b>+{data.rate} RD/h</b>
              </header>
              <small>
                Each colony stores {archive} RD. Whole points transfer together.
              </small>
              {command({ star: "download" }, "Collect " + data.ready + " RD")}
            </article>
            {!!settled && (
              <div className="exp-summary">
                <span>
                  {residents} people · {routes} routes
                </span>
                <span>
                  {attention
                    ? attention + (attention === 1 ? " alert" : " alerts")
                    : "Stable"}
                </span>
              </div>
            )}
            {n.atlas?.probes.map((p) => (
              <button key={p.id} onClick={() => choose(p.id)}>
                Survey {starAt(system(p.id), n.seed).name} · {duration(p.left)}
              </button>
            ))}
            {settled === limit && (
              <p role="status">
                All 180 worlds settled. Your colonies span 12 sectors.
              </p>
            )}
            {pending.map((v) => (
              <button key={v.id} onClick={() => choose(v.id)}>
                {label(v.id, n.seed)} · Arrival in {clock(v.left)}
              </button>
            ))}
            {towns
              .sort((a, b) => risk(b.i, b.b) - risk(a.i, a.b))
              .map(({ i, b, s }) => {
                const net = outlook(b, planet(n.seed, i).kind).net;
                return (
                  <button
                    key={i}
                    className="town-row"
                    onClick={() => choose(i)}
                  >
                    <div>
                      {label(i, n.seed)}
                      <strong
                        className={!safe(b) || net < 0 ? "attention" : ""}
                      >
                        {s.shortage
                          ? "Shortage"
                          : s.stability < 40
                            ? "Stressed"
                            : net < 0
                              ? s.food + " food ↓"
                              : s.food + " food"}
                      </strong>
                    </div>
                    <span>
                      {s.people} people · {s.stability}% stable ·{" "}
                      {b.work
                        ? clock(b.work)
                        : b.level === 2
                          ? "Established"
                          : "Colony"}
                      {b.yard ? " · Shipyard" : ""}
                    </span>
                    {b.ecosystem && (
                      <span>
                        {living(b)
                          ? "Living world"
                          : "Habitability " +
                            habitability(b.ecosystem) +
                            "/100 · " +
                            b.ecosystem.streak +
                            "/3 stable"}
                      </span>
                    )}
                    {s.route && (
                      <span>
                        → {label(s.route.to, n.seed)} · {s.route.last}{" "}
                        {s.route.cargo}
                      </span>
                    )}
                  </button>
                );
              })}
            {!settled && !pending.length && (
              <p>Select a star to plan the first voyage.</p>
            )}
          </>
        ) : !c ? (
          <article>
            <header>Sol · Callisto</header>
            <button className="primary" onClick={() => mode("galaxy")}>
              Explore galaxy
            </button>
            {funds(home)}
            <p>
              Select a star to compare its three planets. Dots mark inhabited
              systems. Open Network to collect research and revisit colonies.
            </p>
            {pending.length > 0 && (
              <button onClick={() => mode("list")}>
                Track voyages · {pending.length}
              </button>
            )}
            <button onClick={() => choose(0)}>Explore Luma</button>
          </article>
        ) : !known(n, id) ? (
          <>
            <Signal
              n={n}
              id={id}
              button={
                <>
                  {funds(home)}
                  <strong>
                    {probeCost.metal} metal + {probeCost.ice} ice ·{" "}
                    {duration(probeTime(id))}
                  </strong>
                  {command({ star: "probe", id }, "Send survey probe")}
                </>
              }
            />
            <small>
              {sectorNames[sectorOf(id)]} sector · Tap another star to scout a
              different system.
            </small>
          </>
        ) : (
          <>
            <div className="exp-tabs planet-picker">
              {[first, first + 1, first + 2].map((i) => (
                <button
                  key={i}
                  aria-pressed={i === id}
                  onClick={() => choose(i)}
                >
                  {label(i, n.seed)}
                </button>
              ))}
            </div>
            <article className="planet-info">
              <Globe n={n} id={id} />
              <div>
                <header>{c.kind} world</header>
                <small>
                  {(c.gravity / 100).toFixed(2)} g · {c.temperature} °C ·{" "}
                  {c.pressure} kPa
                </small>
                <p>
                  {c.metal + (base ? industry(base) : 0)} metal · {c.ice} ice /
                  min
                </p>
              </div>
              <p>{c.description}</p>
            </article>
            <div className="exp-tabs local-controls">
              <button onClick={() => visit(true)}>Surface</button>
              {command(
                { star: "pin", id },
                pins.includes(id) ? "Unpin world" : "Pin world",
                "",
              )}
            </div>
            {env && c.kind !== "Basalt" && (
              <button className="bio-link" onClick={() => inspect(true)}>
                <Sprout size={17} />
                Biosphere{" "}
                <strong>
                  {base && living(base)
                    ? "Living world"
                    : env.score +
                      "/100 · " +
                      (base?.ecosystem
                        ? env.e.streak + "/3 stable"
                        : env.budget.order.length +
                          (env.budget.order.length === 1 ? " work" : " works"))}
                </strong>
              </button>
            )}
            {site && "flight" in site ? (
              <Transit id={id} v={site.flight} n={n} />
            ) : base ? (
              <>
                <article>
                  <header>
                    {base.level === 2 ? "Established colony" : "Surface base"}
                    <b>{Math.floor(base.data)} RD</b>
                  </header>
                  <button className="manage-town" onClick={() => manage(true)}>
                    Manage colony{" "}
                    <span className={safe(base) ? "" : "attention"}>
                      {safe(base)
                        ? community(base).people + " people"
                        : community(base).shortage
                          ? "Shortage"
                          : "Stressed"}
                    </span>
                  </button>
                  {funds(id)}
                  {base.level > 0 && (
                    <small>
                      Completed · {c.steps.slice(0, base.level).join(" · ")}
                    </small>
                  )}
                  {work && (
                    <>
                      <p>
                        {work.name} · {clock(base.work || work.seconds)}
                      </p>
                      {forecast && (
                        <small>
                          Next yield · {forecast.metal + industry(base)} metal +{" "}
                          {forecast.ice} ice/min ·{" "}
                          {(base.level ? c.rd : 12) + labs(base)} RD/h
                        </small>
                      )}
                      {base.work ? (
                        <progress
                          aria-label="Planet project"
                          max={work.seconds}
                          value={work.seconds - base.work}
                        />
                      ) : (
                        command(
                          { star: "project", id },
                          "Start · " +
                            work.metal +
                            " metal + " +
                            work.ice +
                            " ice",
                        )
                      )}
                    </>
                  )}
                  <small>
                    Research · +{science(base, id, n.seed)} RD/h · Collect in
                    Network
                  </small>
                </article>
                {base.yard ? (
                  <button
                    onClick={() => choose(first + ((id - first + 1) % 3))}
                  >
                    Visit next planet
                  </button>
                ) : (
                  <article>
                    <header>Orbital shipyard</header>
                    <small>Launch from here to shorten nearby voyages.</small>
                    {command(
                      { star: "yard", id },
                      "Build · 100 metal + 60 ice",
                      "",
                    )}
                  </article>
                )}
              </>
            ) : (
              <article>
                <details>
                  <summary>Survey report · {c.trait}</summary>
                  <Report n={n} id={id} />
                </details>
                <header>
                  <Telescope size={16} />{" "}
                  {system(origin) === system(id)
                    ? "Local ship"
                    : "Generation ship"}{" "}
                  <b>
                    {system(origin) === system(id)
                      ? "In system"
                      : distance(origin, id, n.seed) + " ly"}
                  </b>
                </header>
                <label>
                  From
                  <select
                    aria-label="Launch shipyard"
                    value={origin}
                    onChange={(e) => setOrigin(+e.target.value)}
                  >
                    {yards(n).map((i) => (
                      <option key={i} value={i}>
                        {label(i, n.seed)} · {clock(travel(i, id, n.seed))}
                      </option>
                    ))}
                  </select>
                </label>
                {funds(origin)}
                <div className="exp-tabs">
                  {(Object.keys(kits) as Kit[]).map((k) => (
                    <button
                      key={k}
                      aria-pressed={kit === k}
                      onClick={() => pack(k)}
                    >
                      {kits[k].name}
                    </button>
                  ))}
                </div>
                <p>
                  {vesselName(id)} lands with {kits[kit].metal} metal +{" "}
                  {kits[kit].ice} ice
                </p>
                <small>
                  Cost · {ship.metal} metal + {ship.ice} ice. 1 min assembly and{" "}
                  {clock(travel(origin, id, n.seed))} travel. Compressed time
                  continues offline.
                </small>
                {command(
                  { star: "launch", id, from: origin, kit },
                  "Launch to " + label(id, n.seed),
                )}
              </article>
            )}
          </>
        )}
      </div>
    </section>
  );
}
