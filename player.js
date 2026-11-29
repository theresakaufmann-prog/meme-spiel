// ============================================================
//  HANDY der Teilnehmenden
// ============================================================
import { CONFIG, fill } from "./config.js";
import { createClient, randomId, keepAwake } from "./net.js";
import { avatarSVG, SKIN_TONES, HAIR_COLORS, HAIR_STYLES } from "./avatar.js";
import { renderMeme, updateTexts, layoutEditor, compressImage, slotsOf, validLayout, DEFAULT_LAYOUT } from "./meme.js";
import { $, $$, esc, el, pick, confetti } from "./util.js";

document.documentElement.classList.add("theme-" + (CONFIG.theme || "elegant"));
const params = new URLSearchParams(location.search);
const room = (params.get("room") || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const app = $("#app");

if (!room) {
  location.replace("index.html");
  throw new Error("kein Raum");
}

// Persönliche ID pro Raum, damit man nach einem Neuladen wieder dieselbe Person ist
const pidKey = "meme-pid-" + room;
let pid = localStorage.getItem(pidKey);
if (!pid) { pid = randomId(); localStorage.setItem(pidKey, pid); }
// ?fresh in der URL = neue Person (zum Testen mit mehreren Tabs)
if (params.has("fresh")) {
  pid = sessionStorage.getItem(pidKey) || randomId();
  sessionStorage.setItem(pidKey, pid);
}

const saved = JSON.parse(localStorage.getItem("meme-profile") || "{}");
let form = {
  name: saved.name || "",
  look: { ...CONFIG.defaultLook, ...(saved.look || {}), outfit: saved.look?.outfit ?? null },
};

let view = null;
let status = "connecting";
let editing = false;
let screenKey = "";
const images = {}; // id -> { data, layout }
const drafts = {}; // round -> texts
const myUploads = {}; // id -> { data, layout }
let sentFinalDraft = -1;
let quoteTimer = null;
let localDeadline = 0;
let voteLocalDeadline = 0;

const client = createClient(room, {
  onStatus: (s) => { status = s; renderStatus(); },
  onOpen: () => { client.send({ t: "hello", pid }); },
  onMessage: (msg) => {
    if (!msg) return;
    if (msg.t === "image") { images[msg.id] = { data: msg.data, layout: msg.layout }; render(true); return; }
    if (msg.t === "view") { view = msg; onView(); return; }
    if (msg.t === "kicked") { view = null; editing = true; localStorage.removeItem(pidKey); pid = randomId(); localStorage.setItem(pidKey, pid); client.send({ t: "hello", pid }); render(true); return; }
    if (msg.t === "error") { alert(msg.text); }
  },
});

function send(msg) { return client.send(msg); }

function onView() {
  if (view.phase === "write" && view.round) {
    localDeadline = Date.now() + view.round.remainingMs;
    if (!drafts[view.round.idx] && view.round.texts?.length) drafts[view.round.idx] = [...view.round.texts];
    if (view.round.ending && sentFinalDraft !== view.round.idx) {
      sentFinalDraft = view.round.idx;
      send({ t: "draft", round: view.round.idx, texts: drafts[view.round.idx] || [] });
    }
  }
  if (view.phase === "vote" && view.vote) voteLocalDeadline = Date.now() + view.vote.remainingMs;
  if (view.me && editing && view.phase !== "lobby") editing = false;
  render();
}

// ---------------------------------------------------------------- Darstellung
function keyOf() {
  if (!view) return "wait";
  if (!view.me || editing) return "join";
  const v = view;
  switch (v.phase) {
    case "lobby": return "lobby";
    case "upload": return v.source === "players" ? "upload" : "lobby";
    case "write": return `write-${v.round.idx}-${images[v.round.imgId] ? 1 : 0}`;
    case "vote": return `vote-${v.round.idx}-${v.vote.idx}-${v.vote.reveal}-${v.vote.mine}`;
    case "results": return `results-${v.round?.idx}`;
    case "final": return "final";
  }
  return v.phase;
}

function render(force = false) {
  const k = keyOf();
  if (k === screenKey && !force) return update();
  screenKey = k;
  clearInterval(quoteTimer);
  app.innerHTML = "";
  app.className = "player";
  app.appendChild(el(`<div id="conn" class="conn"></div>`));
  const screen = k.split("-")[0];
  const fn = { wait: sWait, join: sJoin, lobby: sLobby, upload: sUpload, write: sWrite, vote: sVote, results: sResults, final: sFinal }[screen];
  app.appendChild(fn());
  renderStatus();
}

function update() {
  if (!view) return;
  if (screenKey.startsWith("write")) updWrite();
  if (screenKey.startsWith("vote")) updVote();
  if (screenKey === "upload") updUpload();
  if (screenKey === "lobby") { const c = $("#pc"); if (c) c.textContent = view.playerCount; }
}

function renderStatus() {
  const c = $("#conn");
  if (!c) return;
  c.className = "conn " + status;
  c.textContent = status === "open" ? "" : status === "lost" ? "Verbindung weg, verbinde neu…" : "Verbinde…";
}

// ---- Warten auf Verbindung
function sWait() {
  return el(`<main class="p-center"><div class="spinner"></div><h2>Verbinde mit dem Spiel…</h2><p class="muted">Code ${esc(room)}</p></main>`);
}

// ---- Beitreten / Figur
function sJoin() {
  const v = el(`<main class="p-join">
    <h1>${esc(CONFIG.title)}</h1>
    <div class="preview" id="prev"></div>
    <label class="field">${esc(CONFIG.nameLabel)}
      <input id="name" maxlength="24" autocomplete="nickname" placeholder="z.B. Tante Vreni oder Team Fussball" value="${esc(form.name)}">
    </label>
    <div class="field"><span>${esc(fill("Woher kennst du {name}?"))} <small class="muted">(optional)</small></span>
      <div class="outfits">${CONFIG.outfits.map((o) => `<button type="button" data-o="${o.id}"><span>${o.emoji}</span>${esc(o.label)}</button>`).join("")}</div>
    </div>
    ${CONFIG.avatarCustomization ? customizer() : ""}
    <button class="big primary" id="go">Bereit!</button>
  </main>`);
  const prev = v.querySelector("#prev");
  const draw = () => {
    prev.innerHTML = avatarSVG(form.look, 130);
    v.querySelectorAll("[data-o]").forEach((b) => b.classList.toggle("on", b.dataset.o === form.look.outfit));
    v.querySelectorAll("[data-skin]").forEach((b) => b.classList.toggle("on", +b.dataset.skin === form.look.skin));
    v.querySelectorAll("[data-hair]").forEach((b) => b.classList.toggle("on", b.dataset.hair === form.look.hair));
    v.querySelectorAll("[data-hc]").forEach((b) => b.classList.toggle("on", +b.dataset.hc === form.look.hairColor));
  };
  v.querySelectorAll("[data-o]").forEach((b) => (b.onclick = () => { form.look.outfit = form.look.outfit === b.dataset.o ? null : b.dataset.o; draw(); }));
  v.querySelectorAll("[data-skin]").forEach((b) => (b.onclick = () => { form.look.skin = +b.dataset.skin; draw(); }));
  v.querySelectorAll("[data-hair]").forEach((b) => (b.onclick = () => { form.look.hair = b.dataset.hair; draw(); }));
  v.querySelectorAll("[data-hc]").forEach((b) => (b.onclick = () => { form.look.hairColor = +b.dataset.hc; draw(); }));
  const name = v.querySelector("#name");
  name.oninput = () => (form.name = name.value);
  const go = () => {
    form.name = name.value.trim();
    if (!form.name) { name.focus(); name.classList.add("shake"); setTimeout(() => name.classList.remove("shake"), 500); return; }
    localStorage.setItem("meme-profile", JSON.stringify(form));
    if (!send({ t: "join", pid, name: form.name, look: form.look })) { alert("Noch keine Verbindung. Bitte kurz warten."); return; }
    editing = false;
  };
  v.querySelector("#go").onclick = go;
  name.onkeydown = (e) => { if (e.key === "Enter") go(); };
  draw();
  return v;
}

function customizer() {
  return `<div class="field"><span>Hautton</span><div class="swatches">${SKIN_TONES.map((c, i) => `<button type="button" data-skin="${i}" style="background:${c}" aria-label="Hautton ${i + 1}"></button>`).join("")}</div></div>
    <div class="field"><span>Frisur</span><div class="pills">${HAIR_STYLES.map((h) => `<button type="button" data-hair="${h.id}">${h.label}</button>`).join("")}</div></div>
    <div class="field"><span>Haarfarbe</span><div class="swatches">${HAIR_COLORS.map((c, i) => `<button type="button" data-hc="${i}" style="background:${c}" aria-label="Haarfarbe ${i + 1}"></button>`).join("")}</div></div>`;
}

// ---- Wartebereich
function sLobby() {
  const quote = () => fill(pick(CONFIG.waitingQuotes));
  const v = el(`<main class="p-center p-wait">
    <div class="bob">${avatarSVG(view.me.look, 150)}</div>
    <h2>${esc(view.me.name)}</h2>
    <p class="quote" id="quote">${esc(quote())}</p>
    <p class="muted"><span id="pc">${view.playerCount}</span> sind schon dabei</p>
    <button class="ghost" id="edit">Name oder Figur ändern</button>
  </main>`);
  quoteTimer = setInterval(() => { const q = $("#quote"); if (q) { q.classList.remove("fade"); void q.offsetWidth; q.classList.add("fade"); q.textContent = quote(); } }, 7000);
  v.querySelector("#edit").onclick = () => { editing = true; render(true); };
  return v;
}

// ---- Fotos hochladen
let consent = false;
let pending = null; // { id, data, editor }
function sUpload() {
  const v = el(`<main class="p-upload">
    <h2>📸 Deine Fotos</h2>
    <p class="muted" id="upinfo"></p>
    <div class="consent">
      <label><input type="checkbox" id="consent" ${consent ? "checked" : ""}> ${esc(CONFIG.consentText)}</label>
      <p class="muted small">${esc(CONFIG.privacyNote)}</p>
    </div>
    <label class="btn big primary" id="pickbtn">+ Foto auswählen<input type="file" accept="image/*" hidden id="file"></label>
    <div id="pending"></div>
    <div class="mythumbs" id="mythumbs"></div>
  </main>`);
  const cb = v.querySelector("#consent");
  cb.onchange = () => { consent = cb.checked; updUpload(); };
  v.querySelector("#file").onchange = async (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    try {
      const data = await compressImage(f);
      showPending(data);
    } catch (err) { alert(err.message); }
  };
  setTimeout(updUpload, 0);
  return v;
}

function showPending(data) {
  const box = $("#pending");
  box.innerHTML = `<div class="card"><p><b>Wo soll der Text hin?</b></p><div class="editor"></div>
    <div class="row"><button class="ghost" id="pcancel">Abbrechen</button><button class="primary" id="psend">Hochladen</button></div></div>`;
  const editor = layoutEditor(box.querySelector(".editor"), data, DEFAULT_LAYOUT);
  pending = { id: randomId(), data, editor };
  $("#pickbtn").classList.add("hidden");
  box.querySelector("#pcancel").onclick = () => { pending = null; box.innerHTML = ""; updUpload(); };
  box.querySelector("#psend").onclick = () => {
    if (!consent) { alert("Bitte zuerst die Bestätigung oben ankreuzen."); return; }
    const layout = validLayout(pending.editor.layout);
    myUploads[pending.id] = { data: pending.data, layout };
    if (!send({ t: "upload", id: pending.id, data: pending.data, layout, consent: true })) alert("Keine Verbindung, bitte nochmals versuchen.");
    pending = null;
    box.innerHTML = "";
    updUpload();
  };
}

function updUpload() {
  const ids = view.uploads || [];
  const n = ids.length;
  const info = $("#upinfo");
  if (!info) return;
  info.textContent = `${n} von ${view.maxUploads} Fotos hochgeladen. Warte danach auf den Start.`;
  const pickBtn = $("#pickbtn");
  pickBtn.classList.toggle("disabled", !consent || n >= view.maxUploads);
  pickBtn.querySelector("input").disabled = !consent || n >= view.maxUploads;
  pickBtn.classList.toggle("hidden", !!pending);
  pickBtn.firstChild.textContent = n >= view.maxUploads ? "Maximum erreicht 🎉" : consent ? "+ Foto auswählen" : "Zuerst oben bestätigen";
  $("#mythumbs").innerHTML = ids
    .map((id) => `<div class="thumb" data-id="${id}">${myUploads[id] ? `<img src="${myUploads[id].data}">` : `<div class="noimg">📷</div>`}<button class="del">×</button></div>`)
    .join("");
  $$("#mythumbs .del").forEach((b) => (b.onclick = () => { const id = b.parentElement.dataset.id; delete myUploads[id]; send({ t: "unupload", id }); }));
}

// ---- Meme schreiben
let draftTimer = null;
function sWrite() {
  const r = view.round;
  const img = images[r.imgId];
  if (!img) return el(`<main class="p-center"><div class="spinner"></div><h2>Bild wird geladen…</h2></main>`);
  const slots = slotsOf(img.layout);
  const texts = (drafts[r.idx] ||= slots.map(() => ""));
  const v = el(`<main class="p-write">
    <div class="ptimer"><div class="ptimer-fill" id="ptf"></div><span id="pts"></span></div>
    <div class="round-label">Bild ${r.idx + 1} / ${r.total}</div>
    <div class="pmeme"></div>
    <div class="inputs">${slots.map((s, i) => `<label>${esc(s)}<textarea rows="2" maxlength="140" data-i="${i}" placeholder="Schreib was Lustiges…">${esc(texts[i] || "")}</textarea></label>`).join("")}</div>
    <button class="big primary" id="submit">Fertig ✅</button>
    <p class="muted center" id="wstate"></p>
  </main>`);
  const memeEl = renderMeme(img, texts, { placeholder: true });
  v.querySelector(".pmeme").appendChild(memeEl);
  v.querySelectorAll("textarea").forEach((ta) => {
    ta.addEventListener("input", () => {
      texts[+ta.dataset.i] = ta.value;
      updateTexts(memeEl, img.layout, texts, true);
      clearTimeout(draftTimer);
      draftTimer = setTimeout(() => send({ t: "draft", round: r.idx, texts }), 250);
    });
  });
  v.querySelector("#submit").onclick = () => {
    if (view.round.submitted) send({ t: "unsubmit", round: r.idx, texts });
    else {
      if (!texts.some((t) => t.trim())) { alert("Schreib zuerst etwas 😉"); return; }
      send({ t: "submit", round: r.idx, texts });
    }
  };
  setTimeout(updWrite, 0);
  return v;
}

function updWrite() {
  const b = $("#submit");
  if (!b || !view.round) return;
  const sub = view.round.submitted;
  const over = view.round.ending || localDeadline - Date.now() <= 0;
  b.textContent = sub ? "✏️ Doch noch ändern" : "Fertig ✅";
  b.classList.toggle("primary", !sub);
  b.classList.toggle("ghost", sub);
  b.disabled = over;
  $$(".inputs textarea").forEach((t) => (t.disabled = sub || over));
  $("#wstate").textContent = over ? "⏰ Zeit ist um!" : sub ? "Abgegeben! Warte auf die anderen…" : "";
}

// ---- Bewerten
function sVote() {
  const vt = view.vote;
  if (vt.reveal) return el(`<main class="p-center"><div class="big-emoji">👀</div><h2>Auflösung auf dem grossen Bildschirm!</h2></main>`);
  if (vt.mine) return el(`<main class="p-center"><div class="big-emoji">🤫</div><h2>Das ist dein Meme!</h2><p class="muted">Pokerface aufsetzen und nichts verraten.</p></main>`);
  const v = el(`<main class="p-vote">
    <div class="ptimer"><div class="ptimer-fill" id="vtf"></div></div>
    <h2>Wie lustig ist das?</h2>
    <p class="muted">Meme ${vt.idx + 1} von ${vt.total} · schau auf den grossen Bildschirm</p>
    <div class="vote-btns">${vt.options.map((o) => `<button data-v="${o.emoji}"><span>${o.emoji}</span>${esc(o.label)}</button>`).join("")}</div>
  </main>`);
  v.querySelectorAll("[data-v]").forEach((b) =>
    (b.onclick = () => {
      send({ t: "vote", round: view.round.idx, author: view.vote.author, value: b.dataset.v });
      view.vote.voted = b.dataset.v;
      updVote();
      navigator.vibrate?.(30);
    })
  );
  setTimeout(updVote, 0);
  return v;
}

function updVote() {
  $$(".vote-btns button").forEach((b) => b.classList.toggle("on", b.dataset.v === view.vote?.voted));
}

// ---- Rundenergebnis
function sResults() {
  const r = view.results || {};
  const txt = r.place
    ? `<div class="big-emoji">${r.place === 1 ? "🥇" : r.place === 2 ? "🥈" : r.place === 3 ? "🥉" : "🎈"}</div><h2>Platz ${r.place} von ${r.of}</h2><p>+${r.points} Punkte für dein Meme</p>`
    : `<div class="big-emoji">🦗</div><h2>Diesmal kein Meme von dir</h2>`;
  return el(`<main class="p-center">${txt}<p class="muted">Gesamt: ${view.me.score} Punkte</p><p class="muted">${r.last ? "Gleich kommt die Siegerehrung…" : "Gleich kommt das nächste Bild…"}</p></main>`);
}

// ---- Finale
function sFinal() {
  const f = view.final || {};
  const top = f.place && f.place <= 3;
  if (top) setTimeout(() => confetti(80), 300);
  return el(`<main class="p-center">
    <div class="big-emoji">${f.place === 1 ? "🏆" : f.place === 2 ? "🥈" : f.place === 3 ? "🥉" : "🎉"}</div>
    <h2>${f.place ? `Platz ${f.place} von ${f.of}` : "Danke fürs Mitspielen!"}</h2>
    <p>${f.score ?? 0} Punkte</p>
    <div class="bob">${avatarSVG(view.me.look, 120)}</div>
    <p class="quote">${esc(fill(CONFIG.finaleCake))}</p>
  </main>`);
}

// Timer-Balken auf dem Handy
setInterval(() => {
  if (!view) return;
  if (view.phase === "write" && view.round) {
    const left = Math.max(0, localDeadline - Date.now());
    const f = $("#ptf");
    if (f) f.style.width = (left / view.round.totalMs) * 100 + "%";
    const s = $("#pts");
    if (s) s.textContent = Math.ceil(left / 1000) + " s";
    if (left <= 0) updWrite();
  }
  if (view.phase === "vote" && view.vote) {
    const f = $("#vtf");
    if (f) f.style.width = (Math.max(0, voteLocalDeadline - Date.now()) / (CONFIG.voteSeconds * 1000)) * 100 + "%";
  }
}, 200);

keepAwake();
render(true);
