// Links two browsers over WebRTC. PeerJS's free public server only introduces
// them; game messages then travel between the browsers. No account or backend needed.
const LIB = 'https://cdnjs.cloudflare.com/ajax/libs/peerjs/1.5.5/peerjs.min.js';
const LIB_HASH = 'sha512-XEKeWX+mI3Ov+tg2evDlVQFzVOIp4T8J3cNcCEPaEUGpxJV3eZaN8rHuvnFPvQpGJBHPmrozJDMpm2xcDvtmyQ==';
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const PING_MS = 3000;
const SILENT_MS = 12000;
const RETRY_MS = 3000;
const CONNECT_MS = 15000;

const randomId = (length) =>
  Array.from(crypto.getRandomValues(new Uint32Array(length)), (n) => ALPHABET[n % ALPHABET.length]).join('');

export const newCode = () => randomId(8);
export const isCode = (code) => /^[a-z0-9]{8}$/.test(code ?? '');

let library;
function loadLibrary() {
  library ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    Object.assign(script, { src: LIB, integrity: LIB_HASH, crossOrigin: 'anonymous', onload: resolve });
    script.onerror = () => {
      library = undefined;
      script.remove();
      reject(new Error('Could not load PeerJS'));
    };
    document.head.append(script);
  });
  return library;
}

// Survives a reload, so the same friend can get their seat back.
function guestId() {
  let id = sessionStorage.getItem('guest');
  if (!id) sessionStorage.setItem('guest', (id = randomId(16)));
  return id;
}

/**
 * game: keeps different games' invite codes apart.
 * ordered: false lets fast games skip waiting for a late message.
 * handlers: ready(), open(), message(data), lost(), absent(), left(), full(), problem()
 * Returns { send(data), close() }.
 */
export function connect({ game, code, host, ordered = true }, handlers) {
  const address = `caseyog-${game}-${code}`;
  let peer;
  let active = null; // the connection currently in use
  let seat = null; // host only: which guest is playing
  let lastHeard = 0;
  let pending = null; // guest only: a connection still being set up
  let attemptedAt = 0;
  let closed = false;
  let failed = false;

  const emit = (name, data) => { if (!closed) handlers[name]?.(data); };

  function drop(conn) {
    if (conn !== active) return;
    active = null;
    conn.close();
    emit('lost');
  }

  function use(conn) {
    const old = active;
    active = conn;
    if (old && old !== conn) old.close();
    lastHeard = Date.now();
    emit('open');
  }

  function listen(conn) {
    conn.on('data', (data) => {
      if (conn !== active && data?.t !== 'full') return;
      lastHeard = Date.now();
      if (data?.t === 'ping') return;
      if (data?.t === 'bye') {
        if (host) return drop(conn);
        emit('left');
        return close();
      }
      if (data?.t === 'full') {
        if (!host) { emit('full'); close(); }
        return;
      }
      emit('message', data);
    });
    conn.on('close', () => drop(conn));
    conn.on('error', () => drop(conn));
  }

  function dial() {
    if (closed || active || !peer?.open) return;
    // One attempt at a time, or two links could race each other.
    pending?.close();
    attemptedAt = Date.now();
    const conn = peer.connect(address, { reliable: ordered, metadata: { guest: guestId() } });
    pending = conn ?? null;
    if (!conn) return;
    listen(conn);
    conn.on('open', () => {
      if (closed || conn !== pending) return conn.close();
      pending = null;
      use(conn);
    });
  }

  function welcome(conn) {
    const guest = conn.metadata?.guest;
    listen(conn);
    conn.on('open', () => {
      if (closed) return conn.close();
      if (active && guest !== seat) {
        conn.send({ t: 'full' });
        setTimeout(() => conn.close(), 1000);
        return;
      }
      seat = guest;
      use(conn);
    });
  }

  function start() {
    peer = host ? new window.Peer(address) : new window.Peer();
    peer.on('open', () => {
      failed = false;
      emit('ready');
      if (!host) dial();
    });
    if (host) peer.on('connection', welcome);
    peer.on('error', (error) => {
      // The host's page may be asleep while they send the link, so keep trying.
      if (error.type === 'peer-unavailable') {
        pending = null;
        emit('absent');
        return;
      }
      if (!active && !failed) { failed = true; emit('problem'); }
    });
  }

  function tick() {
    if (closed || !peer) return;
    if (peer.destroyed) start();
    else if (peer.disconnected) peer.reconnect();
    if (active) {
      if (Date.now() - lastHeard > SILENT_MS) drop(active);
      else if (active.open) active.send({ t: 'ping' });
    } else if (!host && Date.now() - attemptedAt > (pending ? CONNECT_MS : RETRY_MS)) {
      dial();
    }
  }

  const timer = setInterval(tick, PING_MS);
  const onVisible = () => { if (!document.hidden) tick(); };
  document.addEventListener('visibilitychange', onVisible);

  function close() {
    if (closed) return;
    closed = true;
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onVisible);
    const conn = active;
    active = null;
    if (conn?.open) conn.send({ t: 'bye' });
    // Give the goodbye a moment to leave before tearing down.
    setTimeout(() => peer?.destroy(), 200);
  }

  loadLibrary().then(() => { if (!closed) start(); }, () => emit('problem'));

  return {
    send: (data) => { if (active?.open) active.send(data); },
    close,
  };
}
