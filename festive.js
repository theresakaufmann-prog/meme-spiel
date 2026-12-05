// ============================================================
//  FESTLICHES: Girlanden und "Happy Birthday"-Banner
//  Ein-/Ausschalten über CONFIG.festive, Texte über festiveTitle, hostName, age
// ============================================================
import { CONFIG } from "./config.js";

// Farben im Stil "Light Spring": Koralle, Butter, Mint, Aqua, Flieder, Pfirsich, Rosé, Hellblau
export const FESTIVE_COLORS = ["#F2998A", "#F6DC8C", "#A9DDB8", "#93D3D1", "#C6B4E6", "#F6B994", "#F4A6B8", "#A9BEF0"];
const COLORS = FESTIVE_COLORS;

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

// Wimpelgirlande aus mehreren Bögen
export function garlandSVG(flagsPerSwag = 9, { swags = 2, sag = 46, height = 110 } = {}) {
  const SW = 600, W = SW * swags;
  let s = "";
  let k = 0;
  for (let sw = 0; sw < swags; sw++) {
    const x0 = sw * SW, x1 = x0 + SW;
    s += `<path d="M${x0} 8 Q${x0 + SW / 2} ${8 + sag * 2} ${x1} 8" fill="none" stroke="#8A8178" stroke-width="1.6"/>`;
    for (let i = 0; i < flagsPerSwag; i++) {
      const t = (i + 0.5) / flagsPerSwag;
      // Punkt und Steigung auf der Kurve
      const x = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * (x0 + SW / 2) + t * t * x1;
      const y = (1 - t) * (1 - t) * 8 + 2 * (1 - t) * t * (8 + sag * 2) + t * t * 8;
      const dy = 2 * (1 - t) * (sag * 2) + 2 * t * (-sag * 2);
      const ang = (Math.atan2(dy, SW) * 180) / Math.PI;
      const c = COLORS[k++ % COLORS.length];
      s += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${ang.toFixed(1)})">
        <path class="flag" style="animation-delay:-${((k * 0.37) % 3).toFixed(2)}s" d="M-24 0 L24 0 L0 46 Z" fill="${c}" stroke="#5E5750" stroke-width="1.1" stroke-linejoin="round"/></g>`;
    }
  }
  return `<svg class="garland" viewBox="0 0 ${W} ${height}" preserveAspectRatio="xMidYMin meet" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${s}</svg>`;
}

// Grosses Banner: Girlande + Happy Birthday + Alter + Name
export function bannerHTML({ compact = false, garland = true } = {}) {
  if (!CONFIG.festive) return "";
  const age = String(CONFIG.age || "").trim();
  return `<div class="festive ${compact ? "compact" : ""}">
    ${garland ? garlandSVG(compact ? 6 : 9) : ""}
    <div class="festive-title">
      <span class="fh">${esc(CONFIG.festiveTitle)}</span>
      <span class="fname">${esc(CONFIG.hostName)}</span>
      ${age ? `<span class="age" aria-label="${esc(age)}">${[...age].map((d, i) => `<b style="--c:${COLORS[(i * 3) % COLORS.length]};--d:${i * 0.15}s">${esc(d)}</b>`).join("")}</span>` : ""}
    </div>
  </div>`;
}

// Nur die Girlande (z.B. auf dem Handy)
export function garlandHTML() {
  return CONFIG.festive ? `<div class="festive-strip">${garlandSVG(6)}</div>` : "";
}

// Schmale Girlande quer über den grossen Bildschirm (alle Phasen ausser Lobby)
export function garlandStrip() {
  return garlandSVG(8, { swags: 5, sag: 16, height: 84 });
}

// Kurzanleitung "So geht's". settings = { rounds, time, source }
export function howtoSteps({ rounds, time, source }) {
  const r = rounds === 1 ? "einer Runde" : `${rounds} Runden`;
  const n = esc(CONFIG.hostName);
  const write = { icon: "✍️", title: "Meme schreiben", text: `Pro Bild habt ihr ${time} Sekunden, bis alle ${CONFIG.candles} Kerzen aus sind. Text in einen Balken oder in Sprechblasen schreiben.` };
  const points = CONFIG.votes.map((v) => `${v.emoji} ${v.points}`).join(" · ");
  const finale = { icon: "🏆", title: "Siegerehrung", text: `Nach ${r} werden die offiziellen Meme-Sieger gekürt.` };
  if (CONFIG.groups) {
    return [
      { icon: "👯", title: "Gruppe bilden", text: `Tut euch mit den Leuten zusammen, mit denen ihr ${n} kennt. Zum Beispiel aus dem Studium? Dann seid ihr Team Studium!` },
      { icon: "📱", title: "Einer scannt", text: `Eine Person pro Gruppe scannt den QR-Code, gibt den Gruppennamen ein und zieht ${n} das passende Outfit an.` },
      source === "players"
        ? { icon: "📸", title: "Fotos hochladen", text: `Dieselbe Person lädt für die Gruppe 1 bis ${CONFIG.maxUploadsPerPlayer} Fotos hoch, gerne mit der Geschichte dazu.` }
        : { icon: "🖼️", title: "Die Fotos", text: "Die Spielleitung hat die Fotos schon ausgesucht. Lasst euch überraschen!" },
      { ...write, text: write.text.replace("Text in", "Gemeinsam überlegen, dann Text in") },
      { icon: "😂", title: "Bewerten", text: `Alle Memes erscheinen auf dem Handy: ${points} Punkte. Das eigene Meme bewertet eure Gruppe nicht.` },
      finale,
    ];
  }
  return [
    { icon: "📱", title: "Mitmachen", text: `QR-Code scannen, Namen eingeben und ${n} ein Outfit anziehen: Woher kennst du ${n}?` },
    source === "players"
      ? { icon: "📸", title: "Fotos hochladen", text: `Nach dem Start lädt jede Person 1 bis ${CONFIG.maxUploadsPerPlayer} Fotos hoch, gerne mit der Geschichte dazu.` }
      : { icon: "🖼️", title: "Die Fotos", text: "Die Spielleitung hat die Fotos schon ausgesucht. Lasst euch überraschen!" },
    write,
    { icon: "😂", title: "Bewerten", text: `Alle Memes erscheinen auf dem Handy: ${points} Punkte. Das eigene Meme bewertet man nicht.` },
    finale,
  ];
}

export function howtoHTML(settings, { compact = false } = {}) {
  if (!CONFIG.showHowto) return "";
  const steps = howtoSteps(settings);
  return `<div class="howto ${compact ? "compact" : ""}" style="--n:${steps.length}">
    <h3>So geht's</h3>
    <ol>${steps.map((st, i) => `<li style="--c:${COLORS[i % COLORS.length]}"><span class="hi">${st.icon}</span><div><b>${st.title}</b><p>${st.text}</p></div></li>`).join("")}</ol>
  </div>`;
}
