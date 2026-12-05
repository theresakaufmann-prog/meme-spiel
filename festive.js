// ============================================================
//  FESTLICHES: Girlanden und "Happy Birthday"-Banner
//  Ein-/Ausschalten über CONFIG.festive, Texte über festiveTitle, hostName, age
// ============================================================
import { CONFIG } from "./config.js";

export const FESTIVE_COLORS = ["#FF6FA8", "#FFD23F", "#3DDC97", "#4CC9F0", "#B388EB", "#FF9F43"];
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
    s += `<path d="M${x0} 8 Q${x0 + SW / 2} ${8 + sag * 2} ${x1} 8" fill="none" stroke="#141414" stroke-width="2"/>`;
    for (let i = 0; i < flagsPerSwag; i++) {
      const t = (i + 0.5) / flagsPerSwag;
      // Punkt und Steigung auf der Kurve
      const x = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * (x0 + SW / 2) + t * t * x1;
      const y = (1 - t) * (1 - t) * 8 + 2 * (1 - t) * t * (8 + sag * 2) + t * t * 8;
      const dy = 2 * (1 - t) * (sag * 2) + 2 * t * (-sag * 2);
      const ang = (Math.atan2(dy, SW) * 180) / Math.PI;
      const c = COLORS[k++ % COLORS.length];
      s += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${ang.toFixed(1)})">
        <path class="flag" style="animation-delay:-${((k * 0.37) % 3).toFixed(2)}s" d="M-24 0 L24 0 L0 46 Z" fill="${c}" stroke="#141414" stroke-width="1.5" stroke-linejoin="round"/></g>`;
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
      ${age ? `<span class="age" aria-label="${esc(age)}">${[...age].map((d, i) => `<b style="--c:${COLORS[(i * 2) % COLORS.length]};--d:${i * 0.15}s">${esc(d)}</b>`).join("")}</span>` : ""}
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
