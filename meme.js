// ============================================================
//  MEME: Darstellung, Text-Position wählen, Sprechblasen, Bild verkleinern
//  layout = { type: "bars", top: bool, bottom: bool }
//        | { type: "bubbles", bubbles: [{ x, y, w, tail }] }   (x/y/w in % vom Bild)
//  Das Layout gehört zum einzelnen Meme: jede Person wählt es beim Schreiben.
// ============================================================

// Vorauswahl beim Schreiben: weisser Balken unten
export const DEFAULT_LAYOUT = { type: "bars", top: false, bottom: true };
// Nur das Bild, ohne Textfelder (z.B. auf dem grossen Bildschirm während des Schreibens)
export const PLAIN = { type: "bubbles", bubbles: [] };
const MAX_BUBBLES = 4;

export function slotsOf(layout) {
  if (!layout || layout.type !== "bubbles") {
    const l = layout || DEFAULT_LAYOUT;
    const s = [];
    if (l.top) s.push("Text oben");
    if (l.bottom || !l.top) s.push("Text unten");
    return s;
  }
  return layout.bubbles.map((_, i) => "Sprechblase " + (i + 1));
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

// Layout von einem Handy prüfen und in gültige Grenzen bringen
export function cleanLayout(l) {
  if (!l || typeof l !== "object") return { ...DEFAULT_LAYOUT };
  if (l.type === "bubbles" && Array.isArray(l.bubbles) && l.bubbles.length) {
    return {
      type: "bubbles",
      bubbles: l.bubbles.slice(0, MAX_BUBBLES).map((b) => {
        const w = clamp(+b.w || 40, 15, 95);
        return { w, x: clamp(+b.x || 50, w / 2, 100 - w / 2), y: clamp(+b.y || 50, 4, 96), tail: ["bl", "br", "none"].includes(b.tail) ? b.tail : "bl" };
      }),
    };
  }
  if (l.type === "bars") return { type: "bars", top: !!l.top, bottom: !!l.bottom || !l.top };
  return { ...DEFAULT_LAYOUT };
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
  const imgH = wrap.querySelector(".meme-img")?.clientHeight || W;
  wrap.querySelectorAll(".bubble").forEach((b) => {
    const maxH = imgH * 0.6;
    const f = b.querySelector(".fit");
    // grössere Blase = grössere Schrift
    let size = Math.min(W * 0.075, b.offsetWidth * 0.13);
    f.style.fontSize = size + "px";
    let guard = 60;
    while (b.offsetHeight > maxH && size > W * 0.018 && guard--) {
      size -= Math.max(1, size * 0.06);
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

// ---------------------------------------------------------------- Meme gestalten (Handy, beim Schreiben)
// Wahl Balken/Sprechblasen, Blasen setzen, verschieben, mit Anfasser vergrössern.
// onLayout(layout) wird bei jeder Layout-Änderung aufgerufen.
export function memeComposer(host, imgData, { layout: initial, texts: initialTexts = [], onLayout } = {}) {
  let layout = cleanLayout(initial || DEFAULT_LAYOUT);
  if (initial && initial.type === "bubbles" && !initial.bubbles?.length) layout = { type: "bubbles", bubbles: [] };
  let texts = initialTexts;
  let selected = -1;
  let locked = false;
  let memeEl = null;

  host.innerHTML = `
    <div class="seg comp-seg">
      <button type="button" data-m="bottom">Balken unten</button>
      <button type="button" data-m="both">Oben + unten</button>
      <button type="button" data-m="bubbles">💬 Sprechblasen</button>
    </div>
    <div class="ed-stage"></div>
    <div class="ed-hint"></div>
    <div class="ed-tools hidden">
      <button type="button" data-a="tail">Spitze ↙</button>
      <button type="button" data-a="del">🗑 Blase entfernen</button>
    </div>`;
  const stage = host.querySelector(".ed-stage");
  const hint = host.querySelector(".ed-hint");
  const tools = host.querySelector(".ed-tools");

  const mode = () => (layout.type === "bubbles" ? "bubbles" : layout.top ? "both" : "bottom");
  const copy = () => JSON.parse(JSON.stringify(layout));

  function draw(changed = true) {
    host.querySelectorAll(".comp-seg button").forEach((b) => {
      b.classList.toggle("on", b.dataset.m === mode());
      b.disabled = locked;
    });
    stage.innerHTML = "";
    memeEl = renderMeme({ data: imgData, layout }, texts, { placeholder: true });
    stage.appendChild(memeEl);
    if (layout.type === "bubbles") {
      hint.textContent = locked ? "" : layout.bubbles.length === 0
        ? "👆 Tippe aufs Bild, um eine Sprechblase zu setzen."
        : layout.bubbles.length < MAX_BUBBLES
          ? "Blase ziehen = verschieben · Ecke ziehen = Grösse · aufs Bild tippen = neue Blase"
          : `Maximal ${MAX_BUBBLES} Sprechblasen. Blase ziehen = verschieben · Ecke ziehen = Grösse`;
      if (!locked) wireBubbles();
    } else {
      hint.textContent = "";
    }
    const sel = layout.bubbles?.[selected];
    tools.classList.toggle("hidden", !(layout.type === "bubbles" && sel && !locked));
    if (sel) tools.querySelector('[data-a="tail"]').textContent = "Spitze " + (sel.tail === "bl" ? "↙" : sel.tail === "br" ? "↘" : "–");
    if (changed) onLayout?.(copy());
  }

  function wireBubbles() {
    const area = memeEl.querySelector(".meme-img");
    memeEl.querySelectorAll(".bubble").forEach((el) => {
      const i = +el.dataset.i;
      if (i === selected) {
        el.classList.add("sel");
        el.insertAdjacentHTML("beforeend", `<span class="rs" title="Grösse ändern"></span>`);
      }
      el.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        e.preventDefault();
        const r = area.getBoundingClientRect();
        const b = layout.bubbles[i];
        const resizing = e.target.classList.contains("rs");
        if (selected !== i) {
          selected = i;
          memeEl.querySelectorAll(".bubble").forEach((x) => { x.classList.toggle("sel", x === el); x.querySelector(".rs")?.remove(); });
          el.insertAdjacentHTML("beforeend", `<span class="rs"></span>`);
          tools.classList.remove("hidden");
          tools.querySelector('[data-a="tail"]').textContent = "Spitze " + (b.tail === "bl" ? "↙" : b.tail === "br" ? "↘" : "–");
        }
        const sx = e.clientX, sy = e.clientY, bx = b.x, by = b.y;
        const cx = r.left + (b.x / 100) * r.width;
        el.setPointerCapture(e.pointerId);
        const move = (ev) => {
          if (resizing) {
            // Breite = doppelter Abstand vom Mittelpunkt zum Finger
            b.w = clamp((Math.abs(ev.clientX - cx) * 2 / r.width) * 100, 15, 95);
            b.x = clamp(b.x, b.w / 2, 100 - b.w / 2);
            el.style.width = b.w + "%";
            el.style.left = b.x + "%";
            fitAll(memeEl);
          } else {
            b.x = clamp(bx + ((ev.clientX - sx) / r.width) * 100, b.w / 2, 100 - b.w / 2);
            b.y = clamp(by + ((ev.clientY - sy) / r.height) * 100, 4, 96);
            el.style.left = b.x + "%";
            el.style.top = b.y + "%";
          }
        };
        const up = () => {
          el.removeEventListener("pointermove", move);
          el.removeEventListener("pointerup", up);
          el.removeEventListener("pointercancel", up);
          draw();
        };
        el.addEventListener("pointermove", move);
        el.addEventListener("pointerup", up);
        el.addEventListener("pointercancel", up);
      });
    });
    area.addEventListener("pointerdown", (e) => {
      if (layout.bubbles.length >= MAX_BUBBLES) { selected = -1; draw(false); return; }
      const r = area.getBoundingClientRect();
      const w = 46;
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

  host.querySelectorAll(".comp-seg button").forEach((b) =>
    b.addEventListener("click", () => {
      if (locked) return;
      const m = b.dataset.m;
      if (m === mode()) return;
      selected = -1;
      if (m === "bottom") layout = { type: "bars", top: false, bottom: true };
      else if (m === "both") layout = { type: "bars", top: true, bottom: true };
      else layout = { type: "bubbles", bubbles: [] };
      draw();
    })
  );
  tools.addEventListener("click", (e) => {
    const a = e.target.closest("button")?.dataset.a;
    const b = layout.bubbles?.[selected];
    if (!a || !b || locked) return;
    if (a === "tail") b.tail = b.tail === "bl" ? "br" : b.tail === "br" ? "none" : "bl";
    if (a === "del") { layout.bubbles.splice(selected, 1); selected = -1; }
    draw();
  });
  draw(false);

  return {
    get layout() { return copy(); },
    setTexts(t) { texts = t; if (memeEl) updateTexts(memeEl, layout, texts, true); },
    setLocked(v) { if (locked === v) return; locked = v; selected = -1; draw(false); },
  };
}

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
