import { Music2 } from "lucide-react";
import { usePreferences,changePreference } from "./sound";

// The title floats over open water on the first visit. It never captures map input.
export function RangeTitle(){
  return <div className="range-title" aria-label="Apogee Flight Program" role="img">
    <svg viewBox="0 0 340 116" aria-hidden="true">
      <defs>
        <linearGradient id="apogee-metal" x2="0" y2="1">
          <stop stopColor="#fff9da"/><stop offset=".55" stopColor="#fdf4de"/>
          <stop offset=".56" stopColor="#acddec"/><stop offset="1" stopColor="#81c2df"/>
        </linearGradient>
        <path id="apogee-mark" fillRule="evenodd" d="M12 72V36H18V30H24V24H49V30H55V36H61V72H49V55H24V72ZM24 45H49V36H43V34H30V36H24Z
          M69 72V24H107V30H113V50H107V56H81V72ZM81 46H101V34H81Z
          M127 72V66H121V30H127V24H163V30H169V66H163V72ZM133 62H157V34H133Z
          M183 72V66H177V30H183V24H225V34H189V62H213V54H202V44H225V72Z
          M234 72V24H276V34H246V43H271V53H246V62H276V72Z
          M285 72V24H327V34H297V43H322V53H297V62H327V72Z"/>
      </defs>
      <g transform="translate(5 10) skewX(-6)" shapeRendering="crispEdges">
        <use href="#apogee-mark" stroke="#062139" strokeWidth="7" transform="translate(0 4)"/>
        <use href="#apogee-mark" fill="url(#apogee-metal)" stroke="#0d2d45" strokeWidth="3" paintOrder="stroke"/>
      </g>
      <path d="M45 25Q116 -3 246 15" fill="none" stroke="#99dfed" strokeWidth="2"/>
      <g className="title-orbiter" fill="#ffbc51">
        <path d="M229 7L264 17 228 22 239 15Z" stroke="#102c46" strokeWidth="2"/>
        <path d="M214 12h14v3h-14zM202 12h6v3h-6z" fill="#ffefb7"/>
      </g>
      <path d="M11 101H63M275 101H327" stroke="#85ddea" strokeWidth="2"/>
      <text x="172" y="106" fill="#f8e4ae" fontSize="14" letterSpacing="4" textAnchor="middle" fontFamily="var(--mono)">FLIGHT PROGRAM</text>
    </svg>
  </div>
}

export function MusicSwitch(){
  const {music}=usePreferences();
  return <button type="button" className="music-shortcut" aria-label={music?"Mute music":"Play music"}
    aria-pressed={music} title={music?"Mute music":"Play music"} onClick={()=>changePreference("music",!music)}>
    <Music2 size={17}/>
  </button>;
}
