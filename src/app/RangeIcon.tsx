// Draw on an integer grid so the dock matches the terrain sprites at 1× and 2×.
const paths = {
  build:
    "M1 4h3V2h4v2h4v2h3v8H1z M3 7v2h2V7z M7 7v2h2V7z M11 7v2h2V7z M6 11v3h4v-3z",
  rocket:
    "M7 0h2v2h2v3h1v5h2v5h-2v-2H4v2H2v-5h2V5h1V2h2z M6 5v4h4V5z M6 14h4v2H6z",
  missions: "M2 2h3V1h6v1h3v13H2z M6 3v1h4V3z M4 6v2h8V6z M4 10v2h6v-2z",
  crew: "M4 1h8v1h2v2h1v7h-2v2h-2v2H5v-2H3v-2H1V4h1V2h2z M4 4v1H3v4h1v1h8V9h1V5h-1V4z M5 5h3v1H6v1H5z",
  more: "M1 6h4v4H1z M6 6h4v4H6z M11 6h4v4h-4z",
  gem: "M3 2h10v2h2v4h-2v2h-2v2H9v2H7v-2H5v-2H3V8H1V4h2z M4 4v2h8V4z M6 7v2h1v2h2V9h1V7z",
  research: "M5 1h6v2h-1v4h1v2h2v2h1v4H2v-4h1V9h2V7h1V3H5z M7 3v5H6v2h4V8H9V3z",
};
export function RangeIcon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      fill="currentColor"
      fillRule="evenodd"
    >
      <path d={paths[name]} />
    </svg>
  );
}
