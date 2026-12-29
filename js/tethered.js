import { Climb, STEP, WIDTH, BODY, ROPE, METRE } from './tether-sim.js';
import { connect, newCode, isCode } from './net.js';
import { t, onLanguage, store } from './i18n.js';

const $ = (id) => document.getElementById(id);
const NAMES = ['red', 'yellow'];
const COLORS = ['#f2553d', '#ffc93c'];
const HEIGHT = 640;
const SEND_EVERY = 33;
const STALL_AFTER = 1200;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

let mode = 'menu'; // menu, invited, local, host or guest
let phase = 'idle'; // idle, climbing or over
let link = null;
let online = false;
let notice = '';
let climb = new Climb({ seed: 7, mine: [0, 1], leads: true });
let run = 0;
let sunk = -1;
let record = Number(store.get('tethered-best')) || 0;
let bestAtStart = record;
let inviteCode = new URLSearchParams(location.search).get('game');

/* Controls */
const KEYS = {
  KeyA: [0, 'left'], KeyD: [0, 'right'], KeyW: [0, 'jump'], KeyS: [0, 'hold'],
  Space: [0, 'jump'], ShiftLeft: [0, 'hold'],
  ArrowLeft: [1, 'left'], ArrowRight: [1, 'right'], ArrowUp: [1, 'jump'], ArrowDown: [1, 'hold'],
  ShiftRight: [1, 'hold'],
};
const pressed = new Set();
const touched = new Map(); // pointer id -> action

function inputs() {
  const sides = [{}, {}];
  for (const code of pressed) {
    const [side, action] = KEYS[code];
    sides[mode === 'local' ? side : climb.mine[0]][action] = true;
  }
  for (const action of touched.values()) sides[climb.mine[0]][action] = true;
  return sides;
}

addEventListener('keydown', (event) => {
  if (phase !== 'climbing' || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.code === 'KeyE' && !event.repeat) sendHeart(climb.mine[0]);
  if (!KEYS[event.code]) return;
  event.preventDefault();
  pressed.add(event.code);
});
addEventListener('keyup', (event) => pressed.delete(event.code));
addEventListener('blur', () => { pressed.clear(); touched.clear(); showTouches(); });

function showTouches() {
  const active = new Set(touched.values());
  document.querySelectorAll('[data-press]').forEach((el) => el.classList.toggle('down', active.has(el.dataset.press)));
}
const touchpad = $('touch');
function trackTouch(event) {
  // Look up what is under the finger, so it can slide between buttons.
  const action = document.elementFromPoint(event.clientX, event.clientY)?.closest?.('[data-press]')?.dataset.press;
  touched.set(event.pointerId, action ?? '');
  showTouches();
}
touchpad.addEventListener('pointerdown', (event) => {
  if (!event.target.closest('[data-press]')) return;
  event.preventDefault();
  if (event.target.hasPointerCapture?.(event.pointerId)) event.target.releasePointerCapture(event.pointerId);
  trackTouch(event);
});
addEventListener('pointermove', (event) => { if (touched.has(event.pointerId)) trackTouch(event); });
for (const type of ['pointerup', 'pointercancel']) {
  addEventListener(type, (event) => { if (touched.delete(event.pointerId)) showTouches(); });
}
touchpad.addEventListener('contextmenu', (event) => event.preventDefault());

/* Sound */
let audio;
let soundOn = store.get('sound') !== 'off';
const TUNES = {
  jump: [[300, 460, 0.09]], land: [[150, 90, 0.06]], brace: [[210, 190, 0.05]], grab: [[520, 660, 0.08]],
  boost: [[320, 900, 0.2]], vault: [[420, 1050, 0.18]], break: [[190, 70, 0.22]],
  sunk: [[320, 60, 0.7]], heart: [[660, 700, 0.09], [880, 930, 0.14]],
};
function sound(name) {
  if (!soundOn) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume();
    let at = audio.currentTime;
    for (const [from, to, length] of TUNES[name] ?? []) {
      const tone = audio.createOscillator();
      const volume = audio.createGain();
      tone.type = 'triangle';
      tone.frequency.setValueAtTime(from, at);
      tone.frequency.exponentialRampToValueAtTime(to, at + length);
      volume.gain.setValueAtTime(0.09, at);
      volume.gain.exponentialRampToValueAtTime(0.001, at + length);
      tone.connect(volume).connect(audio.destination);
      tone.start(at);
      tone.stop(at + length);
      at += length;
    }
  } catch { /* the game is fine without sound */ }
}

/* Running a climb */
let camera = 0;
let sparks = [];
let hearts = [];
let squash = [0, 0];
let shake = 0;
let sag = { x: WIDTH / 2, y: 0, vx: 0, vy: 0 };

function newClimb(options) {
  climb = new Climb(options);
  camera = 0;
  sparks = [];
  hearts = [];
  squash = [0, 0];
  shake = 0;
  sag = { x: WIDTH / 2, y: 0, vx: 0, vy: 0 };
  sunk = -1;
  bestAtStart = record;
  phase = 'climbing';
  notice = '';
  lastHeard = performance.now() + 3000; // allow a moment to get going
  lastSeen = -1;
  pressed.clear();
  document.activeElement?.blur?.();
  draw();
  $('stage').scrollIntoView({ block: 'nearest' });
}

function startRun() {
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  run++;
  newClimb({ seed, mine: mode === 'local' ? [0, 1] : [0], leads: true });
  climb.seed = seed;
  sendStart();
}

function finish(who, best) {
  if (phase !== 'climbing') return;
  phase = 'over';
  sunk = who;
  climb.best = Math.max(climb.best, best);
  record = Math.max(record, metres());
  store.set('tethered-best', record);
  if (!calm.matches) shake = 1;
  sound('sunk');
  draw();
}

const metres = () => Math.max(0, Math.floor(climb.best / METRE));

function sendHeart(who) {
  addHeart(who);
  link?.send({ t: 'heart' });
}
function addHeart(who) {
  if (hearts.length > 12) return;
  hearts.push({ who, age: 0, drift: Math.random() * 20 - 10 });
  sound('heart');
}

/* Network */
let lastHeard = 0;
let lastSent = 0;
let lastSeen = -1; // newest position packet
let sent = 0;
let echo = null; // their latest clock reading, returned to measure the delay
let lag = 0.04;

const stalled = () => mode !== 'local' && phase === 'climbing' && (!online || performance.now() - lastHeard > STALL_AFTER);

function sendStart() {
  const { t: clock, tide, best, bodies, tower, seed } = climb;
  link?.send({ t: 'start', r: run, seed, clock, tide, best, x: bodies[0].x, y: bodies[0].y, broken: [...tower.broken] });
}

function sendState(now) {
  if (!online || phase !== 'climbing' || now - lastSent < SEND_EVERY) return;
  lastSent = now;
  link.send({ t: 's', r: run, n: sent++, d: climb.pack(), c: now, e: echo ? [echo.c, now - echo.at] : null });
}

// Everything here comes from another browser, so check it before using it.
function receive(data) {
  if (!data || typeof data !== 'object') return;
  const num = Number.isFinite;
  const now = performance.now();
  if (data.t === 's') {
    if (data.r !== run || phase !== 'climbing' || !num(data.n) || data.n <= lastSeen) return;
    if (Array.isArray(data.e) && data.e.every(num)) {
      const trip = (now - data.e[0] - data.e[1]) / 1000;
      if (trip >= 0 && trip < 2) lag += (trip / 2 - lag) * 0.1;
    }
    if (climb.unpack(data.d, lag)) {
      lastSeen = data.n;
      lastHeard = Math.max(lastHeard, now);
      if (num(data.c)) echo = { c: data.c, at: now };
    }
  } else if (data.t === 'start' && mode === 'guest') {
    const ok = [data.r, data.seed, data.clock, data.tide, data.best, data.x, data.y].every(num) && data.y < 1e6;
    if (!ok || !Array.isArray(data.broken)) return;
    run = data.r;
    newClimb({ seed: data.seed, mine: [1], leads: false });
    if (data.clock > 0) {
      // Rejoining part way up: appear beside your partner.
      climb.t = climb.lastT = data.clock;
      climb.tide = data.tide;
      climb.best = data.best;
      climb.tower.grow(data.y);
      for (const body of climb.bodies) Object.assign(body, { x: data.x, y: data.y + 4, on: -1 });
      data.broken.slice(0, 5000).forEach(addBreak);
      climb.bodies[1].x += data.x < WIDTH / 2 ? 18 : -18;
      camera = data.y;
    }
  } else if (data.t === 'break') {
    if (data.r === run) addBreak([data.i, data.at]);
  } else if (data.t === 'sunk') {
    if (data.r === run && num(data.best)) finish(1 - climb.mine[0], Math.min(data.best, climb.best + 200));
  } else if (data.t === 'again') {
    if (mode === 'host' && phase === 'over' && data.r === run) startRun();
  } else if (data.t === 'heart' && phase !== 'idle') addHeart(1 - climb.mine[0]);
}

function addBreak(entry) {
  if (!Array.isArray(entry)) return;
  const [i, at] = entry;
  if (climb.tower.ledges[i]?.breaks && Number.isFinite(at)) climb.tower.broken.set(i, at);
}

function toMenu(key = '') {
  link?.close();
  link = null;
  online = false;
  mode = 'menu';
  phase = 'idle';
  notice = key;
  climb = new Climb({ seed: 7, mine: [0, 1], leads: true });
  camera = 0;
  hearts = [];
  sparks = [];
  inviteCode = null;
  $('link').value = '';
  history.replaceState(null, '', location.pathname);
  draw();
}

function goOnline(role, code) {
  const host = role === 'host';
  toMenu(host ? 'net.making' : 'net.connecting');
  mode = role;
  // Keep the code in the address, so reloading offers the same game again.
  if (!host) history.replaceState(null, '', `${location.pathname}?game=${code}`);
  draw();
  link = connect({ game: 'tethered', code, host, ordered: false }, {
    ready() {
      if (!host) return;
      const url = new URL(location.pathname, location.origin);
      url.searchParams.set('game', code);
      $('link').value = url.href;
      if (!online && phase === 'idle') notice = 'net.send';
      draw();
    },
    open() {
      online = true;
      notice = '';
      echo = null;
      lastSeen = -1;
      if (host) {
        if (phase === 'climbing') {
          lastHeard = performance.now() + 3000;
          climb.remote = null;
          sendStart();
        } else startRun();
      }
      draw();
    },
    message: receive,
    lost() {
      online = false;
      notice = host ? 'net.dropped' : 'net.lost';
      draw();
    },
    absent() { notice = 'net.absent'; draw(); },
    left: () => toMenu('net.left'),
    full: () => toMenu('net.full'),
    problem() { notice = 'net.problem'; draw(); },
  });
}

/* Page around the game */
let shownStatus = '';
function draw() {
  const playing = phase !== 'idle';
  document.body.classList.toggle('playing', playing);
  $('menu').hidden = mode !== 'menu';
  $('join-panel').hidden = mode !== 'invited';
  $('invite').hidden = mode !== 'host' || online || !$('link').value;
  $('leave').hidden = mode === 'menu' || mode === 'invited';
  touchpad.hidden = mode === 'local' || phase !== 'climbing';
  $('over').hidden = phase !== 'over';
  if (phase === 'over') {
    $('over-title').textContent = t(`te.sunk.${NAMES[sunk]}`);
    $('over-text').textContent = t(metres() > bestAtStart ? 'te.record' : 'te.result', { n: metres() });
    $('again').hidden = mode !== 'local' && !online;
  }
  $('sound').textContent = t(soundOn ? 'te.soundOn' : 'te.soundOff');
  document.title = t('te.pageTitle');
  drawStatus();
}

function drawStatus() {
  let text;
  if (notice) text = t(notice);
  else if (stalled()) text = t('te.waiting');
  else if (mode === 'invited') text = t('te.invited');
  else if (mode === 'menu') text = t('te.pick');
  else if (mode === 'local') text = t('te.both');
  else text = t(`te.you.${NAMES[mode === 'host' ? 0 : 1]}`);
  if (text !== shownStatus) $('status').textContent = shownStatus = text;
}

$('host').addEventListener('click', () => goOnline('host', newCode()));
$('local').addEventListener('click', () => { toMenu(); mode = 'local'; startRun(); });
$('join').addEventListener('click', () => goOnline('guest', inviteCode));
$('decline').addEventListener('click', () => toMenu());
$('leave').addEventListener('click', () => toMenu());
$('again').addEventListener('click', () => {
  if (mode === 'guest') link?.send({ t: 'again', r: run });
  else startRun();
});
$('heart').addEventListener('click', () => { if (phase === 'climbing') sendHeart(climb.mine[0]); });
$('sound').addEventListener('click', () => {
  soundOn = !soundOn;
  store.set('sound', soundOn ? 'on' : 'off');
  draw();
  sound('grab');
});
$('link').addEventListener('focus', (event) => event.target.select());
$('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('link').value);
    $('copy').textContent = t('copied');
    setTimeout(() => { $('copy').textContent = t('copy'); }, 2000);
  } catch {
    $('link').focus(); // selects it, ready to copy by hand
  }
});

/* Drawing */
const canvas = $('stage');
const ctx = canvas.getContext('2d');
const STARS = Array.from({ length: 70 }, (_, i) => [(i * 137.5) % WIDTH, (i * 263.7) % 900, 0.6 + (i % 4) * 0.4]);

function resize() {
  const scale = Math.min(2.5, devicePixelRatio || 1) * (canvas.clientWidth / WIDTH || 1);
  const w = Math.round(WIDTH * scale);
  if (canvas.width !== w) {
    canvas.width = w;
    canvas.height = Math.round(HEIGHT * scale);
  }
}

const up = (y) => HEIGHT * 0.62 - (y - camera); // world height to canvas

function burst(x, y, color, count, speed) {
  for (let i = 0; i < count && sparks.length < 160; i++) {
    const angle = Math.random() * Math.PI;
    sparks.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 0.8, age: 0, color });
  }
}

function handleEvents() {
  for (const e of climb.events) {
    if (e.type === 'land') {
      squash[e.who] = Math.min(0.45, e.speed / 1600);
      if (e.speed > 250) { sound('land'); burst(e.x, e.y, '#8fa3cf', 5, 60); }
      continue;
    }
    if (e.type === 'jump' || e.type === 'vault') squash[e.who] = -0.25;
    if (e.type === 'boost') { squash[e.who] = -0.4; burst(e.x, e.y, '#fff', 14, 150); }
    if (e.type === 'vault') burst(e.x, e.y, COLORS[e.who], 10, 130);
    if (e.type === 'break') {
      burst(e.x, e.y, '#8fa3cf', 8, 90);
      link?.send({ t: 'break', r: run, i: e.ledge, at: e.at });
    }
    if (e.type === 'sunk') {
      burst(e.x, climb.tide, '#7fb0ff', 30, 240);
      link?.send({ t: 'sunk', r: run, best: climb.best });
      finish(e.who, climb.best);
      continue;
    }
    sound(e.type);
  }
  climb.events.length = 0;
}

function wrap(text, width) {
  const lines = [''];
  for (const word of text.split(' ')) {
    const next = `${lines.at(-1)} ${word}`.trim();
    if (ctx.measureText(next).width > width && lines.at(-1)) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  return lines;
}

function drawHints() {
  ctx.fillStyle = '#a9b7d2';
  ctx.font = '500 16px Ubuntu, system-ui, sans-serif';
  ctx.textAlign = 'center';
  const { ledges } = climb.tower;
  for (const [text, y] of [
    ['te.hint.start', -92],
    ['te.hint.high', (ledges[2].y + ledges[3].y) / 2 + 30],
    ['te.hint.peg', ledges[6].y + 95],
  ]) {
    const at = up(y);
    if (at < -80 || at > HEIGHT + 80) continue;
    wrap(t(text), 330).forEach((line, i) => ctx.fillText(line, WIDTH / 2, at + i * 21));
  }
}

function drawTower(now) {
  const { tower } = climb;
  for (const ledge of tower.ledges) {
    const y = up(ledge.y);
    if (y < -20 || y > HEIGHT + 20) continue;
    const crack = tower.cracking(ledge, now);
    if (!tower.isSolid(ledge, now)) {
      ctx.globalAlpha = 0.12;
    }
    const jitter = crack ? Math.sin(now * 90) * 3 * crack : 0;
    const x = tower.xAt(ledge, now) + jitter - ledge.w / 2;
    ctx.fillStyle = ledge.kind === 'floor' ? '#2c3d6e' : ledge.amp ? '#5a86f0' : ledge.breaks ? '#8d7aa8' : '#3a62c9';
    ctx.beginPath();
    ctx.roundRect(x, y, ledge.w, ledge.kind === 'floor' ? 60 : 14, 5);
    ctx.fill();
    if (ledge.breaks) {
      ctx.strokeStyle = '#111c36';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let cx = x + 18; cx < x + ledge.w - 8; cx += 26) {
        ctx.moveTo(cx, y);
        ctx.lineTo(cx + 5, y + 7);
        ctx.lineTo(cx - 1, y + 14);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  tower.pegs.forEach((peg) => {
    const y = up(peg.y);
    if (y < -30 || y > HEIGHT + 30) return;
    ctx.strokeStyle = 'rgb(255 255 255 / .35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(peg.x, y, 15 + Math.sin(now * 3) * 2, 0, 7);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(peg.x, y, 7, 0, 7);
    ctx.fill();
  });
}

function drawRope(dt) {
  const [a, b] = climb.bodies;
  const gap = Math.hypot(a.x - b.x, a.y - b.y);
  const slack = Math.max(0, ROPE - gap);
  // The middle of the rope lags behind, which makes it swing and wobble.
  const aim = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - slack * 0.45 };
  sag.vx += ((aim.x - sag.x) * 160 - sag.vx * 11) * dt;
  sag.vy += ((aim.y - sag.y) * 160 - sag.vy * 11) * dt;
  sag.x += sag.vx * dt;
  sag.y += sag.vy * dt;
  if (Math.hypot(aim.x - sag.x, aim.y - sag.y) > 300) Object.assign(sag, aim, { vx: 0, vy: 0 });
  const mid = up(Math.max(sag.y, climb.tower.ledges[0].y - 4) + BODY.h * 0.4);
  ctx.strokeStyle = gap > ROPE + 12 ? '#fff' : '#d9c7a3';
  ctx.lineWidth = Math.max(2.5, 4 - Math.max(0, gap - ROPE) * 0.03);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(a.x, up(a.y + BODY.h * 0.4));
  ctx.quadraticCurveTo(sag.x, mid, b.x, up(b.y + BODY.h * 0.4));
  ctx.stroke();
}

function drawClimber(i, dt, now) {
  const b = climb.bodies[i];
  const other = climb.bodies[1 - i];
  squash[i] *= Math.exp(-11 * dt);
  const tall = BODY.h * (1 - squash[i]);
  const wide = BODY.w * (1 + squash[i] * 0.8);
  const x = b.x;
  const y = up(b.y);
  if (b.anchored) {
    // Arms: up to the peg, or braced into the ledge.
    ctx.strokeStyle = COLORS[i];
    ctx.lineWidth = 6;
    ctx.beginPath();
    for (const side of [-1, 1]) {
      ctx.moveTo(x + side * 9, y - tall * 0.5);
      if (b.peg >= 0) ctx.lineTo(x + side * 4, y - BODY.h - 3);
      else ctx.lineTo(x + side * 20, y - 2);
    }
    ctx.stroke();
  }
  ctx.fillStyle = COLORS[i];
  ctx.beginPath();
  ctx.roundRect(x - wide / 2, y - tall, wide, tall, 10);
  ctx.fill();
  if (phase === 'climbing' && mode !== 'local' && climb.mine[0] === i && climb.t < 6) {
    ctx.beginPath();
    ctx.moveTo(x, y - 40);
    ctx.lineTo(x - 7, y - 51);
    ctx.lineTo(x + 7, y - 51);
    ctx.fill();
  }
  const angle = Math.atan2(other.y - b.y, other.x - b.x);
  const falling = b.on < 0 && b.vy < -350;
  const blink = (now + i * 1.7) % 3.6 < 0.12;
  for (const side of [-1, 1]) {
    const ex = x + side * 5.5 + b.face * 2;
    const ey = y - tall * 0.64;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.ellipse(ex, ey, 4.6, blink ? 0.8 : falling ? 6 : 5, 0, 0, 7);
    ctx.fill();
    if (blink) continue;
    ctx.fillStyle = '#111c36';
    ctx.beginPath();
    ctx.arc(ex + Math.cos(angle) * 1.9, ey - Math.sin(angle) * 1.9, 2.3, 0, 7);
    ctx.fill();
  }
  ctx.fillStyle = ctx.strokeStyle = '#111c36';
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (falling) { ctx.arc(x + b.face * 2, y - tall * 0.26, 3.4, 0, 7); ctx.fill(); }
  else {
    ctx.arc(x + b.face * 2, y - tall * 0.36, 3.6, b.anchored ? 0 : 0.4, b.anchored ? 3.14 : 2.7);
    ctx.stroke();
  }
}

function drawTide(now) {
  const y = up(climb.tide);
  if (y > HEIGHT + 20) return;
  for (const [offset, color, speed] of [[-7, 'rgb(76 132 255 / .35)', 1.6], [0, 'rgb(31 79 196 / .82)', -1.1]]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, HEIGHT + 5);
    for (let x = 0; x <= WIDTH; x += 12) ctx.lineTo(x, y + offset + Math.sin(x * 0.035 + now * speed) * 6);
    ctx.lineTo(WIDTH, HEIGHT + 5);
    ctx.fill();
  }
}

function drawExtras(dt) {
  sparks = sparks.filter((s) => (s.age += dt) < 0.6);
  for (const s of sparks) {
    s.vy -= 500 * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    ctx.globalAlpha = 1 - s.age / 0.6;
    ctx.fillStyle = s.color;
    ctx.fillRect(s.x - 2, up(s.y) - 2, 4, 4);
  }
  hearts = hearts.filter((h) => (h.age += dt) < 1.6);
  ctx.textAlign = 'center';
  for (const h of hearts) {
    const b = climb.bodies[h.who];
    ctx.globalAlpha = Math.min(1, (1.6 - h.age) * 2);
    ctx.fillStyle = '#ff7f9f';
    ctx.font = `${22 + Math.min(1, h.age * 6) * 12}px system-ui, sans-serif`;
    ctx.fillText('\u2665\uFE0E', b.x + h.drift * h.age, up(b.y + 44 + h.age * 42));
  }
  ctx.globalAlpha = 1;
}

function drawHud() {
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fff';
  ctx.font = '700 30px Ubuntu, system-ui, sans-serif';
  ctx.fillText(t('te.height', { n: metres() }), 18, 42);
  ctx.font = '500 15px Ubuntu, system-ui, sans-serif';
  ctx.fillStyle = '#c6d1e6';
  if (record) ctx.fillText(t('te.best', { n: record }), 18, 64);
}

function render(dt) {
  resize();
  const scale = canvas.width / WIDTH;
  const now = climb.t;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fillStyle = '#0c1530';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  if (shake > 0.02) {
    shake *= Math.exp(-6 * dt);
    ctx.translate(Math.sin(performance.now() * 0.09) * 9 * shake, Math.cos(performance.now() * 0.11) * 7 * shake);
  }
  const middle = Math.max(0, (climb.bodies[0].y + climb.bodies[1].y) / 2);
  camera += (middle - camera) * (1 - Math.exp(-5 * dt));

  ctx.fillStyle = '#93a7d8';
  for (const [x, y, size] of STARS) ctx.fillRect(x, (y + camera * 0.15) % 900, size, size);
  if (bestAtStart > 0) {
    const y = up(bestAtStart * METRE);
    ctx.strokeStyle = 'rgb(255 201 60 / .55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 9]);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(WIDTH, y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (phase !== 'idle') drawHints();
  drawTower(now);
  drawRope(Math.min(dt, 1 / 40));
  drawClimber(1, dt, now);
  drawClimber(0, dt, now);
  drawTide(now);
  drawExtras(dt);
  if (phase !== 'idle') drawHud();
}

let previous = performance.now();
let spare = 0;
function frame(now) {
  const dt = Math.min(0.1, Math.max(0, (now - previous) / 1000));
  previous = now;
  if (phase === 'climbing' && !stalled()) {
    spare += dt;
    const sides = inputs();
    while (spare >= STEP && phase === 'climbing') {
      spare -= STEP;
      climb.step(sides);
      if (climb.events.length) handleEvents();
    }
  }
  sendState(performance.now());
  render(dt);
  drawStatus();
  requestAnimationFrame(frame);
}

if (isCode(inviteCode)) mode = 'invited';
onLanguage(draw);
requestAnimationFrame(frame);
