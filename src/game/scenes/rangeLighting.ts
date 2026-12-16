export const modes = ["Auto", "Day", "Dusk", "Night"] as const;
export type Lighting = (typeof modes)[number];
const key = "apogee-ui:earth-lighting";

export function readLighting(): Lighting {
  try {
    const stored = localStorage.getItem(key);
    return modes.find((mode) => mode === stored) ?? "Auto";
  } catch {
    return "Auto";
  }
}

export function rememberLighting(mode: Lighting) {
  try {
    localStorage.setItem(key, mode);
  } catch {
    /* Session only. */
  }
}

export function lighting(mode: Lighting, seconds: number) {
  const sun =
    mode === "Auto"
      ? Math.cos((seconds * Math.PI) / 240)
      : mode === "Day"
        ? 1
        : mode === "Night"
          ? -1
          : 0;
  return {
    sunset: Math.max(0, 1 - Math.abs(sun) * 2),
    night: Math.min(1, Math.max(0, 0.35 - sun * 1.25)),
  };
}
