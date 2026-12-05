// ============================================================
//  FIGUR (SVG)
//  look = { skin: index, hair: style-id, hairColor: index, outfit: id }
//  Neue Outfits: in CONFIG.outfits eintragen und hier in OUTFITS zeichnen.
// ============================================================

export const SKIN_TONES = ["#FFE0CC", "#F6C9A0", "#E0A97A", "#C68642", "#8D5524", "#5A3720"];
export const HAIR_COLORS = ["#1F1A17", "#4A2E1E", "#8B5A2B", "#E8C170", "#B5462B", "#A9A9A9", "#E86FA8", "#4F7DF0"];
export const HAIR_STYLES = [
  { id: "short", label: "Kurz" },
  { id: "long", label: "Lang" },
  { id: "curly", label: "Locken" },
  { id: "bun", label: "Dutt" },
  { id: "afro", label: "Afro" },
  { id: "buzz", label: "Raspel" },
  { id: "bald", label: "Glatze" },
];

let uid = 0;

function hairBack(style, c) {
  switch (style) {
    case "long":
      return `<path d="M30 46 Q30 16 60 16 Q90 16 90 46 L92 96 Q76 104 60 100 Q44 104 28 96 Z" fill="${c}"/>`;
    case "afro":
      return `<circle cx="60" cy="40" r="38" fill="${c}"/>`;
    case "bun":
      return `<circle cx="60" cy="14" r="12" fill="${c}"/>`;
    default:
      return "";
  }
}

function hairFront(style, c) {
  switch (style) {
    case "short":
      return `<path d="M33 48 Q31 18 60 17 Q89 18 87 48 Q84 34 72 30 Q62 36 46 31 Q36 36 33 48 Z" fill="${c}"/>`;
    case "long":
      return `<path d="M33 50 Q31 18 60 17 Q89 18 87 50 Q80 30 60 30 Q40 30 33 50 Z" fill="${c}"/>`;
    case "curly": {
      let s = "";
      const pts = [[36, 40], [40, 28], [50, 21], [60, 19], [70, 21], [80, 28], [84, 40]];
      for (const [x, y] of pts) s += `<circle cx="${x}" cy="${y}" r="9" fill="${c}"/>`;
      return s;
    }
    case "bun":
      return `<path d="M34 46 Q32 20 60 19 Q88 20 86 46 Q80 30 60 29 Q40 30 34 46 Z" fill="${c}"/>`;
    case "afro":
      return `<path d="M36 44 Q40 28 60 27 Q80 28 84 44 Q72 36 60 36 Q48 36 36 44 Z" fill="${c}"/>`;
    case "buzz":
      return `<path d="M35 44 Q34 21 60 20 Q86 21 85 44 Q78 30 60 29 Q42 30 35 44 Z" fill="${c}" opacity="0.55"/>`;
    default:
      return "";
  }
}

const TORSO = "M22 142 L22 108 Q22 84 46 81 L74 81 Q98 84 98 108 L98 142 Z";

// Jedes Outfit: body (über dem Torso), head (Accessoires auf dem Kopf), face (z.B. Brille)
const OUTFITS = {
  familie: {
    color: "#F2998A",
    body: () => `<path d="M60 124 C48 114 44 106 50 101 C54 98 58 100 60 104 C62 100 66 98 70 101 C76 106 72 114 60 124 Z" fill="#fff"/>
      <path d="M46 81 Q60 92 74 81" fill="none" stroke="#D9707F" stroke-width="3"/>`,
  },
  fussball: {
    color: "#8FA9E8",
    body: (id) => `<clipPath id="t${id}"><path d="${TORSO}"/></clipPath>
      <g clip-path="url(#t${id})" fill="#fff" opacity="0.9"><rect x="38" y="80" width="8" height="70"/><rect x="74" y="80" width="8" height="70"/></g>
      <text x="60" y="124" text-anchor="middle" font-family="Arial Black, Arial" font-weight="900" font-size="22" fill="#FDF3E1" stroke="#4A443E" stroke-width="1">30</text>
      <path d="M48 81 L60 92 L72 81" fill="none" stroke="#FDF3E1" stroke-width="3"/>`,
  },
  studium: {
    color: "#A7AFB8",
    body: () => `<path d="M40 82 Q60 104 80 82" fill="#8E97A1"/>
      <line x1="54" y1="96" x2="53" y2="114" stroke="#fff" stroke-width="2"/><line x1="66" y1="96" x2="67" y2="114" stroke="#fff" stroke-width="2"/>
      <rect x="64" y="118" width="24" height="18" rx="2" fill="#F2998A" transform="rotate(-8 76 127)"/><rect x="66" y="120" width="2" height="15" fill="#fff" transform="rotate(-8 76 127)"/>`,
    face: () => `<g fill="none" stroke="#111" stroke-width="2.2"><circle cx="49" cy="49" r="7"/><circle cx="71" cy="49" r="7"/><line x1="56" y1="49" x2="64" y2="49"/></g>`,
    head: () => `<polygon points="60,6 92,18 60,30 28,18" fill="#111"/><rect x="46" y="20" width="28" height="10" fill="#111"/><line x1="88" y1="18" x2="90" y2="34" stroke="#F6DC8C" stroke-width="2"/><circle cx="90" cy="35" r="2.5" fill="#F6DC8C"/>`,
  },
  arbeit: {
    color: "#F8FAFC",
    body: () => `<path d="M48 81 L60 96 L72 81 L74 81 L66 100 L60 96 L54 100 L46 81 Z" fill="#E2E8F0" stroke="#CBD5E1"/>
      <path d="M57 96 L63 96 L65 128 L60 134 L55 128 Z" fill="#8FA9E8"/>
      <path d="${TORSO}" fill="none" stroke="#CBD5E1" stroke-width="1.5"/>`,
  },
  party: {
    color: "#F6B994",
    body: () => `<g fill="#FDF3E1"><circle cx="38" cy="104" r="5"/><circle cx="80" cy="98" r="5"/><circle cx="52" cy="128" r="5"/><circle cx="84" cy="128" r="4"/><circle cx="66" cy="112" r="4"/></g>
      <g fill="#8CCBA0"><ellipse cx="44" cy="114" rx="5" ry="2.5" transform="rotate(30 44 114)"/><ellipse cx="74" cy="122" rx="5" ry="2.5" transform="rotate(-30 74 122)"/></g>
      <path d="M48 81 L60 94 L72 81" fill="none" stroke="#E0956B" stroke-width="3"/>`,
    head: () => `<polygon points="60,-2 74,24 46,24" fill="#C6B4E6"/><g fill="#FDF3E1"><circle cx="60" cy="10" r="2.5"/><circle cx="55" cy="19" r="2.5"/><circle cx="66" cy="18" r="2.5"/></g><circle cx="60" cy="-3" r="4.5" fill="#F4A6B8"/>`,
  },
  nachbar: {
    color: "#A9DDB8",
    body: (id) => `<clipPath id="t${id}"><path d="${TORSO}"/></clipPath>
      <g clip-path="url(#t${id})" stroke="#6FAF86" stroke-width="3" opacity="0.6"><line x1="0" y1="100" x2="120" y2="100"/><line x1="0" y1="120" x2="120" y2="120"/><line x1="40" y1="80" x2="40" y2="150"/><line x1="80" y1="80" x2="80" y2="150"/></g>
      <path d="M48 81 L60 92 L72 81" fill="none" stroke="#6FAF86" stroke-width="3"/>`,
  },
  kindheit: {
    color: "#F6DC8C",
    body: () => `<path d="M34 142 L34 112 L86 112 L86 142 Z" fill="#A9BEF0"/><rect x="38" y="84" width="7" height="30" fill="#A9BEF0"/><rect x="75" y="84" width="7" height="30" fill="#A9BEF0"/>
      <circle cx="41" cy="112" r="3" fill="#FDF3E1"/><circle cx="79" cy="112" r="3" fill="#FDF3E1"/>
      <g transform="translate(60 128)"><circle cx="-5" cy="-7" r="3" fill="#C9A27E"/><circle cx="5" cy="-7" r="3" fill="#C9A27E"/><circle r="7" fill="#D9B48F"/></g>`,
  },
  sonst: {
    color: "#C6B4E6",
    body: () => `<polygon points="60,98 64,108 75,108 66,115 69,126 60,119 51,126 54,115 45,108 56,108" fill="#FDF3E1"/>`,
  },
};

export function avatarSVG(look = {}, size = 120) {
  const id = ++uid;
  const skin = SKIN_TONES[look.skin ?? 2] || SKIN_TONES[2];
  const hc = HAIR_COLORS[look.hairColor ?? 1] || HAIR_COLORS[1];
  const style = look.hair || "short";
  const o = OUTFITS[look.outfit] || { color: "#94A3B8" };
  const shade = "rgba(0,0,0,0.08)";
  return `<svg class="avatar" viewBox="0 -8 120 150" width="${size}" height="${size * 1.25}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    ${hairBack(style, hc)}
    <path d="${TORSO}" fill="${o.color}"/>
    ${o.body ? o.body(id) : ""}
    <rect x="53" y="68" width="14" height="14" fill="${skin}"/>
    <rect x="53" y="76" width="14" height="5" fill="${shade}"/>
    <circle cx="33" cy="52" r="5" fill="${skin}"/><circle cx="87" cy="52" r="5" fill="${skin}"/>
    <ellipse cx="60" cy="48" rx="27" ry="29" fill="${skin}"/>
    <circle cx="49" cy="50" r="3.2" fill="#1F1A17"/><circle cx="71" cy="50" r="3.2" fill="#1F1A17"/>
    <circle cx="50" cy="49" r="1" fill="#fff"/><circle cx="72" cy="49" r="1" fill="#fff"/>
    <path d="M48 42 Q50 40 53 41" stroke="#1F1A17" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    <path d="M67 41 Q70 40 72 42" stroke="#1F1A17" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    <circle cx="42" cy="59" r="4" fill="#F87171" opacity="0.3"/><circle cx="78" cy="59" r="4" fill="#F87171" opacity="0.3"/>
    <path d="M50 61 Q60 71 70 61 Q60 66 50 61 Z" fill="#7F1D1D" stroke="#7F1D1D" stroke-width="1.5" stroke-linejoin="round"/>
    ${hairFront(style, hc)}
    ${o.face ? o.face(id) : ""}
    ${o.head ? o.head(id) : ""}
  </svg>`;
}
