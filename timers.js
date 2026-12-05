// ============================================================
//  TIMER-DESIGNS
//  createTimer(type, element, options) -> { set(fraction, secondsLeft), lightAll(), destroy() }
//  fraction: 1 = volle Zeit, 0 = abgelaufen
//  Neues Design: Funktion schreiben und in TIMERS eintragen.
// ============================================================

export const TIMER_TYPES = [
  { id: "cake", label: "🎂 Geburtstagskuchen" },
  { id: "hourglass", label: "⏳ Sanduhr" },
  { id: "bar", label: "▬ Balken" },
];

export function createTimer(type, el, opts = {}) {
  const fn = TIMERS[type] || TIMERS.bar;
  el.innerHTML = "";
  el.className = "timer timer-" + type;
  return fn(el, opts);
}

// ---------------------------------------------------------------- Kuchen
function cake(el, { candles = 30, label = "" } = {}) {
  const n = Math.max(1, Math.min(60, candles));
  // Jede Kerze bekommt ihre eigene Spalte (nichts verdeckt sich),
  // im Zickzack auf drei Ebenen, die der Kuchenoberfläche folgen.
  const W = 400;
  const pos = [];
  const x0 = 58, x1 = 342;
  for (let i = 0; i < n; i++) {
    const x = n === 1 ? 200 : x0 + ((x1 - x0) * i) / (n - 1);
    const dx = x - 200;
    const h = 30 * Math.sqrt(Math.max(0, 1 - (dx / 170) ** 2)); // halbe Tiefe der Oberfläche an dieser Stelle
    const lvl = n < 12 ? 0 : (i % 3) - 1;                       // -1 hinten, 0 Mitte, 1 vorne
    pos.push([x, 152 + lvl * h * 0.62]);
  }
  // hintere Kerzen zuerst zeichnen
  const drawOrder = pos.map((_, i) => i).sort((a, b) => pos[a][1] - pos[b][1]);
  // Reihenfolge, in der die Kerzen ausgehen (fest gemischt)
  const order = pos.map((_, i) => i);
  let seed = 7;
  for (let i = order.length - 1; i > 0; i--) {
    seed = (seed * 9301 + 49297) % 233280;
    const j = Math.floor((seed / 233280) * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const rank = new Array(n);
  order.forEach((idx, k) => (rank[idx] = k));

  let candlesSvg = "";
  drawOrder.forEach((i) => {
    const [x, y] = pos[i];
    candlesSvg += `<g class="candle" data-i="${i}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">
      <rect class="ck-candle" x="-3" y="-40" width="6" height="42" rx="1"/>
      <line class="ck-wick" x1="0" y1="-40" x2="0" y2="-46"/>
      <g class="flame" style="animation-delay:-${(i * 0.137) % 1}s"><path class="ck-flame" d="M0 -62 C7 -54 6 -46 0 -44 C-6 -46 -7 -54 0 -62 Z"/><path class="ck-flame-in" d="M0 -55 C3 -51 3 -47 0 -46 C-3 -47 -3 -51 0 -55 Z"/></g>
      <g class="smoke"><circle cx="0" cy="-52" r="4"/><circle cx="3" cy="-60" r="3"/><circle cx="-2" cy="-68" r="2.5"/></g>
    </g>`;
  });

  el.innerHTML = `<svg viewBox="0 0 ${W} 330" xmlns="http://www.w3.org/2000/svg">
    <ellipse class="ck-plate" cx="200" cy="298" rx="188" ry="22"/>
    <path class="ck-body" d="M30 150 L30 280 Q200 310 370 280 L370 150 Z"/>
    <path class="ck-stripe" d="M30 240 Q200 268 370 240"/>
    <path class="ck-stripe" d="M30 248 Q200 276 370 248"/>
    <path class="ck-icing" d="M30 150 L370 150 L370 172 Q355 190 342 172 Q328 196 312 172 Q296 188 280 172 Q262 198 246 172 Q230 186 214 172 Q198 196 182 172 Q166 188 150 172 Q132 198 116 172 Q100 188 86 172 Q70 196 56 172 Q42 186 30 172 Z"/>
    <ellipse class="ck-icing" cx="200" cy="150" rx="170" ry="30"/>
    <g class="ck-dot"><circle cx="70" cy="272" r="2.5"/><circle cx="135" cy="280" r="2.5"/><circle cx="265" cy="280" r="2.5"/><circle cx="330" cy="272" r="2.5"/></g>
    <text class="ck-secs" x="200" y="236" text-anchor="middle" font-size="44"></text>
    ${candlesSvg}
  </svg>`;
  const nodes = [];
  el.querySelectorAll(".candle").forEach((node) => (nodes[+node.dataset.i] = node));
  const secsEl = el.querySelector(".ck-secs");
  const state = new Array(n).fill(true);

  function apply(lit) {
    nodes.forEach((node, i) => {
      const on = rank[i] < lit;
      if (on !== state[i]) {
        state[i] = on;
        node.classList.toggle("out", !on);
        if (!on) { node.classList.remove("puff"); void node.getBBox(); node.classList.add("puff"); }
        else node.classList.remove("puff");
      }
    });
  }
  return {
    set(frac, secs) {
      const lit = Math.max(0, Math.min(n, Math.ceil(frac * n - 1e-9)));
      apply(lit);
      el.classList.toggle("hurry", secs != null && secs <= 5 && secs > 0);
      secsEl.textContent = secs == null ? "" : String(Math.max(0, Math.ceil(secs)));
    },
    lightAll() {
      apply(0);
      secsEl.textContent = label;
      return new Promise((res) => {
        let k = 0;
        const t = setInterval(() => {
          k++;
          nodes.forEach((node, i) => {
            if (rank[i] < k && !state[i]) { state[i] = true; node.classList.remove("out", "puff"); }
          });
          if (k >= n) { clearInterval(t); res(); }
        }, 70);
      });
    },
    destroy() { el.innerHTML = ""; },
  };
}

// ---------------------------------------------------------------- Sanduhr
function hourglass(el) {
  el.innerHTML = `<svg viewBox="0 0 200 320" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <clipPath id="hgTop"><path d="M40 30 L160 30 Q160 110 104 156 L96 156 Q40 110 40 30 Z"/></clipPath>
      <clipPath id="hgBot"><path d="M96 164 L104 164 Q160 210 160 290 L40 290 Q40 210 96 164 Z"/></clipPath>
    </defs>
    <path class="hg-glass" d="M40 30 L160 30 Q160 110 104 160 Q160 210 160 290 L40 290 Q40 210 96 160 Q40 110 40 30 Z"/>
    <g clip-path="url(#hgTop)"><rect class="hg-top hg-sand" x="30" y="30" width="140" height="130"/></g>
    <g clip-path="url(#hgBot)"><rect class="hg-bot hg-sand" x="30" y="290" width="140" height="0"/></g>
    <line class="hg-stream" x1="100" y1="156" x2="100" y2="290" stroke-width="2" stroke-dasharray="4 6"/>
    <path class="hg-frame" d="M40 30 L160 30 Q160 110 104 160 Q160 210 160 290 L40 290 Q40 210 96 160 Q40 110 40 30 Z"/>
    <rect class="hg-cap" x="24" y="18" width="152" height="12" rx="1"/><rect class="hg-cap" x="24" y="290" width="152" height="12" rx="1"/>
  </svg><div class="timer-secs"></div>`;
  const top = el.querySelector(".hg-top"), bot = el.querySelector(".hg-bot"), stream = el.querySelector(".hg-stream");
  const secsEl = el.querySelector(".timer-secs");
  return {
    set(frac, secs) {
      const f = Math.max(0, Math.min(1, frac));
      const topH = 126 * f;
      top.setAttribute("y", String(156 - topH));
      top.setAttribute("height", String(topH));
      const botH = 126 * (1 - f);
      bot.setAttribute("y", String(290 - botH));
      bot.setAttribute("height", String(botH));
      stream.style.opacity = f > 0 && f < 1 ? 1 : 0;
      secsEl.textContent = secs == null ? "" : Math.max(0, Math.ceil(secs)) + " s";
      el.classList.toggle("hurry", secs != null && secs <= 5 && secs > 0);
    },
    lightAll() { this.set(1, null); return Promise.resolve(); },
    destroy() { el.innerHTML = ""; },
  };
}

// ---------------------------------------------------------------- Balken
function bar(el) {
  el.innerHTML = `<div class="bar-track"><div class="bar-fill"></div></div><div class="timer-secs"></div>`;
  const fill = el.querySelector(".bar-fill"), secsEl = el.querySelector(".timer-secs");
  return {
    set(frac, secs) {
      const f = Math.max(0, Math.min(1, frac));
      fill.style.width = f * 100 + "%";
      secsEl.textContent = secs == null ? "" : Math.max(0, Math.ceil(secs)) + " s";
      el.classList.toggle("hurry", secs != null && secs <= 5 && secs > 0);
    },
    lightAll() { this.set(1, null); return Promise.resolve(); },
    destroy() { el.innerHTML = ""; },
  };
}

const TIMERS = { cake, hourglass, bar };
