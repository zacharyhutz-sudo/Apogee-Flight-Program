import { useState, useLayoutEffect, useRef } from "react";
import {
  ArrowLeft,
  Check,
  Wind,
  Droplets,
  Leaf,
  Flower2,
  Cloud,
} from "lucide-react";
import {
  colony,
  landscape,
  label,
  starIssue,
  type Network,
} from "../program/stars";
import { community, cycleSeconds, focuses } from "../program/society";
import {
  baseline,
  builds,
  fertile,
  iceReserve,
  irrigationLimit,
  evolve,
  goals,
  habitability,
  living,
  periods,
  plan,
  potential,
  systems,
  type Installation,
} from "../program/ecology";
import type { useMission } from "./useMission";
import "./biosphere.css";

const percent = (n: number) => (n / 10).toFixed(1) + "%";
const measures = [
  ["oxygen", "Oxygen", Wind],
  ["carbon", "Carbon dioxide", Cloud],
  ["water", "Water supply", Droplets],
  ["soil", "Soil fertility", Leaf],
  ["life", "Biodiversity", Flower2],
] as const;

export function biosphere(n: Network, id: number) {
  const base = colony(n, id);
  const c = landscape(n.seed, id, base?.level ?? 0);
  const terrain = potential(n.seed, id, c.kind);
  const e = base?.ecosystem ?? baseline(terrain, base?.level ?? 0);
  return { c, terrain, e, base, score: habitability(e), budget: plan(terrain) };
}

export function Biosphere({
  m,
  id,
  back,
}: {
  m: ReturnType<typeof useMission>;
  id: number;
  back: () => void;
}) {
  const n = m.mission.program.frontier!.stars!;
  const { c, terrain, e, base: b, score, budget } = biosphere(n, id);
  const active = !!b?.ecosystem,
    ready = b?.level === 2;
  const [works, show] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const dialog = body.current?.closest("dialog");
    if (dialog) dialog.scrollTop = 0;
    if (body.current) body.current.scrollTop = 0;
  }, [works]);
  const [message, say] = useState("");
  const focus = b ? community(b).focus : "balanced";
  const next = { ...e };
  const untilHarvest = cycleSeconds - (n.elapsed ?? 0);
  if (active) evolve(next, terrain, focus, b.ice + (c.ice * untilHarvest) / 60);
  const outstanding = budget.order.filter(
    (k) => !e.built.includes(k) && !(k === "basin" && e.irrigating),
  );
  const missing = outstanding[0];
  const complete = !!b && living(b);
  const action = (build: Installation) =>
    ({ star: "ecosystem", build, id }) as const;
  function build(key: Installation) {
    const error = m.runExpedition(action(key));
    say(
      error ||
        systems[key].name + " online. Changes apply at the next harvest.",
    );
  }
  const blurb = !ready
    ? "Complete both planetary projects to begin restoration."
    : focus === "industry"
      ? "Industry reduces fertility and caps biodiversity at 48. Change focus under Manage colony to recover."
      : complete
        ? "Living world · +4 food per season and +10 RD/h."
        : missing === "reserve" && !fertile(e)
          ? "Let water reach 50 and fertility reach 45 before adding wildlife."
          : missing
            ? "Suggested next step · " + systems[missing].name
            : e.streak
              ? "Hold all five targets for " +
                (3 - e.streak) +
                " more " +
                (e.streak === 2 ? "season." : "seasons.")
              : "Restoration underway. Choose Restoration under Focus to accelerate recovery.";
  return (
    <section className="expeditions stellar bio">
      <div className="exp-nav">
        <button onClick={back}>
          <ArrowLeft size={15} />
          Back to {label(id, n.seed)}
        </button>
        <div
          className="bio-horizon"
          style={{ "--hue": c.color } as React.CSSProperties}
        >
          <div>
            <span>
              {label(id, n.seed)} · {c.kind}
            </span>
            <strong>
              {score}
              <small>/100</small>
            </strong>
            Habitability
          </div>
          <svg viewBox="0 0 152 128" aria-hidden="true">
            <defs>
              <radialGradient id="bio-light" cx="27%" cy="28%" r="76%">
                <stop stopColor="#fff" stopOpacity=".38" />
                <stop offset=".54" stopColor="#142640" stopOpacity=".12" />
                <stop offset="1" stopColor="#020b1e" stopOpacity=".94" />
              </radialGradient>
              <clipPath id="bio-disc">
                <circle cx="85" cy="74" r="55" />
              </clipPath>
            </defs>
            <circle
              cx="85"
              cy="74"
              r="60"
              stroke="#7fe6ef"
              strokeOpacity={0.1 + e.oxygen / 350}
              strokeWidth="3"
              fill="none"
            />
            <g clipPath="url(#bio-disc)">
              <rect
                width="152"
                height="132"
                fill={e.water >= 50 ? "#317ca6" : c.color}
              />
              <g
                transform={"rotate(" + (id * 53 + (n.seed % 360)) + " 85 74)"}
                fill={e.soil >= 45 ? "#70b78b" : "#c99a6c"}
              >
                <path d="M19 44L66 15 80 45 65 59 89 76 62 98 70 128 35 99Z M93 18L142 47 126 84 111 65 90 64 103 45Z M98 120L120 83 148 101 129 132Z" />
                {e.life >= 45 && (
                  <path
                    fill="#146b55"
                    d="M34 34L57 30 72 47 48 66 73 79 53 101 31 62Z M111 56L129 44 121 68Z"
                  />
                )}
              </g>
              <path
                d="M30 56Q70 68 118 29M58 107Q106 108 150 67M25 73Q64 87 88 62"
                stroke="#fff"
                strokeOpacity=".47"
                strokeWidth="4"
                fill="none"
              />
              <circle cx="85" cy="74" r="55" fill="url(#bio-light)" />
            </g>
          </svg>
        </div>
        <div className="exp-summary">
          <span>
            {c.temperature} °C · {c.pressure} kPa
          </span>
          <span>
            {complete ? "Living world" : e.streak + "/3 stable seasons"}
          </span>
        </div>
        <p className="bio-hint">{blurb}</p>
        <div className="exp-tabs">
          <button aria-pressed={!works} onClick={() => show(false)}>
            Conditions
          </button>
          <button aria-pressed={works} onClick={() => show(true)}>
            {ready ? "Restoration works" : "Restoration plan"}
          </button>
        </div>
      </div>
      <div className="exp-body" ref={body}>
        {!works ? (
          <article>
            <header>
              Planetary survey
              <b>
                {active
                  ? periods[e.phase] + " · " + Math.ceil(untilHarvest) + "s"
                  : "Baseline"}
              </b>
            </header>
            <small>
              {active
                ? "Current → next harvest · " + focuses[focus].name + " focus"
                : "The first installation starts a four-season water cycle."}
            </small>
            {measures.map(([key, title, Icon]) => {
              const gas = key === "carbon" || key === "oxygen";
              const fmt = (v: number) => (gas ? percent(v) : String(v));
              const value = e[key],
                target = goals[key],
                lower = key === "carbon";
              const met = lower ? value <= target : value >= target;
              return (
                <div key={key} className="bio-reading">
                  <div>
                    <Icon size={15} />
                    {title}
                    <strong>
                      {fmt(value)}
                      {active && value !== next[key]
                        ? " → " + fmt(next[key])
                        : ""}
                    </strong>
                  </div>
                  <div>
                    <progress
                      max={1}
                      value={Math.min(
                        1,
                        lower ? target / value : value / target,
                      )}
                      aria-label={title + " target progress"}
                      className={met ? "met" : ""}
                    />
                    {met && <Check size={13} />}
                    <small>
                      {lower ? "≤ " : "≥ "}
                      {fmt(target)}
                    </small>
                  </div>
                </div>
              );
            })}
            {active && (
              <small>
                {e.irrigating
                  ? "Next irrigation · " + next.spent + " ice before trade."
                  : "Irrigation off · Enable under Restoration works."}
              </small>
            )}
            <small>
              Other gases · {percent(1000 - e.oxygen - e.carbon)}. Water,
              fertility and biodiversity use a 0–100 scale.
            </small>
            <small>
              Meet every target for three consecutive harvests to earn +4 food
              per season and +10 RD/h. Falling below a target resets the streak
              and suspends the bonus.
            </small>
          </article>
        ) : (
          <>
            <article>
              <header>
                {ready ? "Local stock" : "After both projects"}
                <b>
                  {ready
                    ? e.built.length + "/4 built"
                    : budget.order.length + " works"}
                </b>
              </header>
              {ready && (
                <p>
                  {Math.floor(b.metal)} metal · {Math.floor(b.ice)} ice
                </p>
              )}
              <small>
                Balanced focus without irrigation · {budget.metal} metal +{" "}
                {budget.ice} ice for the full suggested plan. Optional works
                provide a buffer.
              </small>
              {message && <small role="status">{message}</small>}
            </article>
            {active && (
              <article>
                <header>
                  Ice irrigation<b>{e.irrigating ? "On" : "Off"}</b>
                </header>
                <small>
                  An alternative to a catchment. Each harvest spends up to{" "}
                  {irrigationLimit} ice to bring water to 50 before trade. Only
                  uses ice above the {iceReserve} reserve.
                </small>
                <small>
                  Last harvest · {e.spent ?? 0} ice{" "}
                  {e.irrigating ? " · Next " + next.spent + " ice" : ""}
                </small>
                <button
                  aria-pressed={!!e.irrigating}
                  onClick={() =>
                    say(
                      m.runExpedition({
                        star: "irrigate",
                        id,
                        enabled: !e.irrigating,
                      }) || "",
                    )
                  }
                >
                  {e.irrigating ? "Stop irrigation" : "Irrigate from ice"}
                </button>
              </article>
            )}
            {builds.map((k) => {
              const part = systems[k],
                built = e.built.includes(k),
                why =
                  ready && !built
                    ? starIssue(m.mission.program.frontier!, action(k))
                    : "";
              return (
                <article key={k} className={built ? "bio-built" : ""}>
                  <header>
                    {part.name}
                    <b>
                      {built
                        ? "Online"
                        : k === "basin" && e.irrigating
                          ? "Irrigated"
                          : budget.order.includes(k)
                            ? "Suggested"
                            : "Optional"}
                    </b>
                  </header>
                  <small>
                    {part.detail}
                    {k === "basin" && !active
                      ? " To irrigate with local ice instead, build a different installation first."
                      : ""}
                  </small>
                  {!built && (
                    <>
                      <p>
                        {part.metal} metal + {part.ice} ice
                      </p>
                      {ready && (
                        <button
                          className={outstanding[0] === k ? "primary" : ""}
                          disabled={!!why}
                          onClick={() => build(k)}
                        >
                          Build {part.name.toLowerCase()}
                        </button>
                      )}
                      {why && <small className="exp-issue">{why}</small>}
                    </>
                  )}
                </article>
              );
            })}
          </>
        )}
      </div>
    </section>
  );
}
