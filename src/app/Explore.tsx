import {
  potential,
  plan,
  baseline,
  habitability,
  periods,
} from "../program/ecology";
import { useState, type ReactNode } from "react";
import { ArrowLeft, Telescope } from "lucide-react";
import {
  sectorPoint,
  sectorNames,
  sectorOf,
  known,
  roll,
  probeFor,
  probeTime,
} from "../program/galaxy";
import {
  colony,
  planet,
  landscape,
  yards,
  travel,
  label,
  starAt,
  system,
  type Network,
} from "../program/stars";
import { community, nativeFood } from "../program/society";
import "./explore.css";

type Pick = { n: Network; choose: (id: number) => void };
export function duration(t: number) {
  const s = Math.ceil(t);
  return Math.floor(s / 60) + "m " + (s % 60) + "s";
}
export function Galaxy({ n, choose }: Pick) {
  const points = sectorNames.map((name, i) => {
    const p = sectorPoint(n.seed, i);
    return { name, x: 37.5 + p.x / 1.12, y: 50 + p.y / 0.78 };
  });
  return (
    <div className="galaxy" role="group" aria-label="Galaxy sectors">
      <svg viewBox="0 0 360 204" preserveAspectRatio="none" aria-hidden="true">
        {Array.from({ length: 440 }, (_, i) => {
          const theta = i * 0.046,
            radius = theta * 8.3;
          return (
            <circle
              key={i}
              cx={180 + radius * Math.cos(theta) + (roll(n.seed, i) % 35) - 17}
              cy={
                102 +
                radius * 0.58 * Math.sin(theta) +
                (roll(n.seed, 9000 + i) % 25) -
                12
              }
              r={i % 9 ? 0.7 : 1.5}
              fill={i % 4 ? "#acd5fe" : "#ffcb83"}
              opacity=".55"
            />
          );
        })}
        {n.sites.map((site, i) => {
          if (!site) return null;
          const from =
            "flight" in site ? site.flight.from : site.base.society?.route?.to;
          if (from === undefined || sectorOf(from) === sectorOf(i)) return null;
          const a = points[sectorOf(from)],
            b = points[sectorOf(i)];
          return (
            <path
              key={i}
              d={
                "M" +
                a.x * 3.6 +
                " " +
                a.y * 2.04 +
                "L" +
                b.x * 3.6 +
                " " +
                b.y * 2.04
              }
              stroke={"flight" in site ? "#ffc868" : "#62e2ce"}
              strokeDasharray="4 3"
              fill="none"
            />
          );
        })}
      </svg>
      {points.map((p, i) => {
        const total = Array.from({ length: 5 }, (_, j) =>
          known(n, i * 15 + j * 3),
        ).filter(Boolean).length;
        const scanning = n.atlas?.probes.some(
          (probe) => sectorOf(probe.id) === i,
        );
        return (
          <button
            data-known={total > 0}
            data-probe={!!scanning}
            aria-description={
              total + " of 5 charted" + (scanning ? ", survey underway" : "")
            }
            aria-label={"Explore " + p.name + " sector"}
            key={i}
            onClick={() => choose(i * 15)}
            style={{ left: p.x + "%", top: p.y + "%" }}
          >
            {p.name}
            <span>
              {total}/5{scanning ? " …" : ""}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function ProbeStatus({ n, choose }: Pick) {
  const recent = n.atlas?.charted.slice(-3).reverse() ?? [];
  return (
    <article>
      <header>
        <Telescope size={17} />
        Survey fleet<b>{n.atlas?.probes.length ?? 0}/2 active</b>
      </header>
      <p>
        Choose a sector, then a star. Each probe charts three planets. The
        numbers show systems surveyed.
      </p>
      {n.atlas?.probes.map((p) => (
        <button key={p.id} onClick={() => choose(p.id)}>
          {starAt(system(p.id), n.seed).name} · {duration(p.left)}
        </button>
      ))}
      {recent.length > 0 && (
        <>
          <small>Latest charts</small>
          {recent.map((i) => (
            <button key={i} onClick={() => choose((i - 1) * 3)}>
              {starAt(i, n.seed).name} · {sectorNames[sectorOf((i - 1) * 3)]}{" "}
              sector
            </button>
          ))}
        </>
      )}
    </article>
  );
}

export function Signal({
  n,
  id,
  button,
}: {
  n: Network;
  id: number;
  button: React.ReactNode;
}) {
  const v = probeFor(n, id),
    s = starAt(system(id), n.seed);
  const clues = [0, 1, 2].map((i) => planet(n.seed, 3 * (system(id) - 1) + i));
  const rich = clues.some((c) => c.metal >= 28);
  const hot = clues.some((c) => c.temperature > 25),
    cold = clues.some((c) => c.temperature < 0);
  return (
    <article className="signal">
      <header>
        <Telescope size={17} />
        {s.name} · Uncharted
      </header>
      <svg viewBox="0 0 300 77" aria-label="Three orbital signals" role="img">
        <path d="M16 38H287" stroke="#79a2c6" strokeDasharray="3 4" />
        <circle cx="35" cy="38" r="25" fill={s.color} opacity=".16" />
        <circle cx="35" cy="38" r="16" fill={s.color} />
        {clues.map((c, i) => (
          <g key={i}>
            <circle
              cx={107 + 71 * i}
              cy="38"
              r={c.gravity / 12 + 4}
              stroke="#b6dafa"
              strokeDasharray="3 2"
              fill="#11243e"
            />
            <text x={107 + 71 * i} y="43" fill="white" textAnchor="middle">
              ?
            </text>
          </g>
        ))}
      </svg>
      <p>
        {hot && cold
          ? "Mixed thermal signals"
          : cold
            ? "Cold orbital signatures"
            : "Temperate orbital signatures"}{" "}
        ·{" "}
        {clues.some((c) => c.ice >= 22)
          ? "Strong water signal"
          : "Weak water signal"}
        {rich ? " · Dense ores" : ""}
      </p>
      <small>
        Three candidates. A probe reveals climate, deposits and engineering
        costs before you launch settlers.
      </small>
      {v ? (
        <>
          <progress
            aria-label="Probe progress"
            value={probeTime(id) - v.left}
            max={probeTime(id)}
          />
          <strong>Survey underway · {duration(v.left)}</strong>
          <small>Returns automatically, even offline.</small>
        </>
      ) : (
        button
      )}
    </article>
  );
}

function survey(n: Network, id: number) {
  const c = planet(n.seed, id),
    mature = landscape(n.seed, id, 2);
  const best = Math.min(
    ...yards(n)
      .filter((from) => from !== id)
      .map((from) => travel(from, id, n.seed)),
  );
  const terrain = potential(n.seed, id, c.kind);
  return {
    id,
    c,
    mature,
    best,
    food: nativeFood(c.kind),
    budget: plan(terrain),
    potentialScore: habitability(terrain),
  };
}

export function Comparison({
  n,
  choose,
  unpin,
}: Pick & { unpin: (id: number) => ReactNode }) {
  const worlds = (n.atlas?.pins ?? []).map((id) => survey(n, id));
  function row(
    name: string,
    value: (w: ReturnType<typeof survey>) => ReactNode,
  ) {
    return (
      <tr>
        <th scope="row">{name}</th>
        {worlds.map((w) => (
          <td key={w.id}>{value(w)}</td>
        ))}
      </tr>
    );
  }
  return (
    <article className="comparison">
      <header>
        Candidate worlds<b>{worlds.length}/3</b>
      </header>
      {!worlds.length ? (
        <p>
          Pick a surveyed planet and tap Pin world. Compare up to three before
          sending settlers.
        </p>
      ) : (
        <>
          <small>
            Tap a name to visit. Habitability and yields assume two completed
            projects. Extra costs cover the suggested biosphere plan.
          </small>
          <table aria-label="Compare candidate worlds">
            <thead>
              <tr>
                <th scope="col">World</th>
                {worlds.map(({ id }) => (
                  <th scope="col" key={id}>
                    <button
                      aria-label={"Visit " + label(id, n.seed)}
                      onClick={() => choose(id)}
                    >
                      {label(id, n.seed)}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {row("Terrain", ({ c }) => c.kind)}
              {row("Feature", ({ c }) => c.trait)}
              {row("Habitat", ({ c }) =>
                c.kind === "Basalt" ? "Sealed" : "Open",
              )}
              {row("Habitability", ({ potentialScore }) =>
                potentialScore ? potentialScore + "/100" : "Sealed",
              )}
              {row("Extra metal", ({ budget }) => budget.metal || "—")}
              {row("Extra ice", ({ budget }) => budget.ice || "—")}
              {row("Travel", ({ best }) => duration(best))}
              {row("Build time", ({ c }) => duration(c.duration * 2 + 60))}
              {row("Base metal", ({ c }) => c.cost[0] + 65)}
              {row("Base ice", ({ c }) => c.cost[1] + 60)}
              {row("Food / season", ({ food }) => food + "→" + (food + 2))}
              {row(
                "Metal / min",
                ({ c, mature }) => c.metal + "→" + mature.metal,
              )}
              {row("Ice / min", ({ c, mature }) => c.ice + "→" + mature.ice)}
              {row("RD / hour", ({ c }) => "6→" + c.rd)}
              {row("Shortlist", ({ id }) => unpin(id))}
            </tbody>
          </table>
          <small>
            Travel starts at the nearest other yard. Build time and base costs
            cover the first two projects. Yields exclude bonuses.
          </small>
        </>
      )}
    </article>
  );
}

export function Report({ n, id }: { n: Network; id: number }) {
  const { c, mature, best, food, budget, potentialScore } = survey(n, id);
  const b = colony(n, id);
  return (
    <div className="report">
      <header>
        {c.trait}
        <b>{c.kind === "Basalt" ? "Sealed only" : "Terraformable"}</b>
      </header>
      <p>
        {b?.level === 2
          ? "Completed projects"
          : c.kind === "Basalt"
            ? "Underground works"
            : "Restoration"}{" "}
        · {c.cost[0] + 65} metal + {c.cost[1] + 60} ice
      </p>
      <small>
        Two projects · {duration(c.duration * 2 + 60)} total · Nearest yard{" "}
        {duration(best)} away
      </small>
      {!b?.ecosystem && budget.order.length > 0 && (
        <small>
          Habitability after both projects · {potentialScore}/100. Suggested
          biosphere works add {budget.metal} metal and {budget.ice} ice.
        </small>
      )}
      {b && <small>Base yields before bonuses · Landing → both projects</small>}
      <div className="survey-stats">
        <span>
          Food / season
          <strong>
            {food} → {food + 2}
          </strong>
        </span>
        <span>
          Metal / min
          <strong>
            {c.metal} → {mature.metal}
          </strong>
        </span>
        <span>
          Ice / min
          <strong>
            {c.ice} → {mature.ice}
          </strong>
        </span>
        <span>
          Research / h<strong>6 → {c.rd}</strong>
        </span>
      </div>
    </div>
  );
}

// Three adjoining landscape sections share a deterministic horizon and evolve with the colony.
export function Surface({
  n,
  id,
  back,
}: {
  n: Network;
  id: number;
  back: () => void;
}) {
  const [zone, move] = useState(1);
  const b = colony(n, id),
    c = landscape(n.seed, id, b?.level ?? 0);
  const city = b ? community(b) : null;
  const rand = (key: number) => roll(n.seed, 10000 + id * 2000 + key);
  const basalt = c.kind === "Basalt",
    frost = c.kind === "Frost",
    ocean = c.kind === "Ocean";
  const env =
    b?.ecosystem ?? baseline(potential(n.seed, id, c.kind), b?.level ?? 0);
  const green =
    !basalt &&
    (b?.ecosystem
      ? env.soil >= 45 && env.water >= 40
      : b?.level === 2 || c.kind === "Prairie");
  const water = ocean || (!basalt && !!b?.level);
  const storm = c.trait === "Storm belt" && (!b?.ecosystem || env.phase === 0);
  const weather = basalt
    ? "Vacuum"
    : storm
      ? "High winds"
      : c.temperature < 0
        ? "Snowfall"
        : b?.ecosystem
          ? env.phase === 0
            ? "Rain"
            : env.phase === 2
              ? "Dry skies"
              : "Scattered clouds"
          : ocean
            ? "Rain"
            : "Scattered clouds";
  const soil = basalt
    ? "#49435a"
    : green
      ? "#669560"
      : frost
        ? "#b4deea"
        : ocean
          ? "#507888"
          : "#bd6d43";
  const place = ["Western ridge", "Landing basin", "Eastern shelf"][zone];
  const ridge = (layer: number) =>
    "M0 190 " +
    Array.from(
      { length: 91 },
      (_, i) =>
        "L" + i * 12 + " " + (68 + layer * 25 + (rand(i + layer * 100) % 36)),
    ).join(" ") +
    "V190Z";
  return (
    <section className="expeditions stellar surface">
      <div className="exp-nav">
        <button onClick={back}>
          <ArrowLeft size={15} />
          Back to {label(id, n.seed)}
        </button>
        <svg
          className="solar-chart"
          viewBox={zone * 360 + " 0 360 190"}
          role="img"
          aria-label={place + " on " + label(id, n.seed)}
        >
          <defs>
            <linearGradient id="sunrise" x2="0" y2="1">
              <stop stopColor="#0b1430" />
              <stop
                offset="1"
                stopColor={basalt ? "#292440" : storm ? "#c38765" : c.color}
              />
            </linearGradient>
          </defs>
          <rect width="1080" height="150" fill="url(#sunrise)" />
          {Array.from({ length: 240 }, (_, i) => (
            <circle
              key={i}
              cx={rand(300 + i) % 1080}
              cy={rand(550 + i) % 78}
              r={i % 8 ? 0.6 : 1.2}
              fill="#fff9de"
            />
          ))}
          {[0, 1, 2].map((j) => (
            <g
              key={j}
              transform={
                "translate(" + (j * 360 + (rand(810 + j) % 242) + 45) + " 47)"
              }
            >
              <circle r="26" fill={c.color} opacity=".24" />
              <circle r="17" fill={starAt(system(id), n.seed).color} />
            </g>
          ))}
          {!basalt && (
            <g className="weather-cloud">
              {Array.from({ length: 19 }, (_, i) => (
                <path
                  key={i}
                  transform={
                    "translate(" +
                    (rand(830 + i) % 1080) +
                    " " +
                    ((rand(850 + i) % 51) + 20) +
                    ")"
                  }
                  fill="#ffe6d2"
                  opacity=".3"
                  d="M-70 0 -44 -3 -30 -10 -15 -8 0 -13 18 -3 50 0Z"
                />
              ))}
            </g>
          )}
          <path d={ridge(0)} fill={frost ? "#d7eff6" : "#56527a"} />
          <path d={ridge(1)} fill="#363e5d" />
          <path d={ridge(2)} fill={soil} />
          <path fill={soil} d="M0 145H1080V190H0Z" />
          {water && (
            <path
              d="M0 139Q130 117 289 142T565 143T876 144L1080 135V169H0Z"
              transform={
                "translate(0 169) scale(1 " +
                (b?.ecosystem ? 0.3 + env.water / 110 : 1) +
                ") translate(0 -169)"
              }
              fill="#3883a5"
            />
          )}
          {Array.from({ length: 126 }, (_, i) => {
            const x = rand(900 + i) % 1080,
              y = (rand(1050 + i) % 28) + 162;
            if (b?.ecosystem && green && rand(1800 + i) % 100 > env.life + 13)
              return null;
            return (
              <path
                key={i}
                transform={
                  "translate(" +
                  x +
                  " " +
                  y +
                  ") scale(" +
                  (0.4 + (rand(1200 + i) % 10) / 10) +
                  ")"
                }
                d={
                  green
                    ? "M0 -22 -7 -5 -4 -5 -8 0H8L4 -5H7Z"
                    : "M-8 0 -4 -6 4 -4 9 0Z"
                }
                fill={green ? "#20554b" : "#252d46"}
                opacity=".78"
              />
            );
          })}
          <g transform="translate(540 140)">
            <path d="M-113 8H112L133 21H-128Z" fill="#4a5267" />
            <path
              d="M-93 6H95"
              stroke="#ffcb66"
              strokeDasharray="5 5"
              strokeWidth="3"
            />
            {city ? (
              <>
                {Array.from({ length: city.people / 4 }, (_, i) => {
                  const h = 17 + (rand(1350 + i) % 42);
                  return (
                    <g
                      key={i}
                      transform={"translate(" + (-90 + i * 15) + " 0)"}
                    >
                      <rect
                        y={-h}
                        width="13"
                        height={h}
                        fill="#e7dac8"
                        stroke="#202b46"
                        strokeWidth="2"
                      />
                      <path
                        d={"M6 " + (5 - h) + "V-2"}
                        stroke="#537386"
                        strokeDasharray="4 3"
                        strokeWidth="8"
                      />
                      <circle
                        className="beacon"
                        cx="7"
                        cy={-h - 2}
                        r="2"
                        fill="#f99c68"
                      />
                    </g>
                  );
                })}
                {Array.from({ length: city.farms }, (_, i) => (
                  <path
                    key={i}
                    d={"M" + (-35 + i * 50) + " 10a23 21 0 0 1 46 0Z"}
                    fill="#80e0af"
                    stroke="#263d51"
                    strokeWidth="3"
                  />
                ))}
                <g className="rover">
                  <path d="M-11 12v-9h22v9Z" fill="#feb854" />
                  <circle cy="14" cx="-7" r="4" />
                  <circle cy="14" cx="7" r="4" />
                </g>
              </>
            ) : (
              <g stroke="#8ff3e6" fill="none">
                <circle r="16" />
                <path d="M-22 0H22M0 -23V23" />
              </g>
            )}
          </g>
          {weather !== "Scattered clouds" &&
            weather !== "Dry skies" &&
            !basalt && (
              <g className="weather-drift">
                {Array.from({ length: 170 }, (_, i) => (
                  <path
                    key={i}
                    transform={
                      "translate(" +
                      (rand(1400 + i) % 1120) +
                      " " +
                      ((rand(1600 + i) % 220) - 30) +
                      ")"
                    }
                    d={
                      storm
                        ? "M0 0l27 -2"
                        : weather === "Snowfall"
                          ? "M0 0v2"
                          : "M0 0l-3 9"
                    }
                    stroke="white"
                    opacity=".48"
                    strokeWidth={weather === "Snowfall" ? 2 : 1}
                  />
                ))}
              </g>
            )}
        </svg>
        <div className="exp-tabs">
          {["West", "Basin", "East"].map((k, i) => (
            <button key={i} aria-pressed={zone === i} onClick={() => move(i)}>
              {k}
            </button>
          ))}
        </div>
      </div>
      <div className="exp-body">
        <article>
          <header>
            {place}
            <b>{weather}</b>
          </header>
          <p>
            {zone === 0
              ? c.metal + " metal/min · " + c.trait
              : zone === 2
                ? c.ice + " ice/min · " + c.pressure + " kPa"
                : city
                  ? city.people + " residents · " + city.farms + " greenhouses"
                  : "Proposed landing zone"}
          </p>
          <small>
            {zone === 0
              ? "Gravity " +
                (c.gravity / 100).toFixed(2) +
                " g · " +
                c.duration +
                "s for the first project."
              : zone === 2
                ? c.temperature +
                  " °C · " +
                  (basalt ? "Keep habitats sealed." : c.goal)
                : c.description}
          </small>
        </article>
        {b?.ecosystem && (
          <small>
            Habitability {habitability(env)}/100 · {periods[env.phase]} season ·
            Biodiversity {env.life}/100
          </small>
        )}
        <Report n={n} id={id} />
      </div>
    </section>
  );
}
