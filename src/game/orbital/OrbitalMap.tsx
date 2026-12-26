import { satellite } from "../../program/fleet";
import type { Program } from "../../program/program";
import { depotRadius, stationAngle, distress, orbitTime, podRadius } from "../../sim/navigation";
import { createPortal } from "react-dom";
import { visibleDisc } from "./visibleDisc";
import { boundary, mapScale, type Camera } from "../flightCamera";
import { useLayoutEffect, useRef, type RefObject, useState, type PointerEvent } from "react";
import {
  R, MOON_ORBIT_R,
  MOON_R,
  MOON_SOI,
  bodyParams,
  clamp,
  headingVector,
  moonPosition,
  orbit,
  radius,
  type Flight,
} from "../../sim/flight";
import { Plus, Minus, LocateFixed, Globe, Lock, Radar, Moon } from "lucide-react";

type MapFocus = "body" | "ship" | "moon";

export function OrbitalMap({
  s, program,
  trackingLevel = 1,
  onRescue, onNavigate, onApsis, onOpenFlight, entry, camera, toolbar,
}: {
  s: Flight;
  program: Program;
  trackingLevel?: number;
  toolbar: HTMLElement | null;
  onRescue: () => void;
  onNavigate: () => void;
  onApsis: (target:"Ap"|"Pe")=>void;
  onOpenFlight: () => void;
  entry: number | null;
  camera: RefObject<Camera | null>;
}) {
  const [zoom, Z] = useState(() => entry ? mapScale(window.innerWidth,window.innerHeight,bodyParams(s.body).R,entry) : 1);
  const [pan, P] = useState<[number, number]>([0, 0]);
  const [focus, setFocus] = useState<MapFocus>(entry ? "ship" : "body");
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight });

  const D = Math.min(size.w * 0.32, size.h * 0.29);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const zoomRef = useRef(zoom);
  const panRef = useRef(pan);
  const focusRef = useRef(focus);
  const openFlightRef = useRef(onOpenFlight);
  zoomRef.current = zoom;
  panRef.current = pan;
  focusRef.current = focus;
  openFlightRef.current = onOpenFlight;

  const bp = bodyParams(s.body);
  const isMoon = s.body === "moon";
  const moonPos = moonPosition(s.t);

  // Auto-frame cleanly whenever SOI changes between Earth and Moon
  const lastBody = useRef(isMoon);
  useLayoutEffect(() => {
    if (lastBody.current === isMoon) return;
    lastBody.current = isMoon;
    setFocus("body");
    P([0, 0]);
    Z(isMoon ? 0.85 : 1);
  }, [isMoon]);

  function zoomAround(factor: number, anchorX: number, anchorY: number) {
    const curZ = zoomRef.current;
    const rawNext = curZ * factor;
    const limit = mapScale(size.w,size.h,bp.R,boundary * 1.3);
    const following = focusRef.current === "ship" && Math.hypot(...panRef.current) < 24;
    if (!Number.isFinite(rawNext) || rawNext <= 0) return;
    if (rawNext >= limit && factor > 1 && following) {
      openFlightRef.current();
      return;
    }
    const nextZ = clamp(rawNext, 0.015, limit * 1.25);
    const ratio = nextZ / curZ;
    if (ratio === 1) return;
    const [px, py] = panRef.current;
    const cx0 = size.w / 2;
    const cy0 = size.h * 0.49;
    // Keep the point under (anchorX, anchorY) stationary during zoom
    const nextPx = anchorX - cx0 - (anchorX - cx0 - px) * ratio;
    const nextPy = anchorY - cy0 - (anchorY - cy0 - py) * ratio;
    zoomRef.current = nextZ;
    Z(nextZ);
    if (!following) { panRef.current = [nextPx,nextPy]; P(panRef.current); }
  }

  useLayoutEffect(() => {
    camera.current = { zoom: (factor,x = size.w/2,y = size.h*0.49) => zoomAround(factor,x,y),
      cancelDrag() { drag.current = null; },
      reset() { setFocus("body"); P([0,0]); Z(1); } };
    return () => { camera.current = null; };
  });
  useLayoutEffect(() => {
    const el = svg.current!;
    const measure = () => {
      if (el.clientWidth && el.clientHeight) setSize({ w:el.clientWidth, h:el.clientHeight });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const o = orbit(s);
  const scale = (D * zoom) / bp.R;

  const focusX =
    focus === "ship" ? s.y : focus === "moon" && !isMoon ? moonPos.y : 0;
  const focusY =
    focus === "ship" ? s.x : focus === "moon" && !isMoon ? moonPos.x : 0;

  const ox = size.w / 2 + pan[0] - focusX * scale;
  const blend = focus === "ship" ? clamp(Math.log(zoom / mapScale(size.w,size.h,bp.R,boundary/12)) / Math.log(12),0,1) : 0;
  const angle = -Math.atan2(s.y,s.x) * blend * 180 / Math.PI;
  const anchorY = size.h * (0.49 + (s.status === "pad" ? 0.13 : 0.05)*blend);
  const oy = anchorY + pan[1] + focusY * scale;
  const point = (x: number, y: number) => [ox + y * scale, oy - x * scale];
  const renderLimit = 3 * Math.max(size.w,size.h);
  const pivotX = size.w/2 + pan[0], pivotY = anchorY + pan[1];
  const radians = angle*Math.PI/180;
  function largeDisc(x: number,y: number,r: number,fill: string) {
    const dx = x-pivotX, dy = y-pivotY;
    const path = visibleDisc(pivotX+dx*Math.cos(radians)-dy*Math.sin(radians),
      pivotY+dx*Math.sin(radians)+dy*Math.cos(radians), r,size.w,size.h);
    return path ? <path transform={`rotate(${-angle} ${pivotX} ${pivotY})`} d={path} fill={fill}/> : null;
  }
  const detailedBody = (bp.R+bp.AIR)*scale <= renderLimit;
  const pts: string[] = [];
  let previousVisible = false;

  if (Math.abs(o.h) > 1 && o.p > 0) {
    const cut = o.e > 1e-12 ? (o.p / bp.R - 1) / o.e : 2;
    const start = cut >= 1 ? 0 : Math.acos(clamp(cut, -1, 1));
    const end = 2 * Math.PI - start;
    for (let i = 0; i <= 480; i++) {
      const f = start + ((end - start) * i) / 480;
      const den = 1 + o.e * Math.cos(f);
      const r = o.p / den;
      if (den <= 0 || r > 250 * bp.R) {
        previousVisible = false;
        continue;
      }
      const [x, y] = point(r * Math.cos(f + o.arg), r * Math.sin(f + o.arg));
      pts.push(
        (previousVisible ? "L" : "M") + x.toFixed(2) + " " + y.toFixed(2),
      );
      previousVisible = true;
    }
  } else if (s.status === "flying" && Number.isFinite(o.ap)) {
    const k = (bp.R + o.ap) / radius(s);
    pts.push(
      "M" + point(s.x, s.y).join(" ") + "L" + point(s.x * k, s.y * k).join(" "),
    );
  }

  const [cx, cy] = point(s.x, s.y);
  const station = stationAngle(orbitTime(s));
  const fleet=program.fleet;
  const [kx,ky] = point(depotRadius*Math.cos(station),depotRadius*Math.sin(station));
  function startDrag(e: PointerEvent<SVGSVGElement>) {
    if (e.button !== 0) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function moveDrag(e: PointerEvent<SVGSVGElement>) {
    const pointer = drag.current;
    if (pointer?.id !== e.pointerId) return;
    const dx = e.clientX - pointer.x;
    const dy = e.clientY - pointer.y;
    if (!pointer.moved && Math.hypot(dx, dy) < 3) return;
    pointer.moved = true;
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    const units = 1 / (e.currentTarget.getScreenCTM()?.a || 1);
    P(cur => [cur[0] + dx * units, cur[1] + dy * units]);
  }

  function cancelDrag(e: PointerEvent<SVGSVGElement>) {
    if (drag.current?.id === e.pointerId) drag.current = null;
  }

  function endDrag(e: PointerEvent<SVGSVGElement>) {
    const pointer = drag.current;
    if (pointer?.id !== e.pointerId) return;
    cancelDrag(e);
    const matrix = e.currentTarget.getScreenCTM();
    if (pointer.moved || !matrix) return;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
    const dx=pt.x-pivotX,dy=pt.y-pivotY;
    const localX=pivotX+dx*Math.cos(radians)+dy*Math.sin(radians);
    const localY=pivotY-dx*Math.sin(radians)+dy*Math.cos(radians);
    if(s.status==="flying") {
      for (const a of ["Ap","Pe"] as const) {
        const distance=a==="Ap"?-(bp.R+o.ap):bp.R+o.pe;
        if(a==="Pe" && o.pe<0) continue;
        const [mx,my]=point(distance*Math.cos(o.arg),distance*Math.sin(o.arg));
        if(Math.hypot(localX-mx,localY-my)<18){onApsis(a);return;}
      }
    }
    if (Math.hypot(localX - cx, localY - cy) < 22) {
      setFocus("ship");
      P([0, 0]);
    }
  }

  const marker = (name: string, x: number, y: number) => {
    const [px, py] = point(x, y);
    if (!Number.isFinite(px + py)) return null;
    return (
      <g transform={`translate(${px} ${py})`}>
        <circle r="6" fill="#122437" stroke={name==="Ap"?"#ffcd67":"#64e0cb"} strokeWidth="2"/>
        <circle r="2" fill="#f1ffff" />
        <text
          x={name === "Ap" ? 8 : -8}
          y={name === "Ap" ? -7 : 13}
          textAnchor={name === "Ap" ? "start" : "end"}
        >
          {name} {Math.round((name==="Ap"?o.ap:o.pe)/1000)} km
        </text>
      </g>
    );
  };

  const hasManeuverSlot = trackingLevel >= 2;
  const focusLabel =
    focus === "ship"
      ? s.vehicleName || "Craft"
      : focus === "moon" || isMoon
        ? "Moon"
        : "Earth";

  return (
    <div className="orbital">
      <svg
        ref={svg}
        viewBox={`0 0 ${size.w} ${size.h}`}
        aria-label="Live orbital map"
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={cancelDrag}
        onLostPointerCapture={e => { if (e.target === e.currentTarget) cancelDrag(e); }}
      >
        <defs>
          <radialGradient id="airglow">
            <stop offset=".9" stopColor="#8df5ff" stopOpacity=".95"/>
            <stop offset=".94" stopColor="#49b1e5" stopOpacity=".48"/>
            <stop offset="1" stopColor="#28699e" stopOpacity=".08"/>
          </radialGradient>
          <linearGradient id="sunward" x1="0" x2=".75" y1="0" y2=".55">
            <stop stopColor="#fff6da"/>
            <stop offset=".48" stopColor="#b6efff" stopOpacity=".4"/>
            <stop offset=".85" stopColor="#9bd6ff" stopOpacity="0"/>
          </linearGradient>
          <radialGradient id="world" cx=".35" cy=".25" r=".9">
            <stop stopColor={isMoon ? "#8d96a0" : "#335e6a"} />
            <stop offset=".6" stopColor={isMoon ? "#646d77" : "#203e50"} />
            <stop offset="1" stopColor={isMoon ? "#3b424a" : "#102133"} />
          </radialGradient>
          <linearGradient id="twilight" x1="0" x2="1" y1="0" y2=".4">
            <stop offset=".35" stopColor="#051326" stopOpacity="0"/><stop offset=".67" stopColor="#071323" stopOpacity=".25"/><stop offset="1" stopColor="#01091c" stopOpacity=".91"/>
          </linearGradient>
          <pattern
            id="grid"
            width="22"
            height="22"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M22 0H0V22"
              fill="none"
              stroke="#293a47"
              strokeWidth=".45"
            />
          </pattern>
          {detailedBody && <clipPath id="earth">
            <circle cx={ox} cy={oy} r={D * zoom} />
          </clipPath>}
        </defs>
        <rect
          width={size.w}
          height={size.h}
          fill="url(#grid)"
        />
        <g pointerEvents="none" transform={`rotate(${angle} ${size.w/2+pan[0]} ${anchorY+pan[1]})`}>
        {!detailedBody && <>
          {!isMoon && largeDisc(ox,oy,(bp.R+bp.AIR)*scale,"#406777")}
          {largeDisc(ox,oy,bp.R*scale,isMoon ? "#646d77" : "#203e50")}
        </>}
        {detailedBody && <>
        {!isMoon && (
          <circle
            cx={ox}
            cy={oy}
            r={(bp.R + bp.AIR) * scale}
            fill="url(#airglow)"
            stroke="#315373"
            strokeWidth=".6"
          />
        )}
        <circle
          cx={ox}
          cy={oy}
          r={D * zoom}
          fill="url(#world)"
          stroke={isMoon ? "#c5ccd4" : "#6a9499"}
          strokeWidth=".8"
        />
        <g clipPath="url(#earth)">
          <g transform={`translate(${ox} ${oy}) scale(${D*zoom/100})`}>
            {isMoon? [[-31,-45,19],[38,22,28],[-65,27,14],[34,-37,9],[-20,78,12]].map(([x,y,r])=><g key={x}>
                <circle cx={x} cy={y} r={r} fill="#abb7c2"/>
                <circle cx={x-1} cy={y-2} r={r*.96} fill="#364456"/>
                <ellipse cx={x+r*.16} cy={y+r*.12} rx={r*.72} ry={r*.66} fill="#5a6776"/>
              </g>):
              <>
                <path fill="#478c81" d="M-99-48-70-76-45-78-30-66-8-65-24-41-36-37-40-17-59-14-54-2-37 3-20 14-29 38-49 61-51 81-62 60-60 33-75 19-70-3-94-22Z M5-54 24-75 71-64 99-36 82 1 70-7 54 17 36-8 23-13 40 8 20 52 8 42 0 13-13-3 1-28 21-29 17-40Z M55 44 81 34 86 64 68 72 48 58Z"/>
                <path fill="#c8edf1" opacity=".74" d="M-71-84-34-77-26-65-11-70 0-90 35-77 67-82V-112H-71Z M-59 87-23 79-3 86 30 81 58 92V108H-59Z"/>
                <path d="M-84-42Q-32-18-9-37M26-42Q58-55 84-37M-12 50Q10 42 48 53M-95 24Q-61 13-42 27" fill="none" stroke="#d7f5ff" opacity=".33" strokeWidth="5"/>
              </>}
            <circle r="100" fill="url(#twilight)"/>
            <circle r="98.5" fill="none" stroke="url(#sunward)" strokeWidth="3"/>
            <circle r="95" fill="none" stroke="url(#sunward)" strokeWidth="5" opacity=".26"/>
          </g>
        </g>
        <g
          clipPath="url(#earth)"
          opacity=".28"
          fill="none"
          stroke={isMoon ? "#d7dee6" : "#77a9ae"}
          strokeWidth=".6"
        >
          {[0.35, 0.68].map((k) => (
            <ellipse key={k} cx={ox} cy={oy} rx={D * zoom * k} ry={D * zoom} />
          ))}
          {[-0.72, -0.38, 0, 0.38, 0.72].map((k) => (
            <path
              key={k}
              d={`M${ox - D * zoom} ${oy + k * D * zoom}q${D * zoom} ${20 * zoom} ${2 * D * zoom} 0`}
            />
          ))}
        </g>
        </>}
        {zoom < 3 && focus === "body" && (
          <text x={ox} y={oy + 4} textAnchor="middle" className="earth-label">
            {isMoon ? "MOON" : "EARTH"}
          </text>
        )}
        {isMoon && (() => {
          const [ex,ey] = point(-moonPos.x,-moonPos.y);
          if (R*scale > renderLimit) return largeDisc(ex,ey,R*scale,"#335e6a");
          return <g><circle cx={ex} cy={ey} r={Math.max(4,R*scale)} fill="#335e6a" />
            <text x={ex+R*scale+5} y={ey}>EARTH</text></g>;
        })()}
        {!isMoon && (() => {
          const [mx, my] = point(moonPos.x, moonPos.y);
          return (
            <g>
              {MOON_ORBIT_R*scale <= renderLimit && <circle
                cx={ox}
                cy={oy}
                r={MOON_ORBIT_R * scale}
                fill="none"
                stroke="#8ea3b044"
                strokeDasharray="4 4"
              />}
              {MOON_SOI*scale <= renderLimit ? <circle
                cx={mx}
                cy={my}
                r={MOON_SOI * scale}
                fill="#a79cf514"
                stroke="#a79cf588"
                strokeDasharray="3 3"
              /> : largeDisc(mx,my,MOON_SOI*scale,"#a79cf514")}
              {MOON_R*scale <= renderLimit ? <circle
                cx={mx}
                cy={my}
                r={Math.max(3.5, MOON_R * scale)}
                fill="#bfc6ce"
                stroke="#f6f1e3"
                strokeWidth="0.9"
              /> : largeDisc(mx,my,MOON_R*scale,"#bfc6ce")}
              <text x={mx + Math.max(6, MOON_R * scale + 4)} y={my + 3}>
                MOON
              </text>
            </g>
          );
        })()}
        {!isMoon && fleet && fleet.sats.map((_,i)=>{
          const {angle:a,r,left}=satellite(fleet,i);
          if(r*scale>renderLimit) return null;
          const [x,y]=point(r*Math.cos(a),r*Math.sin(a));
          return <g key={i} pointerEvents="none">
            <circle cx={ox} cy={oy} r={r*scale} fill="none" stroke="#97abec" strokeWidth=".7" opacity=".38" strokeDasharray="2 6"/>
            <g transform={`translate(${x} ${y}) rotate(${-angle})`}>
              <title>Survey {i+1} · {left?"Mapping":"Online"}</title>
              <path d="M-9-3h6v6h-6zM3-3h6v6H3z" fill="#87baff"/><rect x="-2" y="-4" width="4" height="8" fill="#fff1c6"/>
              <text y="-10" textAnchor="middle">S{i+1}</text>
            </g>
          </g>;
        })}
        {!isMoon && program.paid && distress(program) && podRadius*scale<=renderLimit && (()=>{
          const theta=stationAngle(orbitTime(s),true);
          const [px,py]=point(podRadius*Math.cos(theta),podRadius*Math.sin(theta));
          return <g transform={`translate(${px} ${py}) rotate(${-angle})`} style={{cursor:"pointer"}}
            onPointerDown={e=>e.stopPropagation()} onClick={onRescue}>
            <title>Intercept distress pod</title>
            <circle r="12" stroke="#ff986b" fill="#421e2c"/><path d="M-5 0H5M0-5V5" stroke="#ffb68a" strokeWidth="3"/>
            <text y="-17" textAnchor="middle">SOS</text>
          </g>;
        })()}
        {!isMoon && depotRadius*scale <= renderLimit && <g>
          <circle cx={ox} cy={oy} r={depotRadius*scale} stroke="#fcc577" opacity=".45" strokeDasharray="3 6" fill="none"/>
          <g transform={`translate(${kx} ${ky}) rotate(${-angle})`} style={{cursor:"pointer"}}
            onPointerDown={e=>e.stopPropagation()} onClick={onNavigate}>
            <title>Kepler fuel depot · 90 km</title>
            <circle r="17" fill="#081326" opacity=".8"/>
            <path fill="#639fff" stroke="#aedbff" d="M-12-4h7v8h-7zM5-4h7v8H5z"/>
            <path fill="#ffc06b" d="M-3-7h6v14h-6zM-6-1H6v2H-6z"/>
            {fleet?.ships.map((ship,i)=><path key={ship.id} transform={`translate(${i*8-8} -14)`} d="M-2 4V-3L0-6 2-3V4Z" fill="#f4e8c7"/>)}
            <text textAnchor="middle" y="26">{fleet?"MERIDIAN":"KEPLER"}</text>
          </g>
        </g>}
        <path
          opacity={1 - blend * 0.8}
          d={pts.join(" ")}
          fill="none"
          stroke="#7af4e3"
          strokeWidth="1.6"
        />
        {s.status === "flying" &&
          Number.isFinite(o.ap) &&
          marker(
            "Ap",
            -(bp.R + o.ap) * Math.cos(o.arg),
            -(bp.R + o.ap) * Math.sin(o.arg),
          )}
        {o.pe >= 0 &&
          marker(
            "Pe",
            (bp.R + o.pe) * Math.cos(o.arg),
            (bp.R + o.pe) * Math.sin(o.arg),
          )}
        {(s.debris ?? []).map((d, idx) => {
          const [dx, dy] = point(d.x, d.y);
          return (
            <circle
              key={idx}
              cx={dx}
              cy={dy}
              r="2.4"
              fill="#9eb9c2"
              opacity="0.75"
            />
          );
        })}
        <g transform={`translate(${cx} ${cy})`}>
          <circle r="12" fill="#ffc287" opacity=".15"/>
          <circle r="7" fill="#1e2732" stroke="#f3b67f" />
          <path
            d="M0 -5 L3.4 3 L0 2 L-3.4 3Z"
            fill="#ffc287"
            transform={`rotate(${((headingVector(s).angle * 180) / Math.PI).toFixed(2)})`}
          />
        </g>
        </g>
      </svg>

      {toolbar && createPortal(<>
      <button className="map-nav" onClick={onNavigate} aria-label="Orbital operations"><Radar size={17}/>Plan</button>
      <div className="map-readouts">
      <span className="map-selection">{focusLabel} · {zoom.toFixed(1)}×</span>
      <div
        className={"tracking-slot" + (hasManeuverSlot ? " unlocked" : "")}
        title={hasManeuverSlot ? "Sphere of influence tracking active" : "Tracking Station level 2 required"}
        aria-label="Tracking Station status"
      >
        {hasManeuverSlot ? <Radar size={12} /> : <Lock size={12} />}
        <span>
          {hasManeuverSlot ? "SOI tracking" : "Tracking Lv 2"}
        </span>
      </div>

      </div>
      <div className="map-tools" role="group" aria-label="Map camera">
        <button
          className="map-zoom-btn"
          aria-label="Zoom in"
          onClick={() => zoomAround(1.6, size.w / 2, size.h * 0.49)}
        >
          <Plus />
        </button>
        <button
          className="map-zoom-btn"
          aria-label="Zoom out"
          onClick={() => zoomAround(1 / 1.6, size.w / 2, size.h * 0.49)}
        >
          <Minus />
        </button>
        <button
          className={focus === "ship" ? "selected" : ""}
          title="Focus craft"
          aria-label="Focus craft"
          onClick={() => {
            setFocus("ship");
            P([0, 0]);
            Z(isMoon ? 4 : 8);
          }}
        >
          <LocateFixed />
        </button>
        <button
          className={focus === "body" ? "selected" : ""}
          title={isMoon ? "Fit Moon" : "Fit Earth"}
          aria-label={isMoon ? "Fit Moon" : "Fit Earth"}
          onClick={() => {
            setFocus("body");
            P([0, 0]);
            Z(isMoon ? 0.85 : 1);
          }}
        >
          <Globe />
        </button>
        {!isMoon && (
          <button
            className={focus === "moon" ? "selected" : ""}
            title="Focus Moon"
            aria-label="Focus Moon"
            onClick={() => {
              setFocus("moon");
              P([0, 0]);
              Z(0.42);
            }}
          >
            <Moon />
          </button>
        )}
      </div>
      </>, toolbar)}
    </div>
  );
}
