// ============================================================
//  FESTLICHES: Girlanden und "Happy Birthday"-Banner
//  Ein-/Ausschalten über CONFIG.festive, Texte über festiveTitle, hostName, age
// ============================================================
import { CONFIG } from "./config.js?v=202612052115";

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
export function howtoSteps({ rounds, time, source, wifi = false }) {
  const n = esc(CONFIG.hostName);
  const points = CONFIG.votes.map((v) => `${v.emoji} ${v.points}`).join(" · ");
  const hostFotos = source === "any"
    ? { icon: "🖼️", title: "Die Fotos", text: `Bringt die Spielleitung mit, oder ihr ladet selbst 1 bis ${CONFIG.maxUploadsPerPlayer} Fotos hoch.` }
    : { icon: "🖼️", title: "Die Fotos", text: "Hat die Spielleitung schon ausgesucht. Lasst euch überraschen!" };
  const write = { icon: "✍️", title: "Meme schreiben", text: `${time} Sekunden pro Bild, bis alle ${CONFIG.candles} Kerzen aus sind.` };
  const finale = { icon: "🏆", title: "Siegerehrung", text: `Nach jedem Bild gibt es eine Rangliste, nach dem letzten Bild die grosse Siegerehrung.` };
  if (CONFIG.groups) {
    return [
      { icon: "👯", title: "Gruppe bilden", text: `Bildet Gruppen danach, woher ihr ${n} kennt: Familie, Fussball, Studium, Arbeit …` },
      { icon: "📱", title: "Einer scannt", text: wifi
        ? `Eine Person pro Gruppe scannt zuerst den WLAN-Code, wartet auf den Spiel-Code und scannt ihn, gibt euren Gruppennamen ein und wählt, woher ihr ${n} kennt.`
        : `Eine Person pro Gruppe scannt den QR-Code, gibt euren Gruppennamen ein und wählt, woher ihr ${n} kennt.` },
      source === "players"
        ? { icon: "📸", title: "Fotos hochladen", text: `Ladet 1 bis ${CONFIG.maxUploadsPerPlayer} besonders lustige Fotos aus der Vergangenheit mit ${n} hoch.` }
        : hostFotos,
      { ...write, text: write.text + " Gemeinsam überlegen!" },
      { icon: "😂", title: "Bewerten", text: `${points} Punkte. Das eigene Meme bewertet ihr nicht.` },
      finale,
    ];
  }
  return [
    { icon: "📱", title: "Mitmachen", text: `QR-Code scannen, Namen eingeben und wählen, woher du ${n} kennst.` },
    source === "players"
      ? { icon: "📸", title: "Fotos hochladen", text: `Ladet 1 bis ${CONFIG.maxUploadsPerPlayer} besonders lustige Fotos aus der Vergangenheit mit ${n} hoch.` }
      : hostFotos,
    write,
    { icon: "😂", title: "Bewerten", text: `${points} Punkte. Das eigene Meme bewertet man nicht.` },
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
