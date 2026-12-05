import { CONFIG } from "./config.js?v=202612052150";
// ============================================================
//  NETZWERK
//  Die Spielleitung (Laptop/TV) ist der "Server". Die Handys
//  verbinden sich direkt per WebRTC (PeerJS) mit ihr.
//  Mit ?local=1 läuft alles über BroadcastChannel in einem
//  Browser (zum Testen mit mehreren Tabs, ganz ohne Internet).
// ============================================================

const PREFIX = "adimeme-v1-";
const PING_MS = 3000;
export const OFFLINE_MS = 12000;

export const isLocal = new URLSearchParams(location.search).has("local");

const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export function makeCode(len = 5) {
  let s = "";
  const r = crypto.getRandomValues(new Uint8Array(len));
  for (const b of r) s += CODE_CHARS[b % CODE_CHARS.length];
  return s;
}
export function randomId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");
}

// Verbindungs-Server (STUN/TURN). TURN leitet weiter, wenn Handy und Laptop
// in verschiedenen Netzen sind (fremdes WLAN, mobile Daten).
let iceCache = null;
async function iceServers() {
  if (iceCache) return iceCache;
  const list = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun.relay.metered.ca:80" },
    // Weiterleitungs-Server von PeerJS (Standard der Bibliothek)
    { urls: ["turn:eu-0.turn.peerjs.com:3478", "turn:us-0.turn.peerjs.com:3478"], username: "peerjs", credential: "peerjsp" },
    // Öffentliche Reserve von Open Relay (Ports 80/443, kommen auch durch strenge Firewalls)
    { urls: ["turn:openrelay.metered.ca:80", "turn:openrelay.metered.ca:443", "turn:openrelay.metered.ca:443?transport=tcp"], username: "openrelayproject", credential: "openrelayproject" },
  ];
  const t = CONFIG.turn || {};
  try {
    if (t.credentialsUrl) {
      const r = await fetch(t.credentialsUrl);
      const extra = await r.json();
      if (Array.isArray(extra)) list.push(...extra);
    }
  } catch (e) { console.warn("TURN-Zugangsdaten konnten nicht geladen werden", e); }
  if (Array.isArray(t.servers)) list.push(...t.servers.filter((x) => x && x.urls));
  iceCache = list;
  return list;
}
// Warten, bis der Verbindungs-Baustein (PeerJS) geladen ist (max. 15 s)
function waitForPeer(ms = 15000) {
  return new Promise((res) => {
    const t0 = Date.now();
    (function check() {
      if (typeof Peer !== "undefined" || Date.now() - t0 > ms) return res(typeof Peer !== "undefined");
      setTimeout(check, 100);
    })();
  });
}

async function peerOptions() {
  return { debug: 1, config: { iceServers: await iceServers() } };
}
export function hasTurn() {
  const t = CONFIG.turn || {};
  return !!(t.credentialsUrl || (Array.isArray(t.servers) && t.servers.some((x) => x && x.urls && x.username)));
}

// ---------------------------------------------------------------- HOST
// handlers: onMessage(connId, msg), onOpen(connId), onClose(connId), onStatus(text, ok)
export function createHost(code, handlers) {
  return isLocal ? localHost(code, handlers) : peerHost(code, handlers);
}

function peerHost(code, h) {
  const conns = new Map(); // connId -> DataConnection
  let peer;
  let destroyed = false;
  let currentCode = code;

  const api = {
    get code() { return currentCode; },
    send(connId, msg) {
      const c = conns.get(connId);
      if (c && c.open) {
        try { c.send(msg); } catch (e) { console.warn("send failed", e); }
      }
    },
    broadcast(msg) { for (const id of conns.keys()) api.send(id, msg); },
    drop(connId) { const c = conns.get(connId); if (c) c.close(); conns.delete(connId); },
    destroy() { destroyed = true; peer && peer.destroy(); },
  };

  let opts = null;
  async function start(resolve) {
    await waitForPeer();
    opts ||= await peerOptions();
    if (typeof Peer === "undefined") {
      h.onStatus?.("Verbindungs-Baustein (PeerJS) konnte nicht geladen werden. Ist der Laptop online?", false);
      return;
    }
    h.onStatus?.("Verbinde mit dem Vermittlungsdienst…", null);
    // eslint-disable-next-line no-undef
    peer = new Peer(PREFIX + currentCode, opts);
    peer.on("open", () => { h.onStatus?.("Bereit für Handys", true); resolve?.(currentCode); resolve = null; });
    peer.on("connection", (conn) => {
      const connId = conn.connectionId;
      conn.on("open", () => { conns.set(connId, conn); h.onOpen?.(connId); });
      conn.on("data", (msg) => h.onMessage(connId, msg));
      conn.on("close", () => { conns.delete(connId); h.onClose?.(connId); });
      conn.on("error", () => { conns.delete(connId); h.onClose?.(connId); });
    });
    peer.on("disconnected", () => {
      if (destroyed) return;
      h.onStatus?.("Verbindung zum Vermittlungsserver unterbrochen, versuche erneut…", false);
      setTimeout(() => { if (!destroyed && !peer.destroyed) peer.reconnect(); }, 1500);
    });
    peer.on("error", (err) => {
      console.warn("peer error", err.type, err);
      if (err.type === "unavailable-id" && resolve) {
        // Code schon vergeben -> neuen nehmen
        peer.destroy();
        currentCode = makeCode();
        start(resolve);
      } else if (err.type === "network" || err.type === "server-error" || err.type === "socket-error" || err.type === "socket-closed") {
        h.onStatus?.("Vermittlungsdienst nicht erreichbar. Versuche erneut…", false);
        setTimeout(() => { if (!destroyed && peer && !peer.destroyed && peer.disconnected) peer.reconnect(); }, 3000);
      } else if (err.type === "browser-incompatible") {
        h.onStatus?.("Dieser Browser kann keine direkten Verbindungen. Bitte Chrome, Safari oder Edge nehmen.", false);
      } else {
        h.onStatus?.("Verbindungsfehler: " + err.type, false);
      }
    });
  }

  api.ready = new Promise((resolve) => start(resolve));
  return api;
}

function localHost(code, h) {
  const ch = new BroadcastChannel(PREFIX + code);
  const known = new Set();
  ch.onmessage = (e) => {
    const { to, from, data, kind } = e.data;
    if (to !== "host") return;
    if (kind === "open") { known.add(from); h.onOpen?.(from); return; }
    if (kind === "close") { known.delete(from); h.onClose?.(from); return; }
    if (!known.has(from)) { known.add(from); h.onOpen?.(from); }
    h.onMessage(from, data);
  };
  // so tun, als wäre es asynchron
  setTimeout(() => h.onStatus?.("Lokaler Testmodus", true), 0);
  return {
    code,
    ready: Promise.resolve(code),
    send(connId, msg) { ch.postMessage({ to: connId, from: "host", data: msg }); },
    broadcast(msg) { for (const id of known) ch.postMessage({ to: id, from: "host", data: msg }); },
    drop(connId) { known.delete(connId); },
    destroy() { ch.close(); },
  };
}

// ---------------------------------------------------------------- CLIENT
// handlers: onMessage(msg), onStatus(state) state: "connecting"|"open"|"lost"
// onOpen() wird bei jeder (Wieder-)Verbindung aufgerufen
export function createClient(code, handlers) {
  return isLocal ? localClient(code, handlers) : peerClient(code, handlers);
}

function peerClient(code, h) {
  let peer = null;
  let conn = null;
  let closed = false;
  let retryTimer = null;
  let lastHostMsg = Date.now();

  function setStatus(s) { h.onStatus?.(s); }

  let clientOpts = null;
  async function connect() {
    if (closed) return;
    await waitForPeer();
    clientOpts ||= await peerOptions();
    clearTimeout(retryTimer);
    setStatus("connecting");
    if (typeof Peer === "undefined") { h.onError?.("Der Verbindungs-Baustein konnte nicht geladen werden. Hast du Internet?"); scheduleRetry(); return; }
    if (!peer || peer.destroyed) {
      // eslint-disable-next-line no-undef
      peer = new Peer(clientOpts);
      peer.on("open", openConn);
      peer.on("error", (err) => {
        console.warn("peer error", err.type);
        const why = {
          "peer-unavailable": "Das Spiel mit diesem Code wurde nicht gefunden. Ist die Seite der Spielleitung noch offen?",
          network: "Der Vermittlungsdienst ist nicht erreichbar. Hast du Internet?",
          "server-error": "Der Vermittlungsdienst antwortet nicht. Kurz warten, es wird automatisch erneut versucht.",
          "browser-incompatible": "Dieser Browser kann keine direkten Verbindungen. Bitte Safari oder Chrome nehmen.",
        }[err.type] || "Verbindungsfehler (" + err.type + ")";
        h.onError?.(why);
        if (err.type === "peer-unavailable") { scheduleRetry(); return; }
        try { peer.destroy(); } catch {}
        scheduleRetry();
      });
      peer.on("disconnected", () => { if (!closed && !peer.destroyed) setTimeout(() => peer.reconnect(), 1000); });
    } else if (peer.disconnected) {
      peer.reconnect(); // der "open"-Listener oben baut die Verbindung danach neu auf
    } else {
      openConn();
    }
  }

  function openConn() {
    if (closed) return;
    if (conn) { try { conn.close(); } catch {} }
    const c = peer.connect(PREFIX + code, { reliable: true });
    conn = c;
    const timeout = setTimeout(() => { if (!c.open) { try { c.close(); } catch {} scheduleRetry(); } }, 8000);
    c.on("open", () => {
      clearTimeout(timeout);
      lastHostMsg = Date.now();
      setStatus("open");
      h.onOpen?.();
    });
    c.on("data", (msg) => { lastHostMsg = Date.now(); if (msg && msg.t === "pong") return; h.onMessage(msg); });
    c.on("close", () => { if (conn === c) scheduleRetry(); });
    c.on("error", () => { if (conn === c) scheduleRetry(); });
  }

  function scheduleRetry() {
    if (closed) return;
    setStatus("lost");
    clearTimeout(retryTimer);
    retryTimer = setTimeout(connect, 2000);
  }

  // Ping + Erkennen, wenn die Verbindung still gestorben ist (z.B. Handy war gesperrt)
  setInterval(() => {
    if (conn && conn.open) {
      try { conn.send({ t: "ping" }); } catch {}
      if (Date.now() - lastHostMsg > OFFLINE_MS) { try { conn.close(); } catch {} scheduleRetry(); }
    }
  }, PING_MS);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && !(conn && conn.open)) connect();
  });

  connect();
  return {
    send(msg) { if (conn && conn.open) { try { conn.send(msg); return true; } catch {} } return false; },
    get open() { return !!(conn && conn.open); },
    close() { closed = true; peer && peer.destroy(); },
  };
}

function localClient(code, h) {
  const ch = new BroadcastChannel(PREFIX + code);
  const me = "c-" + randomId();
  let lastHostMsg = Date.now();
  let open = false;
  ch.onmessage = (e) => {
    const { to, data } = e.data;
    if (to !== me) return;
    lastHostMsg = Date.now();
    if (!open) { open = true; h.onStatus?.("open"); }
    if (data && data.t === "pong") return;
    h.onMessage(data);
  };
  const send = (msg) => { ch.postMessage({ to: "host", from: me, data: msg }); return true; };
  setTimeout(() => {
    ch.postMessage({ to: "host", from: me, kind: "open" });
    open = true;
    h.onStatus?.("open");
    h.onOpen?.();
  }, 50);
  setInterval(() => send({ t: "ping" }), PING_MS);
  window.addEventListener("beforeunload", () => ch.postMessage({ to: "host", from: me, kind: "close" }));
  return { send, get open() { return open; }, close() { ch.close(); } };
}

// ---------------------------------------------------------------- Bildschirm wach halten
export async function keepAwake() {
  try {
    if ("wakeLock" in navigator) {
      let lock = await navigator.wakeLock.request("screen");
      document.addEventListener("visibilitychange", async () => {
        if (document.visibilityState === "visible") {
          try { lock = await navigator.wakeLock.request("screen"); } catch {}
        }
      });
    }
  } catch {}
}
