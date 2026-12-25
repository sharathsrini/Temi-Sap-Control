import { HALL, PLACES, World } from './world.js';

const $ = (id) => document.getElementById(id);
const canvas = $('office');
const ROOMS = [['front desk', 'Reception'], ['coffee corner', 'Kitchen'], ['Room A', 'Room A'], ['Room B', 'Room B'], ['Library', 'Library'], ['Room Z', 'Room Z']];
const SIZE = { w: 16, h: 10 };
const STEP = 0.05;
const PACE = 1.6;  // the page runs a little faster than a real robot

let world;
let old = false;
let paused = false;
let last = performance.now();
let owed = 0;
let bubble = null;  // { text, until }
let packets = [];   // { from: 'app' | 'sap', at, ok }
let news = '';

const say = (text) => { news = text; };

for (const [target, place] of ROOMS) {
  const b = document.createElement('button');
  b.textContent = place;
  b.id = `to-${place.toLowerCase().replace(' ', '-')}`;
  if (!PLACES[place]) b.title = 'A room the robot has never heard of';
  b.addEventListener('click', () => order(target));
  $('rooms').append(b);
}

function order(target) {
  const o = world.create(target);
  if (world.old && world.orders.length > 1) say(`Order ${o.id} is in the list. The old app will never get to it.`);
  else if (target === 'Room Z') say('The robot has no Room Z on its map. Watch what happens to the orders behind it.');
  else say(`Order ${o.id} is in SAP. The app asks for news every four seconds.`);
}

function start() {
  world = new World({ old });
  bubble = null; packets = [];
  $('cut').setAttribute('aria-checked', 'false');
  $('block').setAttribute('aria-checked', 'false');
  $('new').setAttribute('aria-pressed', String(!old));
  $('old').setAttribute('aria-pressed', String(old));
}

function listen() {
  for (const e of world.events) {
    if (e.kind === 'asked') packets.push({ at: world.clock, ok: e.ok });
    if (e.kind === 'say') bubble = { text: e.text, until: world.clock + 4.5 };
    if (e.kind === 'closed') say('The app is closed. The robot keeps rolling, and nobody is listening when it arrives.');
    if (e.kind === 'note') {
      if (/restart/.test(e.text)) say('The app is back. It had written down what it was doing, so it goes on.');
      if (/^Blocked/.test(e.text)) say(`${e.text} After three it gives up and says so, instead of standing there.`);
      if (/out of reach/.test(e.text)) say(world.robot.goal ? 'SAP is out of reach. The errand under way does not need it.' : 'SAP is out of reach. Orders wait in the list, and the app keeps asking.');
    }
    if (e.kind === 'report') {
      if (e.end === 'DONE') say(`Order ${e.id} is done, and the app remembers it. SAP still says PENDING, because nothing tells it yet.`);
      if (e.end === 'REFUSED') say(`Order ${e.id} is refused: no such room. The next order gets its turn.`);
      if (e.end === 'FAILED') say(`Order ${e.id} has failed after three tries. The next order gets its turn.`);
    }
    if (world.old && e.kind === 'complete') {
      const first = world.sent.find((o) => o.status === 'PENDING');
      if (first) say(`Order ${first.id} delivered, visit number ${first.arrived.length}. SAP still says PENDING, so the old app takes it for a new order.`);
    }
    if (world.old && e.kind === 'say' && /do not know/.test(e.text)) say('The old app asks for Room Z again and again. Every order behind it is stuck.');
    if (world.old && e.kind === 'abort') say('The old app says that it was stopped. Then it takes the first order again.');
  }
  world.events.length = 0;
}

// ---------------------------------------------------------------- drawing

function view() {
  const box = canvas.getBoundingClientRect();
  const scale = Math.min((box.width - 24) / SIZE.w, (box.height - 24) / (SIZE.h + 2.4));
  const left = (box.width - SIZE.w * scale) / 2;
  const bottom = (box.height + (SIZE.h + 2.4) * scale) / 2;
  return { box, scale, to: (x, y) => [left + x * scale, bottom - y * scale], from: (px, py) => [(px - left) / scale, (bottom - py) / scale] };
}

const WALLS = {  // x from, x to, above the corridor or below
  Reception: [0.3, 3.8, -1], Library: [3.8, 10.4, -1], Kitchen: [10.4, 15.7, -1], 'Room A': [0.3, 9.4, 1], 'Room B': [9.4, 15.7, 1],
};

function text(g, words, x, y, { size = 14, colour = '#8b94a5', weight = 700, align = 'center', mono = false } = {}) {
  g.font = `${weight} ${size}px ${mono ? '"JetBrains Mono", monospace' : '"Nunito Sans", sans-serif'}`;
  g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = colour; g.fillText(words, x, y);
}

function draw() {
  const { box, scale, to } = view();
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(box.width * ratio);
  const h = Math.round(box.height * ratio);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const g = canvas.getContext('2d');
  g.setTransform(ratio, 0, 0, ratio, 0, 0); g.clearRect(0, 0, box.width, box.height);
  const r = world.robot;
  const small = Math.max(11, Math.min(15, scale * 0.36));

  // Rooms, each with a door on the corridor.
  for (const [name, [x0, x1, side]] of Object.entries(WALLS)) {
    const y = side > 0 ? HALL + 0.95 : 0.3;
    const [px, py] = to(x0, y + (side > 0 ? 3.75 : 3.75));
    g.fillStyle = r.goal === name ? 'rgba(110,160,255,.10)' : '#11161e';
    g.beginPath(); g.roundRect(px + 2, py, (x1 - x0) * scale - 4, 3.75 * scale, 6); g.fill();
    g.strokeStyle = '#39414f'; g.lineWidth = 2; g.stroke();
    const door = PLACES[name].x;
    const wall = side > 0 ? HALL + 0.95 : HALL - 0.95;
    g.strokeStyle = r.goal === name ? '#0f1620' : '#11161e'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(...to(door - 0.65, wall)); g.lineTo(...to(door + 0.65, wall)); g.stroke();
    const [tx, ty] = to((x0 + x1) / 2, side > 0 ? 9.25 : 0.8);
    text(g, name, tx, ty, { size: small + 1, colour: r.goal === name ? '#6ea0ff' : '#c5ccd8' });
    const [mx, my] = to(PLACES[name].x, PLACES[name].y);
    g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 1.5; g.setLineDash([3, 4]);
    g.beginPath(); g.arc(mx, my, 0.55 * scale, 0, 7); g.stroke(); g.setLineDash([]);
  }

  // The business system, and the questions the app sends it.
  const up = world.online;
  const [sx, sy] = to(8, SIZE.h + 1.35);
  g.fillStyle = '#11161e'; g.strokeStyle = up ? '#8b94a5' : '#ff6a5e'; g.lineWidth = 1.5;
  g.beginPath(); g.roundRect(sx - 3.1 * scale, sy - 0.6 * scale, 6.2 * scale, 1.2 * scale, 8); g.fill(); g.stroke();
  const waiting = world.orders.filter((o) => o.status === 'PENDING').length;
  text(g, `SAP: ${waiting} order${waiting === 1 ? '' : 's'} PENDING`, sx, sy, { size: small, colour: '#f1f3f7', mono: true, weight: 500 });
  const [rx, ry] = to(r.x, r.y);
  const start_ = [sx, sy + 0.6 * scale];
  g.strokeStyle = up ? 'rgba(255,255,255,.12)' : 'rgba(255,106,94,.5)'; g.setLineDash([3, 7]);
  g.beginPath(); g.moveTo(...start_); g.lineTo(rx, ry - scale); g.stroke(); g.setLineDash([]);
  packets = packets.filter((p) => world.clock - p.at < 1.4);
  for (const p of packets) {
    const t = (world.clock - p.at) / 0.7;
    const out = t < 1 ? t : p.ok ? 2 - t : 1;
    const k = p.ok ? out : Math.min(t, 0.5);
    const x = rx + (start_[0] - rx) * k;
    const y = ry - scale + (start_[1] - ry + scale) * k;
    g.fillStyle = p.ok ? '#6ea0ff' : '#ff6a5e';
    g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill();
    if (!p.ok && t > 0.5) text(g, '✕', x, y - 14, { colour: '#ff6a5e', size: 16 });
  }

  if (world.crate !== null) {
    const [cx, cy] = to(world.crate, HALL);
    g.fillStyle = '#6b4a1f'; g.strokeStyle = '#ffb400'; g.lineWidth = 2;
    g.beginPath(); g.roundRect(cx - 0.45 * scale, cy - 0.8 * scale, 0.9 * scale, 1.6 * scale, 4); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(cx - 0.45 * scale, cy - 0.8 * scale); g.lineTo(cx + 0.45 * scale, cy + 0.8 * scale); g.moveTo(cx + 0.45 * scale, cy - 0.8 * scale); g.lineTo(cx - 0.45 * scale, cy + 0.8 * scale); g.stroke();
  }

  // The way ahead.
  if (r.path.length) {
    g.strokeStyle = '#6ea0ff'; g.lineWidth = 2; g.setLineDash([6, 6]); g.beginPath(); g.moveTo(rx, ry);
    for (const p of r.path) g.lineTo(...to(p.x, p.y));
    g.stroke(); g.setLineDash([]);
  }

  // The robot: a round base, a post, and a tablet that lights up while the app runs.
  g.fillStyle = r.stuck ? '#ff6a5e' : '#f1f3f7';
  g.beginPath(); g.arc(rx, ry, 0.5 * scale, 0, 7); g.fill();
  g.fillStyle = '#39414f'; g.beginPath(); g.arc(rx, ry, 0.36 * scale, 0, 7); g.fill();
  g.save(); g.translate(rx, ry); g.rotate(-(r.turn || 0));
  g.fillStyle = world.app ? '#6ea0ff' : '#0b0e13';
  g.beginPath(); g.roundRect(0.02 * scale, -0.3 * scale, 0.2 * scale, 0.6 * scale, 3); g.fill();
  g.restore();

  if (bubble && bubble.until > world.clock) {
    g.font = `600 ${small}px "Nunito Sans", sans-serif`;
    const wide = g.measureText(bubble.text).width + 22;
    const x = Math.max(8, Math.min(box.width - wide - 8, rx - wide / 2));
    const y = ry - 0.85 * scale - 34;
    g.fillStyle = '#f1f3f7'; g.beginPath(); g.roundRect(x, y, wide, 30, 10); g.fill();
    g.beginPath(); g.moveTo(rx - 6, y + 29); g.lineTo(rx + 6, y + 29); g.lineTo(rx, y + 38); g.fill();
    text(g, bubble.text, x + wide / 2, y + 16, { size: small, colour: '#0b0e13', weight: 600 });
  }
}

let shown = '';
function list() {
  const rows = world.orders.slice(-6);
  const key = JSON.stringify([rows.map((o) => [o.id, o.fetched, o.arrived.length, o.end, world.robot.order === o && world.robot.goal]), world.old]);
  if (key !== shown) {
    shown = key;
    $('orders').replaceChildren(...rows.map((o) => {
      const li = document.createElement('li');
      const driving = world.robot.order === o && world.robot.goal;
      const name = document.createElement('span');
      const place = (ROOMS.find(([t]) => t === o.target) || [0, o.target])[1];
      name.textContent = `${o.id}  ${place}`;
      li.append(name);
      const there = o.arrived.length;
      const bad = o.end === 'REFUSED' ? 'no such room' : o.end === 'FAILED' ? 'gave up' : '';
      for (const s of [true, o.fetched, driving || there || o.end === 'FAILED', there]) {
        const dot = document.createElement('i');
        if (s) dot.className = 'on';
        li.append(dot);
      }
      if (driving && !(there && !world.old)) li.children[3].className = 'now';
      if (there) li.lastChild.className = there > 1 ? 'twice' : 'done';
      if (there > 1) li.lastChild.textContent = `${there}×`;
      if (bad) { li.lastChild.className = 'bad'; li.lastChild.textContent = '✕'; name.append(Object.assign(document.createElement('small'), { textContent: bad })); }
      return li;
    }));
    $('twice').disabled = !world.orders.length;
  }
  if ($('says').textContent !== news) $('says').textContent = news;
}

function frame(now) {
  owed = paused ? 0 : Math.min(owed + PACE * (now - last) / 1000, 0.4);
  last = now;
  while (owed >= STEP) { world.step(STEP); listen(); owed -= STEP; }
  draw(); list();
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- controls

$('cut').addEventListener('click', () => {
  world.online = !world.online;
  $('cut').setAttribute('aria-checked', String(!world.online));
  say(world.online ? 'The network is back. Nothing was lost while it was gone.' : 'The network is cut. Send an order and see where it waits.');
});
$('block').addEventListener('click', () => {
  world.crate = world.crate === null ? 9 : null;
  $('block').setAttribute('aria-checked', String(world.crate !== null));
  say(world.crate === null ? 'The corridor is free again.' : 'A crate blocks the corridor. Send the robot to the other side of it.');
});
$('twice').addEventListener('click', () => {
  const o = world.sendAgain();
  if (o) say(`Order ${o.id} is in the list twice now. The number is the same, so today's app drives it once.`);
});
$('close').addEventListener('click', () => { if (world.app) world.restart(5); });
for (const which of ['new', 'old']) {
  $(which).addEventListener('click', () => {
    old = which === 'old'; start();
    for (const t of ['Library', 'Room B', 'front desk']) world.create(t);
    say(old ? 'This is the app as it was until December 2026. Three orders are waiting. Count how many it gets to.' : 'Three orders are waiting. This version remembers which ones it has done.');
  });
}
$('pause').addEventListener('click', () => { paused = !paused; $('pause').textContent = paused ? 'Go on' : 'Pause'; });
function begin() {
  old = false; start();
  world.create('Room B');
  say('Order 1 is in SAP: go to Room B. The robot asks for news, hears about it, and drives.');
}
$('again').addEventListener('click', () => { if (paused) $('pause').click(); begin(); });

canvas.addEventListener('click', (e) => {
  const { box, from } = view();
  const [x, y] = from(e.clientX - box.left, e.clientY - box.top);
  const hit = Object.entries(WALLS).find(([, [a, b, side]]) => x > a && x < b && (side > 0 ? y > HALL + 0.95 && y < 9.7 : y > 0.3 && y < HALL - 0.95));
  if (hit) order(ROOMS.find(([, p]) => p === hit[0])[0]);
});
canvas.addEventListener('keydown', (e) => { if (e.key >= '1' && e.key <= '6') order(ROOMS[+e.key - 1][0]); });

begin();
if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) $('pause').click();
requestAnimationFrame(frame);
