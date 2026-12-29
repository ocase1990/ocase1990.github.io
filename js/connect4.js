import { COLS, ROWS, newGame, turnOf, canPlay, play, replay } from './connect4-rules.js';
import { connect, newCode, isCode } from './net.js';
import { t, onLanguage } from './i18n.js';

const $ = (id) => document.getElementById(id);
const COLORS = ['red', 'yellow'];

let mode = 'menu'; // menu, invited, local, host or guest
let me = null; // 0 or 1 online, null otherwise
let link = null; // network link when online
let online = false; // is the other player connected right now?
let notice = ''; // text key that overrides the usual status line
let round = 0;
let score = [0, 0];
let ready = [false, false]; // who has asked for another round
let game = newGame();
let inviteCode = new URLSearchParams(location.search).get('game');

/* Board */
const columns = Array.from({ length: COLS }, (_, col) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'col';
  const cells = [];
  for (let row = ROWS - 1; row >= 0; row--) {
    cells[row] = document.createElement('span');
    cells[row].className = 'cell';
    button.append(cells[row]);
  }
  button.addEventListener('click', () => choose(col));
  button.addEventListener('keydown', (event) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (step) columns[(col + step + COLS) % COLS].button.focus();
  });
  $('board').append(button);
  return { button, cells };
});

const myTurn = () => mode === 'local' || (online && turnOf(game) === me);

function drawBoard() {
  const last = game.moves.at(-1);
  columns.forEach(({ button, cells }, col) => {
    const stack = game.cols[col];
    const open = mode !== 'menu' && mode !== 'invited' && myTurn() && canPlay(game, col);
    button.setAttribute('aria-disabled', String(!open));
    button.setAttribute('aria-label',
      stack.length
        ? t('c4.column', { n: col + 1, discs: stack.map((p) => t(COLORS[p])).join(', ') })
        : t('c4.columnEmpty', { n: col + 1 }));
    cells.forEach((cell, row) => {
      const player = stack[row];
      cell.classList.toggle('next', row === stack.length);
      let disc = cell.firstChild;
      if (player === undefined) { disc?.remove(); return; }
      if (!disc) {
        disc = document.createElement('i');
        cell.append(disc);
        disc.className = 'disc';
        if (col === last && row === stack.length - 1) {
          disc.classList.add('drop');
          disc.style.setProperty('--fall', ROWS - row);
        }
      }
      disc.dataset.p = player;
      disc.classList.toggle('win', game.line.some(([c, r]) => c === col && r === row));
    });
  });
}

function statusText() {
  if (notice) return t(notice);
  if (mode === 'menu') return t('c4.pick');
  if (mode === 'invited') return t('c4.invited');
  if (game.winner === 'draw') return again(t('c4.draw'));
  if (game.winner !== null) {
    if (mode === 'local') return t('c4.wins', { color: t(COLORS[game.winner]) });
    return again(t(game.winner === me ? 'c4.youWin' : 'c4.friendWins'));
  }
  if (mode === 'local') return t('c4.turn', { color: t(COLORS[turnOf(game)]) });
  return t(myTurn() ? `c4.yourTurn.${COLORS[me]}` : 'c4.friendTurn');
}

function again(text) {
  if (mode === 'local') return text;
  if (ready[me]) return `${text} ${t('c4.waitAgain')}`;
  if (ready[1 - me]) return `${text} ${t('c4.wantsAgain')}`;
  return text;
}

function draw() {
  const playing = mode === 'local' || mode === 'host' || mode === 'guest';
  const started = mode === 'local' || online || game.moves.length > 0 || round > 0;
  $('menu').hidden = mode !== 'menu';
  $('join-panel').hidden = mode !== 'invited';
  $('invite').hidden = mode !== 'host' || online || !$('link').value;
  $('leave').hidden = !playing;
  $('again').hidden = game.winner === null || !(mode === 'local' || (online && !ready[me]));
  $('score').hidden = !playing || !started;
  [0, 1].forEach((p) => {
    $(`name${p}`).textContent = me === null ? t(COLORS[p]) : `${t(COLORS[p])} (${t(p === me ? 'you' : 'friend')})`;
    $(`score${p}`).textContent = score[p];
  });
  const text = statusText();
  if ($('status').textContent !== text) $('status').textContent = text;
  drawBoard();
}

/* Playing */
function choose(col) {
  if (mode === 'menu') begin('local');
  if (mode === 'invited' || !myTurn() || !canPlay(game, col)) return;
  const n = game.moves.length;
  move(col);
  link?.send({ t: 'move', round, n, col });
}

function move(col) {
  if (!play(game, col)) return;
  if (game.winner === 0 || game.winner === 1) score[game.winner]++;
  draw();
}

function nextRound() {
  round++;
  ready = [false, false];
  game = newGame(round % 2); // take turns going first
  draw();
}

function askAgain(player) {
  if (game.winner === null) return;
  ready[player] = true;
  if (ready[0] && ready[1]) nextRound();
  else draw();
}

function begin(nextMode, player = null) {
  link?.close();
  link = null;
  mode = nextMode;
  me = player;
  online = false;
  notice = '';
  round = 0;
  score = [0, 0];
  ready = [false, false];
  game = newGame();
  draw();
}

function goOnline(role, code) {
  const host = role === 'host';
  begin(role, host ? 0 : 1);
  $('link').value = '';
  notice = host ? 'net.making' : 'net.connecting';
  draw();

  link = connect({ game: 'connect4', code, host }, {
    ready() {
      if (!host) return;
      const url = new URL(location.pathname, location.origin);
      url.searchParams.set('game', code);
      url.hash = 'play';
      $('link').value = url.href;
      if (!online) notice = game.moves.length || round ? notice : 'net.send';
      draw();
    },
    open() {
      online = true;
      if (host) {
        // The host's copy is the real one, so a returning guest catches up.
        ready = [false, false];
        notice = '';
        link.send({ t: 'sync', round, moves: game.moves, score });
      }
      draw();
    },
    message: receive,
    lost() {
      online = false;
      notice = host
        ? 'net.dropped'
        : 'net.lost';
      draw();
    },
    absent() {
      notice = 'net.absent';
      draw();
    },
    left: () => backToMenu('net.left'),
    full: () => backToMenu('net.full'),
    problem() {
      notice = 'net.problem';
      draw();
    },
  });
}

// Everything here comes from another browser, so check it before using it.
function receive(data) {
  if (!data || typeof data !== 'object') return;
  if (data.t === 'move') {
    if (data.round === round && data.n === game.moves.length && turnOf(game) !== me) move(data.col);
  } else if (data.t === 'again') {
    if (data.round === round) askAgain(1 - me);
  } else if (data.t === 'sync' && mode === 'guest') {
    const count = (n) => Number.isInteger(n) && n >= 0 && n < 10000;
    if (!count(data.round) || !Array.isArray(data.score) || data.score.length !== 2 || !data.score.every(count)) return;
    const synced = replay(data.round % 2, data.moves);
    if (!synced) return;
    ({ round } = data);
    score = [...data.score];
    ready = [false, false];
    game = synced;
    notice = '';
    draw();
  }
}

function backToMenu(key) {
  forgetInvite();
  begin('menu');
  notice = key;
  draw();
}

function forgetInvite() {
  inviteCode = null;
  history.replaceState(null, '', `${location.pathname}#play`);
}

/* Controls */
$('host').addEventListener('click', () => goOnline('host', newCode()));
$('local').addEventListener('click', () => begin('local'));
$('join').addEventListener('click', () => goOnline('guest', inviteCode));
$('decline').addEventListener('click', () => { forgetInvite(); begin('menu'); });
$('leave').addEventListener('click', () => { if (mode === 'guest') forgetInvite(); begin('menu'); });
$('again').addEventListener('click', () => {
  if (mode === 'local') return nextRound();
  link?.send({ t: 'again', round });
  askAgain(me);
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

if (isCode(inviteCode)) mode = 'invited';
onLanguage(draw);
