// ============================================================
//  ZWEITER BILDSCHIRM
//  Zeigt live genau dasselbe wie der Bildschirm der Spielleitung.
//  Gesteuert wird alles weiterhin dort. Aufruf: screen.html?room=CODE
// ============================================================
import { CONFIG } from "./config.js?v=202612052146";
import { createClient, keepAwake, isLocal } from "./net.js?v=202612052146";
import { fitAll } from "./meme.js?v=202612052146";
import { $, esc, el, confetti } from "./util.js?v=202612052146";
import { FESTIVE_COLORS } from "./festive.js?v=202612052146";

document.documentElement.classList.add("theme-" + (CONFIG.theme || "elegant"));
const app = $("#app");
const params = new URLSearchParams(location.search);
const room = (params.get("room") || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const imgs = {};
let started = false;

// ---- Code eingeben, falls keiner in der Adresse steht
if (!room) {
  app.className = "screen-start";
  app.innerHTML = `<main class="landing">
    <div class="eyebrow">Zweiter Bildschirm</div>
    <h1>📺 Bildschirm verbinden</h1>
    <p class="lead">Zeigt live dasselbe wie der Bildschirm der Spielleitung.<br>Den Code findest du dort oben rechts.</p>
    <form id="f" class="landing-code" style="font-size:1.2em">
      <div class="row-code"><input id="c" maxlength="6" placeholder="CODE" autocomplete="off" autocapitalize="characters" autofocus><button class="primary">Verbinden</button></div>
    </form></main>`;
  $("#f").onsubmit = (e) => {
    e.preventDefault();
    const c = $("#c").value.trim().toUpperCase();
    if (c) location.href = "screen.html?room=" + encodeURIComponent(c) + (isLocal ? "&local=1" : "");
  };
} else {
  app.innerHTML = `<main class="p-center"><div class="spinner"></div><h2>Verbinde mit dem Spiel ${esc(room)}…</h2>
    <p class="muted" id="why">Das Spiel muss auf dem Gerät der Spielleitung offen sein.</p></main>`;
  const client = createClient(room, {
    onOpen: () => client.send({ t: "screen-hello" }),
    onError: (t) => { const w = $("#why"); if (w && !started) w.textContent = t; },
    onMessage: (msg) => {
      if (!msg) return;
      if (msg.t === "mirror-img") { imgs[msg.id] = msg.data; return; }
      if (msg.t === "confetti") { confetti(msg.n || 120, CONFIG.festive ? FESTIVE_COLORS : null); return; }
      if (msg.t === "mirror") show(msg);
    },
  });
  keepAwake();
  // Doppelklick = Vollbild
  document.addEventListener("dblclick", () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()));
}

function show({ cls, html }) {
  started = true;
  const t = document.createElement("template");
  t.innerHTML = html;
  // Bilder aus dem Zwischenspeicher einsetzen
  t.content.querySelectorAll("img[data-mid]").forEach((im) => { if (imgs[im.dataset.mid]) im.setAttribute("src", imgs[im.dataset.mid]); });
  app.className = cls + " is-screen";
  morph(app, t.content);
  // Meme-Schrift an diese Bildschirmgrösse anpassen
  app.querySelectorAll(".meme").forEach((m) => fitAll(m));
}

// Nur das Nötige ändern, damit Animationen (Kerzen, Girlanden) weiterlaufen
function morph(from, to) {
  const a = [...from.childNodes], b = [...to.childNodes];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i], y = b[i];
    if (!y) { x.remove(); continue; }
    if (!x) { from.appendChild(y.cloneNode(true)); continue; }
    if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName) { from.replaceChild(y.cloneNode(true), x); continue; }
    if (x.nodeType === 3 || x.nodeType === 8) { if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue; continue; }
    if (x.nodeType !== 1) continue;
    for (const at of [...x.attributes]) if (!y.hasAttribute(at.name)) x.removeAttribute(at.name);
    for (const at of [...y.attributes]) if (x.getAttribute(at.name) !== at.value) x.setAttribute(at.name, at.value);
    morph(x, y);
  }
}
