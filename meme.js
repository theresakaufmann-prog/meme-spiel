// ============================================================
//  MEME: Darstellung, Textfelder, Sprechblasen-Editor, Bild verkleinern
//  layout = { type: "bars", top: true, bottom: true }
//        | { type: "bubbles", bubbles: [{ x, y, w, tail }] }   (x/y/w in % vom Bild)
// ============================================================

export const DEFAULT_LAYOUT = { type: "bars", top: true, bottom: true };
const MAX_BUBBLES = 4;

export function slotsOf(layout) {
  if (!layout || layout.type !== "bubbles") {
    const l = layout || DEFAULT_LAYOUT;
    const s = [];
    if (l.top) s.push("Text oben");
    if (l.bottom) s.push("Text unten");
    return s.length ? s : ["Text unten"];
  }
  return layout.bubbles.map((_, i) => "Sprechblase " + (i + 1));
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

// Baut das Meme als DOM-Element. texts: Array passend zu slotsOf(layout)
export function renderMeme(img, texts = [], { placeholder = false } = {}) {
  const layout = img.layout || DEFAULT_LAYOUT;
  const wrap = document.createElement("div");
  wrap.className = "meme" + (layout.type === "bubbles" ? " bubbly" : "");
  const slots = slotsOf(layout);
  const txt = (i) => {
    const t = (texts[i] || "").trim();
    if (t) return esc(t);
    return placeholder ? `<span class="ph">${esc(slots[i])}</span>` : "";
  };
  let html = "";
  let k = 0;
  if (layout.type !== "bubbles") {
    if (layout.top) html += `<div class="meme-bar top"><div class="fit">${txt(k++)}</div></div>`;
    html += `<div class="meme-img"><img src="${img.data}" alt="" draggable="false"></div>`;
    if (layout.bottom || !layout.top) html += `<div class="meme-bar bottom"><div class="fit">${txt(k++)}</div></div>`;
  } else {
    html += `<div class="meme-img"><img src="${img.data}" alt="" draggable="false">`;
    layout.bubbles.forEach((b, i) => {
      html += `<div class="bubble tail-${b.tail || "bl"}" data-i="${i}" style="left:${b.x}%;top:${b.y}%;width:${b.w}%"><div class="fit">${txt(i)}</div></div>`;
    });
    html += `</div>`;
  }
  wrap.innerHTML = html;
  const ro = new ResizeObserver(() => fitAll(wrap));
  ro.observe(wrap);
  wrap.querySelector("img").addEventListener("load", () => fitAll(wrap));
  requestAnimationFrame(() => fitAll(wrap));
  return wrap;
}

// Schrift so gross wie möglich, ohne überzulaufen
export function fitAll(wrap) {
  const W = wrap.clientWidth;
  if (!W) return;
  wrap.querySelectorAll(".meme-bar").forEach((bar) => {
    bar.style.height = Math.round(W * 0.17) + "px";
    fit(bar.querySelector(".fit"), bar, W * 0.075, W * 0.025);
  });
  wrap.querySelectorAll(".bubble").forEach((b) => {
    const maxH = wrap.querySelector(".meme-img").clientHeight * 0.5;
    const f = b.querySelector(".fit");
    let size = W * 0.05;
    f.style.fontSize = size + "px";
    while (b.offsetHeight > maxH && size > W * 0.018) {
      size -= 1;
      f.style.fontSize = size + "px";
    }
  });
}

function fit(el, box, max, min) {
  let size = max;
  el.style.fontSize = size + "px";
  let guard = 80;
  while ((el.scrollHeight > box.clientHeight - 4 || el.scrollWidth > box.clientWidth) && size > min && guard--) {
    size -= Math.max(1, size * 0.06);
    el.style.fontSize = size + "px";
  }
}

// Texte live aktualisieren, ohne neu zu bauen
export function updateTexts(wrap, layout, texts, placeholder = false) {
  const slots = slotsOf(layout);
  const fits = wrap.querySelectorAll(".fit");
  fits.forEach((f, i) => {
    const t = (texts[i] || "").trim();
    if (t) f.textContent = t;
    else f.innerHTML = placeholder ? `<span class="ph">${esc(slots[i])}</span>` : "";
  });
  fitAll(wrap);
}

// ---------------------------------------------------------------- Editor
// Zeigt das Bild mit Layout-Auswahl. onChange(layout) bei jeder Änderung.
export function layoutEditor(host, imgData, initial, onChange) {
  let layout = JSON.parse(JSON.stringify(initial || DEFAULT_LAYOUT));
  let selected = -1;
  host.innerHTML = `
    <div class="seg">
      <button type="button" data-m="both">Balken oben + unten</button>
      <button type="button" data-m="bottom">Nur unten</button>
      <button type="button" data-m="bubbles">💬 Sprechblasen</button>
    </div>
    <div class="ed-stage"></div>
    <div class="ed-hint"></div>
    <div class="ed-tools hidden">
      <button type="button" data-a="tail">Spitze ↙</button>
      <button type="button" data-a="smaller">−</button>
      <button type="button" data-a="bigger">+</button>
      <button type="button" data-a="del">🗑 Entfernen</button>
    </div>`;
  const stage = host.querySelector(".ed-stage");
  const hint = host.querySelector(".ed-hint");
  const tools = host.querySelector(".ed-tools");

  function mode() {
    if (layout.type === "bubbles") return "bubbles";
    return layout.top ? "both" : "bottom";
  }
  function draw() {
    host.querySelectorAll(".seg button").forEach((b) => b.classList.toggle("on", b.dataset.m === mode()));
    stage.innerHTML = "";
    const texts = layout.type === "bubbles" ? layout.bubbles.map((_, i) => "Text " + (i + 1)) : [];
    const m = renderMeme({ data: imgData, layout }, texts, { placeholder: true });
    stage.appendChild(m);
    if (layout.type === "bubbles") {
      hint.textContent = layout.bubbles.length < MAX_BUBBLES
        ? "Tippe aufs Bild für eine neue Sprechblase. Ziehen zum Verschieben."
        : `Maximal ${MAX_BUBBLES} Sprechblasen. Ziehen zum Verschieben.`;
      wireBubbles(m);
    } else {
      hint.textContent = "Der Text erscheint in den weissen Balken.";
    }
    tools.classList.toggle("hidden", !(layout.type === "bubbles" && selected >= 0));
    if (selected >= 0 && layout.bubbles?.[selected]) {
      const t = layout.bubbles[selected].tail;
      tools.querySelector('[data-a="tail"]').textContent = "Spitze " + (t === "bl" ? "↙" : t === "br" ? "↘" : "–");
    }
    onChange?.(JSON.parse(JSON.stringify(layout)));
  }

  function wireBubbles(m) {
    const area = m.querySelector(".meme-img");
    m.querySelectorAll(".bubble").forEach((el) => {
      const i = +el.dataset.i;
      if (i === selected) el.classList.add("sel");
      el.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        e.preventDefault();
        selected = i;
        m.querySelectorAll(".bubble").forEach((b) => b.classList.toggle("sel", b === el));
        tools.classList.remove("hidden");
        const r = area.getBoundingClientRect();
        const b = layout.bubbles[i];
        const sx = e.clientX, sy = e.clientY, bx = b.x, by = b.y;
        el.setPointerCapture(e.pointerId);
        const move = (ev) => {
          b.x = clamp(bx + ((ev.clientX - sx) / r.width) * 100, b.w / 2, 100 - b.w / 2);
          b.y = clamp(by + ((ev.clientY - sy) / r.height) * 100, 6, 94);
          el.style.left = b.x + "%";
          el.style.top = b.y + "%";
        };
        const up = () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); draw(); };
        el.addEventListener("pointermove", move);
        el.addEventListener("pointerup", up);
      });
    });
    area.addEventListener("pointerdown", (e) => {
      if (layout.bubbles.length >= MAX_BUBBLES) { selected = -1; draw(); return; }
      const r = area.getBoundingClientRect();
      const w = 40;
      layout.bubbles.push({
        x: clamp(((e.clientX - r.left) / r.width) * 100, w / 2, 100 - w / 2),
        y: clamp(((e.clientY - r.top) / r.height) * 100, 6, 94),
        w,
        tail: (e.clientX - r.left) / r.width > 0.5 ? "br" : "bl",
      });
      selected = layout.bubbles.length - 1;
      draw();
    });
  }

  host.querySelectorAll(".seg button").forEach((b) =>
    b.addEventListener("click", () => {
      const m = b.dataset.m;
      selected = -1;
      if (m === "both") layout = { type: "bars", top: true, bottom: true };
      else if (m === "bottom") layout = { type: "bars", top: false, bottom: true };
      else layout = { type: "bubbles", bubbles: layout.type === "bubbles" ? layout.bubbles : [] };
      draw();
    })
  );
  tools.addEventListener("click", (e) => {
    const a = e.target.closest("button")?.dataset.a;
    const b = layout.bubbles?.[selected];
    if (!a || !b) return;
    if (a === "tail") b.tail = b.tail === "bl" ? "br" : b.tail === "br" ? "none" : "bl";
    if (a === "smaller") b.w = clamp(b.w - 6, 20, 90);
    if (a === "bigger") b.w = clamp(b.w + 6, 20, 90);
    if (a === "del") { layout.bubbles.splice(selected, 1); selected = -1; }
    b.x = clamp(b.x, b.w / 2, 100 - b.w / 2);
    draw();
  });
  draw();
  return { get layout() { return JSON.parse(JSON.stringify(layout)); } };
}

// Ein Layout ist gültig, wenn es mindestens ein Textfeld hat
export function validLayout(layout) {
  if (!layout) return DEFAULT_LAYOUT;
  if (layout.type === "bubbles" && (!layout.bubbles || !layout.bubbles.length)) return DEFAULT_LAYOUT;
  return layout;
}

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

// ---------------------------------------------------------------- Bild verkleinern
export function compressImage(file, maxSide = 1280, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.round(img.naturalWidth * s), h = Math.round(img.naturalHeight * s);
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Bild konnte nicht gelesen werden")); };
    img.src = url;
  });
}
