export type Tile = { x: number; y: number };

export function project(x: number, y: number): Tile {
  return { x: (x - y) * 32, y: (x + y) * 16 };
}

/** Input and projection shared by the Earth and Moon maps. Coordinates are in art pixels. */
export function isometricViewport(
  el: HTMLElement,
  onTap: (tile: Tile, art: Tile, scale: number) => void,
  onResize: (width: number, height: number) => void,
  onChange?: () => void,
  portraitZoom = 1,
) {
  let width = el.clientWidth, height = el.clientHeight;
  let scale = 1, panX = 0, panY = 0, span = 0;
  let moved = false, startX = 0, startY = 0;
  const points = new Map<number, Tile>();
  const size = () => Math.min(width / 455 * (height > width ? portraitZoom : 1), height / 340, 2.35) * scale;
  let offset = { x: 0, y: 0 };
  const setOffset = (x: number, y: number) => { offset = {x, y}; };
  const origin = () => ({ x: width / 2 + panX + offset.x, y: height * 0.49 + panY + offset.y - 112 * size() });
  const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

  function shift(dx: number, dy: number) {
    panX = clamp(panX + dx, -200 * size(), 200 * size());
    panY = clamp(panY + dy, -135 * size(), 135 * size());
    onChange?.();
  }
  function zoomBy(factor: number) {
    scale = clamp(scale * factor, 0.65, 2.5);
    shift(0, 0);
  }
  function reset() {
    scale = 1;
    panX = 0;
    panY = 0;
    onChange?.();
  }
  function down(e: PointerEvent) {
    if (e.button !== 0) return;
    el.setPointerCapture(e.pointerId);
    points.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (points.size === 1) {
      moved = false;
      startX = e.clientX;
      startY = e.clientY;
    } else {
      moved = true;
      span = 0;
    }
  }
  function move(e: PointerEvent) {
    const old = points.get(e.pointerId);
    if (!old) return;
    points.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (points.size >= 2) {
      const [a, b] = points.values();
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (span > 0 && distance > 0) zoomBy(distance / span);
      span = distance;
      return;
    }
    if (Math.hypot(e.clientX - startX, e.clientY - startY) > 5) moved = true;
    if (moved) shift(e.clientX - old.x, e.clientY - old.y);
  }
  function end(e: PointerEvent) {
    if (!points.has(e.pointerId)) return;
    if (e.type === "pointerup" && !moved && points.size === 1 && size() > 0) {
      const rect = el.getBoundingClientRect(), o = origin(), z = size();
      const art = { x: (e.clientX - rect.left - o.x) / z, y: (e.clientY - rect.top - o.y) / z };
      onTap({
        x: Math.round((art.x / 32 + art.y / 16) / 2),
        y: Math.round((art.y / 16 - art.x / 32) / 2),
      }, art, z);
    }
    points.delete(e.pointerId);
    span = 0;
  }
  function wheel(e: WheelEvent) {
    e.preventDefault();
    zoomBy(Math.exp(-e.deltaY * 0.0015));
  }

  const observer = new ResizeObserver(() => {
    width = el.clientWidth;
    height = el.clientHeight;
    onResize(width, height);
    onChange?.();
  });
  observer.observe(el);
  el.addEventListener("pointerdown", down);
  el.addEventListener("pointermove", move);
  el.addEventListener("pointerup", end);
  el.addEventListener("pointercancel", end);
  el.addEventListener("lostpointercapture", end);
  el.addEventListener("wheel", wheel, { passive: false });

  function destroy() {
    observer.disconnect();
    el.removeEventListener("pointerdown", down);
    el.removeEventListener("pointermove", move);
    el.removeEventListener("pointerup", end);
    el.removeEventListener("pointercancel", end);
    el.removeEventListener("lostpointercapture", end);
    el.removeEventListener("wheel", wheel);
  }

  return { size, setOffset, origin, zoomBy, reset, destroy };
}
