// ============================================================
//  SPIELLEITUNG (grosser Bildschirm)
//  Hier liegt der ganze Spielzustand. Die Handys bekommen
//  nur ihre persönliche "Ansicht" geschickt.
// ============================================================
import { CONFIG, fill } from "./config.js?v=202612052150";
import { createHost, makeCode, randomId, isLocal, keepAwake, OFFLINE_MS } from "./net.js?v=202612052150";
import { avatarSVG } from "./avatar.js?v=202612052150";
import { createTimer, TIMER_TYPES } from "./timers.js?v=202612052150";
import { renderMeme, compressImage, slotsOf, cleanLayout, PLAIN } from "./meme.js?v=202612052150";
import { $, $$, esc, el, shuffle, confetti } from "./util.js?v=202612052150";
import { qrSvg } from "./qr.js?v=202612052150";
import { bannerHTML, garlandStrip, FESTIVE_COLORS, howtoHTML } from "./festive.js?v=202612052150";

// ---------------------------------------------------------------- Zustand
document.documentElement.classList.add("theme-" + (CONFIG.theme || "elegant"));
const S = {
  phase: "lobby", // lobby | upload | write | vote | results | final
  settings: { rounds: CONFIG.defaultRounds, time: CONFIG.defaultTime, timer: CONFIG.defaultTimer, source: CONFIG.defaultSource || "players" },
  players: {}, // pid -> { pid, name, look, conn, lastSeen, score, laughs }
  conn2pid: {},
  images: {}, // id -> { id, data, story, owner }
  hostOrder: [],
  roundImgs: [],
  round: -1,
  rounds: [], // { imgId, memes: { pid: { texts, layout, submitted } }, order: [pid], votes: { author: { voter: value } }, points: { pid: n } }
  deadline: 0,
  voteIdx: 0,
  voteStart: 0,    // seit wann das aktuelle Meme bewertet wird
  nudged: {},      // wem die Bier-Erinnerung schon geschickt wurde
  revealAt: 0,     // alle haben bewertet -> kurz danach auflösen
  reveal: false,
  revealUntil: 0,
  endingWrite: false,
};

let code = sessionStorage.getItem("meme-room") || makeCode();
// Zweite Bildschirme (zeigen live dasselbe wie dieser Bildschirm)
const screens = new Map(); // connId -> Set(gesendete Bild-IDs)
let netState = { text: "Verbinde…", ok: null };
function showNet() {
  const s = $("#netstatus");
  if (!s) return;
  s.textContent = "● " + netState.text;
  s.className = netState.ok === true ? "good" : netState.ok === false ? "bad" : "wait";
}
let net;
let timer = null;
const app = $("#app");

// ---------------------------------------------------------------- Hilfen
const playersList = () => Object.values(S.players);
const isOnline = (p) => p.conn && Date.now() - p.lastSeen < OFFLINE_MS;
const onlinePlayers = () => playersList().filter(isOnline);
const curRound = () => S.rounds[S.round];
const voteOf = (v) => CONFIG.votes.find((x) => x.emoji === v);
// Bild + Layout eines bestimmten Memes
const memeImg = (r, pid) => ({ data: S.images[r.imgId].data, layout: r.memes[pid]?.layout });

function joinUrl() {
  const u = new URL("play.html", location.href);
  u.search = "";
  u.searchParams.set("room", code);
  if (isLocal) u.searchParams.set("local", "1");
  return u.toString();
}

function uniqueName(name, pid) {
  let base = String(name || "").trim().slice(0, 24) || "Gast";
  let n = base, i = 2;
  while (playersList().some((p) => p.pid !== pid && p.name.toLowerCase() === n.toLowerCase())) n = `${base} ${i++}`;
  return n;
}

// ---------------------------------------------------------------- Netzwerk
function startNet() {
  net = createHost(code, {
    onStatus: (text, ok) => { netState = { text, ok }; showNet(); },
    onOpen: () => {},
    onClose: (connId) => {
      screens.delete(connId);
      const pid = S.conn2pid[connId];
      delete S.conn2pid[connId];
      if (pid && S.players[pid] && S.players[pid].conn === connId) {
        S.players[pid].conn = null;
        refresh();
      }
    },
    onMessage: (connId, msg) => {
      try { handle(connId, msg); } catch (e) { console.error("Fehler bei Nachricht", msg, e); }
    },
  });
  net.ready.then((c) => {
    code = c;
    sessionStorage.setItem("meme-room", code);
    render();
  });
}

function handle(connId, msg) {
  if (!msg || typeof msg !== "object") return;
  let pid = S.conn2pid[connId];
  const p = pid && S.players[pid];
  if (p) p.lastSeen = Date.now();

  switch (msg.t) {
    case "ping":
      net.send(connId, { t: "pong" });
      return;

    case "screen-hello":
      screens.set(connId, new Set());
      pushMirror(true);
      return;

    case "hello": {
      pid = String(msg.pid || "").slice(0, 40);
      if (!pid) return;
      S.conn2pid[connId] = pid;
      const known = S.players[pid];
      if (known) {
        known.conn = connId;
        known.lastSeen = Date.now();
        // Bild der laufenden Runde nochmals schicken
        const r = curRound();
        if (r && (S.phase === "write" || S.phase === "vote")) sendImage(connId, r.imgId);
        refresh();
      } else {
        sendView(connId, null);
      }
      return;
    }

    case "join": {
      if (!pid) return;
      if (!S.players[pid] && playersList().length >= CONFIG.maxPlayers) {
        net.send(connId, { t: "error", text: "Das Spiel ist leider voll." });
        return;
      }
      const look = sanitizeLook(msg.look);
      const ex = S.players[pid];
      if (ex) {
        ex.name = uniqueName(msg.name, pid);
        ex.look = look;
      } else {
        S.players[pid] = { pid, name: uniqueName(msg.name, pid), look, conn: connId, lastSeen: Date.now(), score: 0, laughs: 0, joinedAt: Date.now() };
      }
      const r = curRound();
      if (r && (S.phase === "write" || S.phase === "vote")) sendImage(connId, r.imgId);
      refresh();
      return;
    }
  }

  if (!p) return; // ab hier nur für beigetretene Personen

  switch (msg.t) {
    case "upload": {
      if (S.phase !== "upload") return;
      const mine = Object.values(S.images).filter((i) => i.owner === pid);
      if (mine.length >= CONFIG.maxUploadsPerPlayer) return;
      if (typeof msg.data !== "string" || !msg.data.startsWith("data:image/") || msg.data.length > 3_000_000) return;
      if (!msg.consent) return;
      const id = "u-" + String(msg.id || randomId()).replace(/[^a-z0-9]/gi, "").slice(0, 20);
      if (S.images[id]) return;
      S.images[id] = { id, data: msg.data, story: String(msg.story || "").trim().slice(0, 500), owner: pid };
      refresh();
      return;
    }
    case "unupload": {
      const id = "u-" + String(msg.id || "").replace(/[^a-z0-9]/gi, "").slice(0, 20);
      const img = S.images[id];
      if (img && img.owner === pid && S.phase === "upload") { delete S.images[id]; refresh(); }
      return;
    }
    case "draft":
    case "submit":
    case "unsubmit": {
      const r = curRound();
      if (S.phase !== "write" || !r || msg.round !== S.round) return;
      const m = r.memes[pid] || (r.memes[pid] = { texts: [], layout: cleanLayout(null), submitted: false });
      if (msg.layout) m.layout = cleanLayout(msg.layout);
      const nSlots = slotsOf(m.layout).length;
      if (Array.isArray(msg.texts)) m.texts = msg.texts.slice(0, nSlots).map((s) => String(s ?? "").slice(0, 140));
      if (msg.t === "submit") m.submitted = true;
      if (msg.t === "unsubmit") m.submitted = false;
      if (msg.t !== "draft") {
        refresh();
        checkAllSubmitted();
      }
      return;
    }
    case "vote": {
      const r = curRound();
      if (S.phase !== "vote" || S.reveal || !r) return;
      // (kein Zeitlimit: es geht weiter, sobald alle bewertet haben)
      const author = r.order[S.voteIdx];
      if (msg.round !== S.round || msg.author !== author || author === pid) return;
      if (!voteOf(msg.value)) return;
      r.votes[author] = r.votes[author] || {};
      r.votes[author][pid] = msg.value;
      refresh();
      checkAllVoted();
      return;
    }
  }
}

function sanitizeLook(l) {
  l = l && typeof l === "object" ? l : {};
  const outfit = CONFIG.outfits.some((o) => o.id === l.outfit) ? l.outfit : null;
  if (!CONFIG.avatarCustomization) return { ...CONFIG.defaultLook, outfit };
  return {
    skin: Number.isInteger(l.skin) ? l.skin : CONFIG.defaultLook.skin,
    hair: typeof l.hair === "string" ? l.hair.slice(0, 12) : CONFIG.defaultLook.hair,
    hairColor: Number.isInteger(l.hairColor) ? l.hairColor : CONFIG.defaultLook.hairColor,
    outfit,
  };
}

function sendImage(connId, imgId) {
  const img = S.images[imgId];
  if (img) net.send(connId, { t: "image", id: img.id, data: img.data });
}

// Persönliche Ansicht für ein Handy
function viewFor(p) {
  const v = {
    t: "view",
    phase: S.phase,
    title: CONFIG.title,
    me: p ? { name: p.name, look: p.look, score: p.score } : null,
    source: S.settings.source,
    maxUploads: CONFIG.maxUploadsPerPlayer,
    playerCount: playersList().length,
    settings: { rounds: plannedRounds(), time: S.settings.time, source: S.settings.source, wifi: false },
  };
  if (!p) return v;
  if (S.phase === "upload") {
    v.uploads = Object.values(S.images).filter((i) => i.owner === p.pid).map((i) => i.id.slice(2));
  }
  const r = curRound();
  if (r && (S.phase === "write" || S.phase === "vote" || S.phase === "results")) {
    v.round = { idx: S.round, total: S.roundImgs.length, imgId: r.imgId };
  }
  if (S.phase === "write" && r) {
    const m = r.memes[p.pid];
    v.round.remainingMs = Math.max(0, S.deadline - Date.now());
    v.round.totalMs = S.settings.time * 1000;
    v.round.submitted = !!m?.submitted;
    v.round.texts = m?.texts || [];
    v.round.layout = m?.layout || null;
    v.round.ending = S.endingWrite;
  }
  if (S.phase === "vote" && r) {
    const author = r.order[S.voteIdx];
    v.vote = {
      idx: S.voteIdx,
      total: r.order.length,
      author,
      mine: author === p.pid,
      voted: r.votes[author]?.[p.pid] || null,
      reveal: S.reveal,
      layout: r.memes[author]?.layout,
      texts: r.memes[author]?.texts || [],
      options: CONFIG.votes.map((x) => ({ emoji: x.emoji, label: x.label })),
    };
  }
  if (S.phase === "story" && r) {
    const img = S.images[r.imgId];
    v.story = { mine: img.owner === p.pid };
  }
  if (S.phase === "results" && r) {
    const ranking = roundRanking(r);
    const idx = ranking.findIndex((x) => x.pid === p.pid);
    v.results = { points: r.points[p.pid] ?? null, place: idx >= 0 ? idx + 1 : null, of: ranking.length, last: S.round >= S.roundImgs.length - 1 };
  }
  if (S.phase === "final") {
    const board = scoreboard();
    v.final = { place: board.findIndex((x) => x.pid === p.pid) + 1, of: board.length, score: p.score };
  }
  return v;
}

function sendView(connId, p) { net.send(connId, viewFor(p)); }

function pushAll() {
  for (const p of playersList()) if (p.conn) sendView(p.conn, p);
  // Verbundene, die noch nicht beigetreten sind
  for (const [connId, pid] of Object.entries(S.conn2pid)) if (!S.players[pid]) sendView(connId, null);
}

// ---------------------------------------------------------------- Spielablauf
function availableImages() {
  if (S.settings.source === "host") return S.hostOrder.filter((id) => S.images[id]);
  return Object.values(S.images).filter((i) => i.owner !== "host").map((i) => i.id);
}

function startGame() {
  if (!playersList().length) return;
  if (S.settings.source === "players") {
    // Spieler-Bilder vom letzten Spiel entfernen
    for (const img of Object.values(S.images)) if (img.owner !== "host") delete S.images[img.id];
    S.phase = "upload";
    render();
    return;
  }
  beginRounds();
}

function beginRounds() {
  const imgs = availableImages();
  if (!imgs.length) return;
  for (const p of playersList()) { p.score = 0; p.laughs = 0; }
  // Bei Spieler-Bildern gut mischen, damit nicht alle von derselben Person nacheinander kommen
  let chosen;
  if (S.settings.source === "players") {
    const byOwner = {};
    for (const id of shuffle(imgs)) (byOwner[S.images[id].owner] ||= []).push(id);
    const lists = shuffle(Object.values(byOwner));
    chosen = [];
    while (lists.some((l) => l.length)) for (const l of lists) if (l.length) chosen.push(l.shift());
  } else {
    chosen = [...imgs];
  }
  S.roundImgs = chosen.slice(0, S.settings.rounds);
  S.rounds = [];
  S.round = -1;
  nextRound();
}

function nextRound() {
  S.round++;
  if (S.round >= S.roundImgs.length) return showFinal();
  const imgId = S.roundImgs[S.round];
  S.rounds[S.round] = { imgId, memes: {}, order: [], votes: {}, points: {} };
  S.phase = "write";
  S.endingWrite = false;
  S.deadline = Date.now() + S.settings.time * 1000;
  for (const p of playersList()) if (p.conn) sendImage(p.conn, imgId);
  render();
}

function checkAllSubmitted() {
  if (S.phase !== "write" || S.endingWrite) return;
  const r = curRound();
  const on = onlinePlayers();
  if (on.length && on.every((p) => r.memes[p.pid]?.submitted)) {
    // alle fertig: Kerzen schnell auspusten
    S.deadline = Math.min(S.deadline, Date.now() + 1200);
    pushAll();
  }
}

function endWrite() {
  if (S.endingWrite) return;
  S.endingWrite = true;
  pushAll(); // Handys schicken jetzt sofort ihren letzten Stand
  setTimeout(() => {
    const r = curRound();
    r.order = shuffle(Object.keys(r.memes).filter((pid) => S.players[pid] && r.memes[pid].texts.some((t) => t && t.trim())));
    S.endingWrite = false;
    if (!r.order.length) {
      S.phase = S.images[r.imgId].story ? "story" : "results";
      render();
      return;
    }
    S.phase = "vote";
    S.voteIdx = 0;
    startVoteItem();
  }, 1500);
}

function startVoteItem() {
  S.reveal = false;
  S.voteStart = Date.now();
  S.nudged = {};
  S.revealAt = 0;
  render();
  checkAllVoted();
}

// Wer noch nicht bewertet hat
function missingVoters() {
  const r = curRound();
  const author = r.order[S.voteIdx];
  const got = r.votes[author] || {};
  return eligibleVoters(author).filter((p) => !got[p.pid]);
}

// Nach X Sekunden: "Achtung, das Bier wird warm!" an alle, die noch nicht bewertet haben
function nudgeSlowVoters() {
  if (S.phase !== "vote" || S.reveal || S.revealAt) return;
  const since = Date.now() - S.voteStart;
  if (since < CONFIG.voteReminderSeconds * 1000) return;
  const round = Math.floor(since / (CONFIG.voteReminderSeconds * 1000)); // alle 30 s erneut
  for (const p of missingVoters()) {
    if (S.nudged[p.pid] === round) continue;
    S.nudged[p.pid] = round;
    if (p.conn) net.send(p.conn, { t: "nudge", text: CONFIG.voteReminderText });
  }
  renderVoteStatus();
}

function skipVoting() {
  if (S.phase === "vote" && !S.reveal) doReveal();
}

function eligibleVoters(author) {
  return onlinePlayers().filter((p) => p.pid !== author);
}

function checkAllVoted() {
  if (S.phase !== "vote" || S.reveal) return;
  const r = curRound();
  const author = r.order[S.voteIdx];
  const voters = eligibleVoters(author);
  const got = r.votes[author] || {};
  if (voters.every((p) => got[p.pid]) && !S.revealAt) S.revealAt = Date.now() + 700;
}

function doReveal() {
  const r = curRound();
  const author = r.order[S.voteIdx];
  const votes = r.votes[author] || {};
  let pts = 0;
  for (const [voter, v] of Object.entries(votes)) {
    pts += voteOf(v)?.points || 0;
    if (v === CONFIG.votes[0].emoji && S.players[voter]) S.players[voter].laughs++;
  }
  r.points[author] = pts;
  if (S.players[author]) S.players[author].score += pts;
  S.reveal = true;
  S.revealAt = 0;
  S.revealUntil = Date.now() + CONFIG.revealSeconds * 1000;
  render();
}

function afterReveal() {
  const r = curRound();
  S.voteIdx++;
  if (S.voteIdx >= r.order.length) {
    // Gibt es eine Geschichte zum Bild? Dann zuerst die, danach die Rangliste
    S.phase = S.images[r.imgId].story ? "story" : "results";
    render();
  } else startVoteItem();
}

function roundRanking(r) {
  return r.order.map((pid) => ({ pid, points: r.points[pid] || 0 })).sort((a, b) => b.points - a.points);
}

function scoreboard() {
  return playersList().map((p) => ({ pid: p.pid, score: p.score })).sort((a, b) => b.score - a.score);
}

function showFinal() {
  S.phase = "final";
  render();
}

function newGame() {
  S.phase = "lobby";
  S.round = -1;
  S.rounds = [];
  S.roundImgs = [];
  for (const p of playersList()) { p.score = 0; p.laughs = 0; }
  render();
}

// Tick: Zeit prüfen und Anzeigen aktualisieren
setInterval(() => {
  pushMirror();
}, 400);

setInterval(() => {
  const now = Date.now();
  if (S.phase === "write") {
    const left = Math.max(0, S.deadline - now);
    timer?.set(left / (S.settings.time * 1000), left / 1000);
    if (left <= 0 && !S.endingWrite) endWrite();
  } else if (S.phase === "vote") {
    if (!S.reveal) {
      if (S.revealAt && now >= S.revealAt) doReveal();
      else nudgeSlowVoters();
    } else if (now > S.revealUntil) afterReveal();
  }
}, 100);

// Online-Status regelmässig auffrischen
setInterval(() => {
  if (S.phase === "lobby" || S.phase === "upload") renderPlayers();
  if (S.phase === "write") { renderWriteStatus(); checkAllSubmitted(); }
  if (S.phase === "vote") { renderVoteStatus(); checkAllVoted(); }
}, 2000);

// ---------------------------------------------------------------- Darstellung
// ---- Spiegel für zweite Bildschirme
const imgIds = new Map(); // data-URL -> kurze ID
let lastMirror = "", lastMirrorAt = 0, mirrorTimer = null;
function pushMirror(force = false) {
  if (!screens.size) return;
  const now = Date.now();
  if (!force && now - lastMirrorAt < 350) {
    clearTimeout(mirrorTimer);
    mirrorTimer = setTimeout(() => pushMirror(), 360 - (now - lastMirrorAt));
    return;
  }
  lastMirrorAt = now;
  const imgs = {};
  const html = app.innerHTML.replace(/src="(data:image\/[^"]+)"/g, (_, data) => {
    let id = imgIds.get(data);
    if (!id) { id = "i" + imgIds.size; imgIds.set(data, id); }
    imgs[id] = data;
    return `src="" data-mid="${id}"`;
  });
  const payload = app.className + "|" + html;
  if (!force && payload === lastMirror) return;
  lastMirror = payload;
  for (const [connId, sent] of screens) {
    for (const [id, data] of Object.entries(imgs)) {
      if (!sent.has(id)) { net.send(connId, { t: "mirror-img", id, data }); sent.add(id); }
    }
    net.send(connId, { t: "mirror", cls: app.className, html });
  }
}
function mirrorEvent(ev) { for (const connId of screens.keys()) net.send(connId, ev); }

function refresh() {
  // kleine Änderungen: nur Teile neu zeichnen
  if (S.phase === "lobby" || S.phase === "upload") { renderPlayers(); renderUploads(); updateStartButton(); }
  if (S.phase === "write") renderWriteStatus();
  if (S.phase === "vote") renderVoteStatus();
  pushAll();
  pushMirror();
}

function render() {
  timer = null;
  app.className = "host phase-" + S.phase + (CONFIG.festive ? " is-festive" : "");
  const views = { lobby: viewLobby, upload: viewUpload, write: viewWrite, vote: viewVote, story: viewStory, results: viewResults, final: viewFinal };
  app.innerHTML = "";
  app.appendChild(header());
  app.appendChild(views[S.phase]());
  afterRender[S.phase]?.();
  pushAll();
  pushMirror(true);
}

function header() {
  const roundTxt = S.round >= 0 && !["lobby", "final", "upload"].includes(S.phase)
    ? `Runde ${S.round + 1} / ${S.roundImgs.length}` : "";
  const h = el(`<div class="head-wrap">${CONFIG.festive && S.phase !== "lobby" ? `<div class="host-garland">${garlandStrip()}</div>` : ""}<header class="topbar">
    <div class="brand">${esc(CONFIG.title)}</div>
    <div class="round">${roundTxt}</div>
    <div class="right">
      <span id="netstatus"></span>
      <span class="code">Code <b>${esc(code)}</b></span>
      <button class="ghost" id="fs" title="Vollbild">⛶</button>
    </div>
  </header></div>`);
  setTimeout(showNet, 0);
  h.querySelector("#fs").onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.());
  return h;
}

const seenChips = new Set();
function playerChip(p, extra = "") {
  const fresh = !seenChips.has(p.pid);
  seenChips.add(p.pid);
  return `<div class="chip ${isOnline(p) ? "" : "off"} ${fresh ? "new" : ""}" data-pid="${esc(p.pid)}">
    ${avatarSVG(p.look, 56)}
    <div class="chip-name">${esc(p.name)}</div>
    ${extra}
  </div>`;
}

// ---- Lobby
function viewLobby() {
  const v = el(`<main class="lobby">
    ${CONFIG.festive ? `<div class="lobby-banner">${bannerHTML()}</div>` : ""}
    <section class="card join">
      <h2>Mitspielen</h2>
      <div class="wifi-text hidden" id="wifitext"></div>
      <div class="qr-tabs hidden" id="qrtabs"><button type="button" data-s="0"><span class="qs-n">1</span>WLAN</button><button type="button" data-s="1"><span class="qs-n">2</span>Spiel</button></div>
      <div class="qr-steps" id="qrsteps">
        <div class="qr-step wifi-step hidden" id="wifistep">
          <div class="qs-head"><span class="qs-n">1</span>WLAN verbinden</div>
          <div id="qrwifi" class="qr"></div>
          <div class="qs-sub" id="wifiname"></div>
        </div>
        <div class="qr-step game-step">
          <div class="qs-head"><span class="qs-n" id="gamenum">2</span>Spiel beitreten</div>
          <div id="qr" class="qr"></div>
          <div class="qs-sub">Code <b>${esc(code)}</b></div>
        </div>
      </div>
      <div class="qr-progress hidden" id="qrprog"><i></i></div>
      <p class="muted" id="qrhint">Handy-Kamera auf den Code halten</p>
      <p class="screen-hint">📺 Zweiter Bildschirm? Dort <b>${esc(new URL("screen.html", location.href).href.replace(/^https?:\/\//, ""))}</b> öffnen und Code <b>${esc(code)}</b> eingeben.</p>
      <button class="ghost tiny ${CONFIG.showWifi === false ? "hidden" : ""}" id="wifiset">📶 WLAN-QR-Code</button>
    </section>
    <section class="card players">
      <h2>Dabei <span id="pcount"></span></h2>
      <div id="plist" class="plist"></div>
    </section>
    <section class="settings">
      <h3>⚙️ Einstellungen</h3>
      <label>Wer bringt die Bilder?
        <div class="seg" id="src">
          <button data-v="host">Ich (Spielleitung)</button>
          <button data-v="players">Die Teilnehmenden</button>
        </div>
      </label>
      <label>Anzahl Bilder/Runden
        <select id="rounds">${CONFIG.roundOptions.map((n) => `<option value="${n}">${n}</option>`).join("")}</select>
      </label>
      <label>Zeit pro Meme
        <select id="time">${CONFIG.timeOptions.map((n) => `<option value="${n}">${n} Sekunden</option>`).join("")}</select>
      </label>
      <label>Timer
        <select id="timer">${TIMER_TYPES.map((t) => `<option value="${t.id}">${t.label}</option>`).join("")}</select>
      </label>
      <div id="hostimgs"></div>
    </section>
    <section class="startbox">
      <button class="big primary" id="start">Los geht's!</button>
      <p class="muted" id="starthint"></p>
    </section>
    <section class="howto-wrap" id="howto"></section>
  </main>`);
  v.querySelector("#rounds").value = S.settings.rounds;
  v.querySelector("#time").value = S.settings.time;
  v.querySelector("#timer").value = S.settings.timer;
  v.querySelector("#rounds").onchange = (e) => { S.settings.rounds = +e.target.value; updateStartButton(); renderHowto(); pushAll(); };
  v.querySelector("#time").onchange = (e) => { S.settings.time = +e.target.value; renderHowto(); pushAll(); };
  v.querySelector("#timer").onchange = (e) => (S.settings.timer = e.target.value);
  v.querySelectorAll("#src button").forEach((b) => {
    b.classList.toggle("on", b.dataset.v === S.settings.source);
    b.onclick = () => {
      S.settings.source = b.dataset.v;
      v.querySelectorAll("#src button").forEach((x) => x.classList.toggle("on", x === b));
      renderUploads();
      updateStartButton();
      renderHowto();
      pushAll();
    };
  });
  v.querySelector("#start").onclick = startGame;
  return v;
}

// Anleitung mit den aktuellen Einstellungen (Runden = so viele, wie wirklich gespielt werden)
function plannedRounds() {
  const ni = S.settings.source === "host" ? availableImages().length : Infinity;
  return Math.max(1, Math.min(S.settings.rounds, ni || S.settings.rounds));
}
function renderHowto() {
  const box = $("#howto");
  if (box) box.innerHTML = howtoHTML({ rounds: plannedRounds(), time: S.settings.time, source: S.settings.source, wifi: !!getWifi() });
}

// ---- WLAN-QR-Code (Name und Passwort bleiben nur in diesem Browser gespeichert)
function getWifi() {
  if (CONFIG.showWifi === false) return null;
  let w = null;
  try { w = JSON.parse(localStorage.getItem("meme-wifi") || "null"); } catch {}
  if (w && w.ssid) return w;
  const c = CONFIG.wifi || {};
  return c.ssid ? { ssid: c.ssid, password: c.password || "" } : null;
}
function wifiQrText(w) {
  const e = (v) => String(v).replace(/([\\;,:"])/g, "\\$1");
  return w.password ? `WIFI:T:WPA;S:${e(w.ssid)};P:${e(w.password)};;` : `WIFI:T:nopass;S:${e(w.ssid)};;`;
}

function drawQR() {
  const box = $("#qr");
  if (!box) return;
  try { box.innerHTML = qrSvg(joinUrl()); }
  catch { box.innerHTML = `<div class="qr-fallback">Code<br><b>${esc(code)}</b></div>`; }
  const w = getWifi();
  const asQr = !!(w && CONFIG.wifiQr);
  const step = $("#wifistep");
  step.classList.toggle("hidden", !asQr);
  $("#qrsteps").classList.toggle("alt", asQr);
  $("#qrtabs").classList.toggle("hidden", !asQr);
  $("#qrprog").classList.toggle("hidden", !asQr);
  $$("#qrtabs button").forEach((b) => (b.onclick = () => showQrStep(+b.dataset.s, true)));
  if (asQr) showQrStep(qrStep, true); else clearInterval(qrTimer);
  $("#gamenum").textContent = w ? "2" : "";
  $("#gamenum").classList.toggle("hidden", !w);
  const wt = $("#wifitext");
  wt.classList.toggle("hidden", !(w && !asQr));
  if (w && !asQr) wt.innerHTML = `<span class="qs-n">1</span><div>Zuerst ins WLAN <b>${esc(w.ssid)}</b>${w.password ? `<br>Passwort <b>${esc(w.password)}</b>` : ""}</div>`;
  if (asQr) {
    try { $("#qrwifi").innerHTML = qrSvg(wifiQrText(w)); } catch { $("#qrwifi").innerHTML = `<div class="qr-fallback">WLAN<br><b>${esc(w.ssid)}</b></div>`; }
    $("#wifiname").innerHTML = `<b>${esc(w.ssid)}</b>${w.password ? `<br>Passwort <b>${esc(w.password)}</b>` : ""}`;
  }
  $("#qrhint").innerHTML = asQr
    ? `Der Code wechselt alle ${CONFIG.qrSwitchSeconds} Sekunden.<br><b>① WLAN</b> scannen und „Verbinden" tippen, dann warten und <b>② Spiel</b> scannen.`
    : "Handy-Kamera auf den Code halten";
  $("#wifiset").textContent = w ? "📶 WLAN ändern" : "📶 WLAN hinzufügen";
  $("#wifiset").onclick = openWifi;
}

// Abwechselnd WLAN- und Spiel-Code zeigen, damit die Kamera nie beide gleichzeitig sieht
let qrStep = 0, qrTimer = null;
function showQrStep(n, restart = false) {
  qrStep = n;
  const steps = [$("#wifistep"), $(".game-step")];
  if (!steps[0] || !steps[1]) { clearInterval(qrTimer); return; }
  steps.forEach((el, i) => el.classList.toggle("active", i === n));
  $$("#qrtabs button").forEach((b, i) => b.classList.toggle("on", i === n));
  const bar = $("#qrprog i");
  if (bar) { bar.style.animation = "none"; void bar.offsetWidth; bar.style.animation = `qrprog ${CONFIG.qrSwitchSeconds}s linear`; }
  if (restart) {
    clearInterval(qrTimer);
    qrTimer = setInterval(() => { if (!$("#qrsteps")) return clearInterval(qrTimer); showQrStep(1 - qrStep); }, CONFIG.qrSwitchSeconds * 1000);
  }
}

function openWifi() {
  const w = getWifi() || { ssid: "", password: CONFIG.wifi?.password || "" };
  const modal = el(`<div class="modal"><div class="modal-box">
    <h2>📶 WLAN-QR-Code</h2>
    <p class="muted">Wer diesen Code scannt, wird automatisch mit deinem Hotspot oder WLAN verbunden. Name und Passwort werden nur in diesem Browser gespeichert.</p>
    <label class="field">WLAN- bzw. Hotspot-Name<input id="wssid" value="${esc(w.ssid)}" placeholder="z.B. iPhone von Theri" autocomplete="off"></label>
    <label class="field">Passwort <small class="muted">(leer lassen, wenn es keines gibt)</small><input id="wpass" value="${esc(w.password)}" autocomplete="off"></label>
    <p class="muted small">Tipp iPhone: Den Namen findest du unter Einstellungen → Allgemein → Info → Name, das Passwort unter Einstellungen → Persönlicher Hotspot.</p>
    <div class="row">${getWifi() ? `<button class="ghost" id="wdel">Entfernen</button>` : ""}<button class="ghost" id="wcancel">Abbrechen</button><button class="primary" id="wsave">Speichern</button></div>
  </div></div>`);
  document.body.appendChild(modal);
  modal.querySelector("#wssid").focus();
  modal.querySelector("#wcancel").onclick = () => modal.remove();
  modal.querySelector("#wdel")?.addEventListener("click", () => { localStorage.removeItem("meme-wifi"); modal.remove(); drawQR(); renderHowto(); pushAll(); });
  modal.querySelector("#wsave").onclick = () => {
    const ssid = modal.querySelector("#wssid").value.trim();
    if (!ssid) { modal.querySelector("#wssid").focus(); return; }
    localStorage.setItem("meme-wifi", JSON.stringify({ ssid, password: modal.querySelector("#wpass").value }));
    modal.remove();
    drawQR();
    renderHowto();
    pushAll();
  };
}

function renderPlayers() {
  const list = $("#plist");
  if (!list) return;
  const ps = playersList().sort((a, b) => a.joinedAt - b.joinedAt);
  const pc = $("#pcount");
  if (pc) pc.textContent = ps.length ? `(${ps.length})` : "";
  if (!ps.length) {
    list.innerHTML = `<p class="muted big-muted">Noch niemand da… ${esc(fill("{name}"))} ist wohl nicht der Einzige, der sich Zeit lässt.</p>`;
    return;
  }
  list.innerHTML = ps
    .map((p) => {
      let extra = `<button class="kick" title="Entfernen">×</button>`;
      if (S.phase === "upload") {
        const n = Object.values(S.images).filter((i) => i.owner === p.pid).length;
        extra = `<div class="badge">${n} / ${CONFIG.maxUploadsPerPlayer} 📷</div>`;
      }
      return playerChip(p, extra);
    })
    .join("");
  list.querySelectorAll(".kick").forEach((b) =>
    b.addEventListener("click", () => {
      const pid = b.closest(".chip").dataset.pid;
      const p = S.players[pid];
      if (p && confirm(`${p.name} entfernen?`)) {
        if (p.conn) net.send(p.conn, { t: "kicked" });
        delete S.players[pid];
        for (const img of Object.values(S.images)) if (img.owner === pid) delete S.images[img.id];
        refresh();
      }
    })
  );
}

function renderUploads() {
  const box = $("#hostimgs");
  if (!box) return;
  if (S.settings.source !== "host") {
    box.innerHTML = `<p class="muted">Nach dem Start kann jede Person 1 bis ${CONFIG.maxUploadsPerPlayer} Fotos hochladen. Ein einziges Foto reicht auch.</p>`;
    return;
  }
  const ids = S.hostOrder.filter((id) => S.images[id]);
  box.innerHTML = `<div class="imgs-head">Deine Bilder (${ids.length})
      <label class="btn">+ Bilder hinzufügen<input type="file" accept="image/*" multiple hidden id="addimgs"></label>
    </div>
    <div class="thumbs">${ids
      .map((id, i) => `<div class="thumb" data-id="${id}"><img src="${S.images[id].data}"><span class="n">${i + 1}</span>
        ${S.images[id].story ? `<span class="lay">📖</span>` : ""}
        <button class="del" title="Löschen">×</button></div>`)
      .join("")}</div>
    ${ids.length ? `<p class="muted">Bild antippen, um die Geschichte dahinter aufzuschreiben (optional). Wo der Text hinkommt, entscheiden alle selbst beim Schreiben.</p>` : ""}`;
  box.querySelector("#addimgs").onchange = async (e) => {
    const files = [...e.target.files];
    for (const f of files) {
      try {
        const data = await compressImage(f);
        const id = "h-" + randomId();
        S.images[id] = { id, data, story: "", owner: "host" };
        S.hostOrder.push(id);
      } catch (err) { alert(err.message); }
    }
    renderUploads();
    updateStartButton();
    renderHowto();
    pushAll();
  };
  box.querySelectorAll(".thumb").forEach((t) => {
    t.querySelector(".del").onclick = (e) => {
      e.stopPropagation();
      delete S.images[t.dataset.id];
      S.hostOrder = S.hostOrder.filter((x) => x !== t.dataset.id);
      renderUploads();
      updateStartButton();
    };
    t.onclick = () => openEditor(t.dataset.id);
  });
}

// Geschichte zum Bild (wird nach dem Bewerten gezeigt)
function openEditor(id) {
  const img = S.images[id];
  const modal = el(`<div class="modal"><div class="modal-box">
    <h2>Was steckt hinter dem Foto?</h2>
    <p class="muted">Optional. Wird gezeigt, nachdem alle Memes zu diesem Bild bewertet sind.</p>
    <img class="story-thumb" src="${img.data}" alt="">
    <textarea id="story" rows="4" maxlength="500" placeholder="z.B. Das war an der Fasnacht 2019, als Adi …">${esc(img.story || "")}</textarea>
    <div class="row"><button class="ghost" id="cancel">Abbrechen</button><button class="primary" id="save">Speichern</button></div>
  </div></div>`);
  document.body.appendChild(modal);
  modal.querySelector("#story").focus();
  modal.querySelector("#cancel").onclick = () => modal.remove();
  modal.querySelector("#save").onclick = () => {
    img.story = modal.querySelector("#story").value.trim().slice(0, 500);
    modal.remove();
    renderUploads();
  };
}

function updateStartButton() {
  const b = $("#start");
  if (!b) return;
  const hint = $("#starthint");
  const np = playersList().length;
  let ok = np > 0, msg = "";
  if (S.phase === "lobby" && S.settings.source === "host") {
    const ni = availableImages().length;
    if (!ni) { ok = false; msg = "Lade zuerst mindestens ein Bild hoch."; }
    else if (ni < S.settings.rounds) msg = `Du hast ${ni} Bilder, also gibt es ${ni} Runden.`;
  }
  if (S.phase === "upload") {
    const ni = availableImages().length;
    if (!ni) { ok = false; msg = "Warte, bis die ersten Fotos da sind."; }
    else msg = `${ni} Fotos da. Gespielt werden ${Math.min(ni, S.settings.rounds)} Runden.`;
  }
  if (!np) msg = "Warte auf Mitspielende…";
  b.disabled = !ok;
  if (hint) hint.textContent = msg;
}

// ---- Upload-Phase (Teilnehmende laden hoch)
function viewUpload() {
  const v = el(`<main class="upload">
    <section class="card center">
      <h1>📸 Fotos hochladen</h1>
      <p class="lead">Jetzt kann jede Person auf dem Handy <b>1 bis ${CONFIG.maxUploadsPerPlayer} Fotos</b> hochladen. Ein einziges Foto reicht auch.</p>
      <div id="plist" class="plist"></div>
      <div id="upcount" class="muted"></div>
      <button class="big primary" id="start">Fertig, los geht's!</button>
      <p class="muted" id="starthint"></p>
      <button class="ghost" id="back">← Zurück</button>
    </section>
  </main>`);
  v.querySelector("#start").onclick = beginRounds;
  v.querySelector("#back").onclick = () => { S.phase = "lobby"; render(); };
  return v;
}

// ---- Schreiben
function viewWrite() {
  const r = curRound();
  const img = S.images[r.imgId];
  const v = el(`<main class="write">
    <div class="stage"></div>
    <aside>
      <div id="timerbox"></div>
      <h3>Fertig <span id="donecount"></span></h3>
      <div id="donelist" class="donelist"></div>
    </aside>
  </main>`);
  v.querySelector(".stage").appendChild(renderMeme({ data: img.data, layout: PLAIN }));
  return v;
}

function renderWriteStatus() {
  const box = $("#donelist");
  if (!box) return;
  const r = curRound();
  const ps = onlinePlayers();
  const done = ps.filter((p) => r.memes[p.pid]?.submitted);
  $("#donecount").textContent = `${done.length} / ${ps.length}`;
  box.classList.toggle("few", ps.length <= 5);
  box.innerHTML = ps
    .map((p) => {
      const m = r.memes[p.pid];
      const cls = m?.submitted ? "done" : m?.texts?.some((t) => t) ? "typing" : "";
      return `<div class="mini ${cls}">${avatarSVG(p.look, 34)}<span>${esc(p.name)}</span><i>${m?.submitted ? "✅" : cls ? "✍️" : "🤔"}</i></div>`;
    })
    .join("");
}

// ---- Bewerten
function viewVote() {
  const r = curRound();
  const author = r.order[S.voteIdx];
  const m = r.memes[author];
  const p = S.players[author];
  const v = el(`<main class="vote ${S.reveal ? "revealed" : ""}">
    <div class="stage"></div>
    <aside>
      <div class="vote-count">Meme ${S.voteIdx + 1} / ${r.order.length}</div>
      ${S.reveal ? "" : `<p class="lead">Jetzt auf dem Handy bewerten!</p><div id="votestatus" class="donelist"></div><p id="beer" class="beer hidden"></p><button class="ghost small-btn" id="skip">Trotzdem weiter</button>`}
      ${S.reveal ? revealHtml(r, author, p) : ""}
    </aside>
  </main>`);
  v.querySelector(".stage").appendChild(renderMeme(memeImg(r, author), m.texts));
  v.querySelector("#skip")?.addEventListener("click", skipVoting);
  return v;
}

function revealHtml(r, author, p) {
  const votes = Object.values(r.votes[author] || {});
  const tally = CONFIG.votes.map((x) => `<div class="tally"><span>${x.emoji}</span><b>${votes.filter((v) => v === x.emoji).length}</b></div>`).join("");
  return `<div class="reveal">
    <div class="by">Von</div>
    ${p ? avatarSVG(p.look, 110) : ""}
    <div class="who">${esc(p?.name || "?")}</div>
    <div class="tallies">${tally}</div>
    <div class="pts">+${r.points[author] || 0} Punkte</div>
  </div>`;
}

function renderVoteStatus() {
  const box = $("#votestatus");
  if (!box) return;
  const r = curRound();
  const author = r.order[S.voteIdx];
  const got = r.votes[author] || {};
  box.classList.toggle("few", eligibleVoters(author).length <= 5);
  const slow = Date.now() - S.voteStart >= CONFIG.voteReminderSeconds * 1000;
  box.innerHTML = eligibleVoters(author)
    .map((p) => `<div class="mini ${got[p.pid] ? "done" : ""}">${avatarSVG(p.look, 34)}<span>${esc(p.name)}</span><i>${got[p.pid] ? "✅" : slow ? "🍺" : "…"}</i></div>`)
    .join("");
  const beer = $("#beer");
  if (beer) {
    const miss = missingVoters();
    beer.classList.toggle("hidden", !(slow && miss.length));
    beer.innerHTML = `🍺 ${esc(CONFIG.voteReminderText)}<br><small>Wir warten noch auf: ${miss.map((p) => esc(p.name)).join(", ")}</small>`;
  }
}

// ---- Hintergrund-Geschichte zum Bild
function viewStory() {
  const r = curRound();
  const img = S.images[r.imgId];
  const owner = S.players[img.owner];
  const v = el(`<main class="story">
    <div class="story-img"></div>
    <div class="story-text">
      <p class="eyebrow">Die Geschichte zum Bild</p>
      <h1>${esc(CONFIG.storyTitle)}</h1>
      <blockquote>${esc(img.story)}</blockquote>
      ${owner ? `<div class="story-by">${avatarSVG(owner.look, 44)}<span>erzählt von <b>${esc(owner.name)}</b></span></div>` : ""}
      <button class="big primary" id="next">Weiter zur Rangliste →</button>
    </div>
  </main>`);
  v.querySelector(".story-img").appendChild(renderMeme({ data: img.data, layout: PLAIN }));
  v.querySelector("#next").onclick = () => { S.phase = "results"; render(); };
  return v;
}

// ---- Rundenergebnis
function boardHtml(title) {
  return `<h3>${title}</h3>` + scoreboard()
    .map((x, i) => `<div class="board-row"><span>${i + 1}.</span>${avatarSVG(S.players[x.pid].look, 28)}<b>${esc(S.players[x.pid].name)}</b><span class="pts">${x.score}</span></div>`)
    .join("");
}

function viewResults() {
  const r = curRound();
  const ranking = roundRanking(r);
  const last = S.round >= S.roundImgs.length - 1;
  const medals = ["🥇", "🥈", "🥉"];
  const top = ranking.slice(0, 3);
  const v = el(`<main class="results">
    <h1>Runde ${S.round + 1}: Die lustigsten Memes</h1>
    <div class="res-wrap">
      <div>
        ${ranking.length ? "" : `<p class="lead center">Niemand hat etwas geschrieben 🦗</p>`}
        <div class="rank-grid n${top.length}"></div>
      </div>
      <div class="board card"></div>
    </div>
    <div class="center"><button class="big primary" id="next">${last ? "🏆 Zur Siegerehrung" : "Nächstes Bild →"}</button></div>
  </main>`);
  const grid = v.querySelector(".rank-grid");
  top.forEach((x, i) => {
    const p = S.players[x.pid];
    const card = el(`<div class="rank-card ${i === 0 ? "first" : ""}">
      <div class="rank-head"><span class="place">${medals[i]}</span>${p ? avatarSVG(p.look, 40) : ""}<b>${esc(p?.name || "?")}</b><span class="pts">+${x.points}</span></div>
    </div>`);
    card.appendChild(renderMeme(memeImg(r, x.pid), r.memes[x.pid].texts));
    grid.appendChild(card);
  });
  if (ranking.length > 3) {
    grid.appendChild(el(`<div class="rank-rest">${ranking.slice(3).map((x, i) => `<span>${i + 4}. ${esc(S.players[x.pid]?.name || "?")} +${x.points}</span>`).join("")}</div>`));
  }
  v.querySelector(".board").innerHTML = boardHtml("Gesamtstand");
  v.querySelector("#next").onclick = nextRound;
  return v;
}

// ---- Finale
function viewFinal() {
  const board = scoreboard();
  const P = (i) => (board[i] ? S.players[board[i].pid] : null);
  const pod = (i, cls) => {
    const p = P(i);
    if (!p) return `<div class="pod ${cls} empty"></div>`;
    return `<div class="pod ${cls}">${avatarSVG(p.look, i === 0 ? 110 : 84)}<div class="pname">${esc(p.name)}</div><div class="ppts">${board[i].score} Punkte</div><div class="block">${i + 1}</div></div>`;
  };
  // Statistiken
  let best = null;
  S.rounds.forEach((r) => {
    for (const pid of r.order) {
      const pts = r.points[pid] || 0;
      if (!best || pts > best.pts) best = { pts, pid, r };
    }
  });
  const laugher = playersList().sort((a, b) => b.laughs - a.laughs)[0];
  const byOutfit = {};
  for (const p of playersList()) {
    if (!p.look.outfit) continue;
    const o = (byOutfit[p.look.outfit] ||= { sum: 0, n: 0 });
    o.sum += p.score; o.n++;
  }
  const topOutfit = Object.entries(byOutfit).sort((a, b) => b[1].sum / b[1].n - a[1].sum / a[1].n)[0];
  const outfitInfo = topOutfit && CONFIG.outfits.find((o) => o.id === topOutfit[0]);

  const v = el(`<main class="final">
    <div class="final-grid">
      <div class="final-left">
        <div class="final-cake"><div id="timerbox"></div></div>
        ${CONFIG.festive ? `<div class="hb">${bannerHTML({ compact: true, garland: false })}</div>` : `<h2 class="hb">${esc(fill(CONFIG.finaleCake))}</h2>`}
        <h1 class="title">${esc(fill(CONFIG.finaleTitle))}</h1>
        <p class="lead">${esc(fill(CONFIG.finaleSubtitle))}</p>
        <div class="podium">${pod(1, "second")}${pod(0, "first")}${pod(2, "third")}</div>
      </div>
      <div class="final-right">
        <div class="stats"></div>
        <div class="board card"></div>
        <div class="center"><button class="ghost" id="again">Neues Spiel mit denselben Leuten</button></div>
      </div>
    </div>
  </main>`);
  const stats = v.querySelector(".stats");
  if (best && best.pts > 0) {
    const card = el(`<div class="stat wide"><h3>😂 Meme des Abends</h3><p>von <b>${esc(S.players[best.pid]?.name || "?")}</b> mit ${best.pts} Punkten</p></div>`);
    card.appendChild(renderMeme(memeImg(best.r, best.pid), best.r.memes[best.pid].texts));
    stats.appendChild(card);
  }
  if (laugher && laugher.laughs > 0) stats.appendChild(el(`<div class="stat"><h3>🤣 Lachsack des Abends</h3><p><b>${esc(laugher.name)}</b> hat ${laugher.laughs}× 😂 verteilt</p></div>`));
  if (outfitInfo && Object.keys(byOutfit).length > 1) stats.appendChild(el(`<div class="stat"><h3>${outfitInfo.emoji} Lustigste Truppe</h3><p>Die Leute aus „${esc(outfitInfo.label)}" holten im Schnitt am meisten Punkte</p></div>`));
  v.querySelector(".board").innerHTML = boardHtml("Schlussrangliste");
  v.querySelector("#again").onclick = newGame;
  return v;
}

const afterRender = {
  lobby() { drawQR(); renderPlayers(); renderUploads(); updateStartButton(); renderHowto(); },
  upload() { renderPlayers(); updateStartButton(); },
  write() {
    timer = createTimer(S.settings.timer, $("#timerbox"), { candles: CONFIG.candles });
    timer.set(1, S.settings.time);
    renderWriteStatus();
  },
  vote() { renderVoteStatus(); },
  final() {
    const t = createTimer("cake", $("#timerbox"), { candles: CONFIG.candles, label: String(CONFIG.age || "") });
    t.set(0, null);
    const colors = CONFIG.festive ? FESTIVE_COLORS : null;
    setTimeout(() => t.lightAll().then(() => {
      $(".final")?.classList.add("lit");
      confetti(160, colors); mirrorEvent({ t: "confetti", n: 160 });
      setTimeout(() => { confetti(120, colors); mirrorEvent({ t: "confetti", n: 120 }); }, 2500);
    }), 600);
  },
};

// Tastatur: Enter/Leertaste = Hauptknopf
document.addEventListener("keydown", (e) => {
  if (e.target.matches("input, textarea, select")) return;
  if (e.key === "Enter" || e.key === " ") {
    const b = $("#next") || (S.phase === "upload" ? $("#start") : null) || (S.phase === "vote" ? $("#skip") : null);
    if (b && !b.disabled) { e.preventDefault(); b.click(); }
  }
});

window.addEventListener("beforeunload", (e) => {
  if (S.phase !== "lobby" || playersList().length) { e.preventDefault(); e.returnValue = ""; }
});

// Für Tests
window.__S = S;
window.__CONFIG = CONFIG;

startNet();
keepAwake();
render();
