// Tethered: physics, tower and networking maths. No DOM, so it can be tested alone.
// Units are pixels and seconds, y points up, and a body's x/y is the middle of its feet.
export const WIDTH = 480;
export const STEP = 1 / 120;
export const ROPE = 190;
export const BODY = { w: 26, h: 30 };
export const METRE = 50;

const GRAVITY = 1500;
const WALK = 190;
const JUMP = 620;
const BOOST = 880; // jumping from beside a partner who is holding on
const PEG_REACH = 44;
const BREAK_AFTER = 0.8;
const BREAK_FOR = 3;

/* Tower */

function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

// Both players build the same tower from the same seed.
export class Tower {
  constructor(seed) {
    this.next = random(seed);
    this.ledges = [{ i: 0, kind: 'floor', x: WIDTH / 2, y: 0, w: WIDTH, amp: 0, rate: 0, phase: 0 }];
    this.pegs = [];
    this.broken = new Map(); // ledge index -> time it was stepped on
  }

  // How to reach a ledge from the one below: step, high (needs a boost) or peg.
  add() {
    const r = this.next;
    const i = this.ledges.length;
    const from = this.ledges[i - 1];
    const hard = Math.min(1, from.y / 5000);
    let kind = 'step';
    if (i === 3) kind = 'high';
    else if (i === 7) kind = 'peg';
    else if (i > 4 && from.kind === 'step' && !from.amp && !from.breaks) {
      const roll = r();
      if (roll < 0.2) kind = 'high';
      else if (roll < 0.36) kind = 'peg';
    }
    const side = from.x < 150 ? 1 : from.x > WIDTH - 150 ? -1 : r() < 0.5 ? -1 : 1;
    const ledge = { i, kind, amp: 0, rate: 0, phase: 0, breaks: false };
    let shift;
    if (kind === 'step') {
      ledge.y = from.y + 78 + r() * 24;
      ledge.w = 130 - hard * 40 + r() * 20;
      shift = 60 + r() * 70;
      const twist = r();
      if (i > 8 && twist < 0.18 + hard * 0.15) {
        ledge.amp = 35 + r() * 30;
        ledge.rate = 1.1 + hard * 0.6;
        ledge.phase = r() * 6.28;
        shift = 40 + r() * 30;
      } else if (i > 10 && twist > 0.85 - hard * 0.15) ledge.breaks = true;
    } else if (kind === 'high') {
      ledge.y = from.y + 180;
      ledge.w = 150;
      shift = r() * 50;
    } else {
      const peg = { x: clamp(from.x + side * r() * 40, 90, WIDTH - 90), y: from.y + 200, ledge: i };
      this.pegs.push(peg);
      ledge.peg = peg;
      ledge.y = from.y + 262;
      ledge.w = 150;
      shift = 60;
    }
    const base = ledge.peg ? ledge.peg.x : from.x;
    const room = ledge.w / 2 + ledge.amp + 8;
    ledge.x = clamp(base + side * shift, room, WIDTH - room);
    this.ledges.push(ledge);
    // Ledges you launch from get extra width so there is room for two.
    if (kind !== 'step' && from.i > 0) {
      from.w = Math.max(from.w, 150);
      from.x = clamp(from.x, 83, WIDTH - 83);
    }
  }

  // Always a few ledges ahead, because adding one can widen the one below it.
  grow(y) {
    while (this.ledges.length < 4 || this.ledges.at(-4).y < y + 900) this.add();
  }

  xAt(ledge, t) { return ledge.x + (ledge.amp ? ledge.amp * Math.sin(t * ledge.rate + ledge.phase) : 0); }

  isSolid(ledge, t) {
    const at = this.broken.get(ledge.i);
    return at === undefined || t < at + BREAK_AFTER || t > at + BREAK_AFTER + BREAK_FOR;
  }

  // 0 when fine, rising to 1 as it gives way.
  cracking(ledge, t) {
    const at = this.broken.get(ledge.i);
    return at === undefined || t < at || t > at + BREAK_AFTER ? 0 : (t - at) / BREAK_AFTER;
  }
}

/* Climbers */

function newBody(x, y) {
  return {
    x, y, vx: 0, vy: 0, face: 1,
    on: 0, // ledge index, or -1 in the air
    peg: -1,
    anchored: false,
    reeling: false,
    len: ROPE,
    coyote: 0, buffer: 0, wasJump: false, boosted: false, pegWait: 0, reelWait: 0,
  };
}

export const NO_INPUT = { left: false, right: false, jump: false, hold: false };

export class Climb {
  /**
   * mine: which climbers this browser controls ([0, 1] when sharing a keyboard).
   * leads: whether this browser runs the clock and the tide.
   */
  constructor({ seed, mine, leads }) {
    this.tower = new Tower(seed);
    this.tower.grow(0);
    this.mine = mine;
    this.leads = leads;
    this.t = 0;
    this.lastT = 0;
    this.tide = -300;
    this.best = 0;
    this.sunk = -1;
    this.bodies = [newBody(WIDTH / 2 - 40, 0), newBody(WIDTH / 2 + 40, 0)];
    this.bodies[1].face = -1;
    this.remote = null;
    this.events = []; // { type, x, y, who, ledge } for sound, dust and the network
  }

  emit(type, who, extra) {
    const { x, y } = this.bodies[who];
    this.events.push({ type, who, x, y, ...extra });
  }

  step(inputs) {
    this.lastT = this.t;
    this.t += STEP;
    this.moveTide();
    this.bodies.forEach((body, i) => {
      if (this.mine.includes(i)) this.stepBody(i, inputs[i] ?? NO_INPUT);
      else this.stepRemote(body);
    });
    const low = Math.min(this.bodies[0].y, this.bodies[1].y);
    this.best = Math.max(this.best, low);
    this.tower.grow(Math.max(this.bodies[0].y, this.bodies[1].y));
    for (const i of this.mine) {
      if (this.sunk < 0 && this.bodies[i].y + BODY.h * 0.6 < this.tide) {
        this.sunk = i;
        this.emit('sunk', i);
      }
    }
  }

  tideSpeed() { return this.t < 10 ? 0 : Math.min(42, 14 + (this.t - 10) * 0.14); }

  moveTide() {
    this.tide += this.tideSpeed() * STEP;
    // Never let the climbers get so far ahead that the tide stops mattering.
    if (this.leads) this.tide = Math.max(this.tide, Math.min(this.bodies[0].y, this.bodies[1].y) - 620);
  }

  stepBody(i, input) {
    const b = this.bodies[i];
    const p = this.bodies[1 - i];
    const { tower, t } = this;
    const wasOn = b.on;
    b.pegWait -= STEP;
    b.reelWait -= STEP;
    b.coyote -= STEP;
    b.buffer = input.jump && !b.wasJump ? 0.1 : b.buffer - STEP;
    b.wasJump = input.jump;
    const move = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (move) b.face = move;

    // Is the ledge underfoot still there?
    if (b.on >= 0) {
      const ledge = tower.ledges[b.on];
      const x = tower.xAt(ledge, t);
      b.x += x - tower.xAt(ledge, this.lastT);
      if (!tower.isSolid(ledge, t) || Math.abs(b.x - x) > ledge.w / 2 + 9) {
        b.on = -1;
        b.coyote = 0.08;
      }
    }

    // Holding on: brace on a ledge, or grab a peg in the air.
    if (!input.hold) b.peg = -1;
    else if (b.on < 0 && b.peg < 0 && b.pegWait <= 0) {
      b.peg = tower.pegs.findIndex((peg) => Math.hypot(peg.x - b.x, peg.y - (b.y + BODY.h)) < PEG_REACH);
      if (b.peg >= 0) this.emit('grab', i);
    }
    const braced = b.anchored;
    b.anchored = input.hold && (b.on >= 0 || b.peg >= 0);
    if (b.anchored && !braced && b.on >= 0) this.emit('brace', i);

    if (b.buffer > 0 && (b.on >= 0 || b.coyote > 0 || b.peg >= 0)) {
      const lifted = b.on >= 0 && p.anchored && p.peg < 0 && Math.abs(p.x - b.x) < 58 && Math.abs(p.y - b.y) < 30;
      b.vy = lifted ? BOOST : JUMP;
      b.boosted = lifted;
      if (b.peg >= 0) b.pegWait = 0.4;
      b.on = -1;
      b.peg = -1;
      b.anchored = false;
      b.coyote = b.buffer = 0;
      this.emit(lifted ? 'boost' : 'jump', i);
    }

    if (b.anchored) {
      b.vx = b.vy = 0;
      b.len = ROPE;
      b.reeling = false;
      if (b.peg >= 0) {
        const peg = tower.pegs[b.peg];
        b.x += (peg.x - b.x) * 0.2;
        b.y += (peg.y - BODY.h - 2 - b.y) * 0.2;
      }
      return;
    }

    const dx = p.x - b.x;
    const dy = p.y - b.y;
    const dist = Math.hypot(dx, dy) || 1;

    // Keep jump pressed to climb the rope to a partner who is holding on.
    b.reeling = input.jump && b.on < 0 && p.anchored && dy > 20 && b.reelWait <= 0 && !(b.boosted && b.vy > 0);
    if (b.reeling) {
      b.len = Math.max(20, Math.min(b.len, dist) - 270 * STEP);
      if (dist < 46) {
        b.vy = p.peg >= 0 ? 800 : 560; // flip up past them
        b.vx = move * WALK;
        b.reelWait = 0.6;
        b.reeling = false;
        b.boosted = true;
        this.emit('vault', i);
      }
    } else if (b.on >= 0 || !p.anchored || b.reelWait > 0) b.len = ROPE;

    // The rope is a damped spring that only ever pulls.
    let ax = 0;
    let ay = -GRAVITY;
    let taut = false;
    if (dist > b.len) {
      const nx = dx / dist;
      const ny = dy / dist;
      const closing = (b.vx - p.vx) * nx + (b.vy - p.vy) * ny;
      const [stiff, damp] = p.anchored ? [170, 15] : [70, 9];
      const pull = clamp(stiff * (dist - b.len) - damp * closing, 0, 7000);
      ax += pull * nx;
      ay += pull * ny;
      taut = pull > 200;
    }

    if (b.on >= 0 && ay > 0) b.on = -1; // hauled off the ledge
    b.vx += ax * STEP;
    if (b.on >= 0) {
      const grip = move ? 2200 : taut ? 550 : 2200;
      b.vx += clamp(move * WALK - b.vx, -grip * STEP, grip * STEP);
      b.vy = 0;
    } else {
      if (move && b.vx * move < WALK * 1.15) b.vx += move * 1000 * STEP;
      else if (!taut) b.vx *= 1 - 1.6 * STEP;
      if (!input.jump && b.vy > 0 && !b.boosted) b.vy -= 1800 * STEP; // short hop
      b.vy += ay * STEP;
    }
    b.vy = clamp(b.vy, -900, 1000);

    const oldY = b.y;
    b.x += b.vx * STEP;
    b.y += b.on >= 0 ? 0 : b.vy * STEP;
    const edge = BODY.w / 2;
    if (b.x < edge || b.x > WIDTH - edge) {
      b.x = clamp(b.x, edge, WIDTH - edge);
      b.vx = 0;
    }

    // Ledges are solid from above only.
    if (b.on < 0 && b.vy <= 0) {
      for (const ledge of tower.ledges) {
        if (ledge.y > oldY + 0.01 || ledge.y < b.y) continue;
        if (Math.abs(b.x - tower.xAt(ledge, t)) > ledge.w / 2 + 9 || !tower.isSolid(ledge, t)) continue;
        const speed = -b.vy;
        b.y = ledge.y;
        b.vy = 0;
        b.on = ledge.i;
        b.boosted = false;
        if (wasOn !== ledge.i) this.emit('land', i, { speed });
        if (ledge.breaks && !(t < tower.broken.get(ledge.i) + BREAK_AFTER + BREAK_FOR)) {
          tower.broken.set(ledge.i, t);
          this.emit('break', i, { ledge: ledge.i, at: t });
        }
        break;
      }
    }
  }

  /* Network. Each browser owns its climber and guesses where the other is. */

  pack() {
    const b = this.bodies[this.mine[0]];
    const flags = (b.anchored ? 1 : 0) | (b.reeling ? 2 : 0) | (b.face > 0 ? 4 : 0);
    const round = (n) => Math.round(n * 10) / 10;
    return [round(b.x), round(b.y), round(b.vx), round(b.vy), b.on, b.peg, flags, Math.round(this.t * 1000) / 1000, round(this.tide), round(this.best)];
  }

  // lag is the estimated one-way delay in seconds.
  unpack(s, lag) {
    if (!Array.isArray(s) || s.length !== 10 || !s.every(Number.isFinite)) return false;
    const [x, y, vx, vy, on, peg, flags, t, tide, best] = s;
    if (Math.abs(y) > 1e6 || !Number.isInteger(on) || !Number.isInteger(peg)) return false;
    if (peg >= this.tower.pegs.length || on >= this.tower.ledges.length) return false;
    const speed = (n) => clamp(n, -1200, 1200);
    this.remote = { x: clamp(x, 0, WIDTH), y, vx: speed(vx), vy: speed(vy), on, age: clamp(lag, 0, 0.15) };
    const b = this.bodies[1 - this.mine[0]];
    Object.assign(b, { on, peg, anchored: !!(flags & 1), reeling: !!(flags & 2), face: flags & 4 ? 1 : -1 });
    if (!this.leads) {
      const drift = t + lag - this.t;
      this.t += Math.abs(drift) > 0.25 ? drift : drift * 0.08;
      this.tide += (tide - this.tide) * (Math.abs(tide - this.tide) > 60 ? 1 : 0.1);
    }
    this.best = Math.max(this.best, Math.min(best, Math.max(this.bodies[0].y, this.bodies[1].y)));
    return true;
  }

  stepRemote(b) {
    const r = this.remote;
    if (!r) return;
    r.age += STEP;
    const ahead = Math.min(r.age, 0.18);
    const still = b.anchored;
    const falling = r.on < 0 && !still;
    const x = clamp(r.x + (still ? 0 : r.vx * ahead), BODY.w / 2, WIDTH - BODY.w / 2);
    const y = r.y + (falling ? r.vy * ahead - 0.5 * GRAVITY * 0.5 * ahead * ahead : 0);
    const ease = Math.hypot(x - b.x, y - b.y) > 160 ? 1 : 1 - Math.exp(-28 * STEP);
    b.x += (x - b.x) * ease;
    b.y += (y - b.y) * ease;
    b.vx = still ? 0 : r.vx;
    b.vy = falling ? r.vy : 0;
  }
}
