// An office, a robot, an order system and the app between them. No drawing code in here.
import { Memory, OldRunner, Runner } from './runner.js';

export const HALL = 5;  // the corridor runs along y = 5, in metres
export const PLACES = {
  Reception: { x: 2, y: 2 }, Kitchen: { x: 13, y: 2 }, 'Room A': { x: 5, y: 8 }, 'Room B': { x: 14, y: 8 }, Library: { x: 7.5, y: 2 },
};
export const NAMES = { 'front desk': 'Reception', 'coffee corner': 'Kitchen' };
const SPEED = 1.0;

/** Repeatable random numbers: mulberry32. */
export function dice(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class World {
  /** `every` is how often the app asks SAP. `loss` and `jam` are chances per question and per drive. */
  constructor({ old = false, every = 4, loss = 0, jam = 0, random = Math.random } = {}) {
    Object.assign(this, { old, every, loss, jam, random });
    this.clock = 0;
    this.orders = [];       // SAP's list
    this.sent = [];         // what SAP answers with: the list, and any order sent twice
    this.online = true;
    this.crate = null;      // x of a crate in the corridor
    this.robot = { ...PLACES.Reception, path: [], goal: null, stuck: 0, order: null };
    this.memory = new Memory();
    this.events = [];       // what happened since the page last looked
    this.#open();
  }

  create(target, action = 'MOVE') {
    const order = { id: String(this.orders.length + 1), action, target, status: 'PENDING', made: this.clock, fetched: 0, arrived: [], end: null };
    this.orders.push(order);
    this.sent.push(order);
    return order;
  }

  sendAgain() {
    const last = this.orders.at(-1);
    if (last) this.sent.push(last);
    return last;
  }

  /** Closes the app. The robot itself keeps driving. `away` seconds later the app opens again. */
  restart(away = 2) {
    this.app = null;
    this.opens = this.clock + away;
    this.events.push({ kind: 'closed' });
  }

  step(dt) {
    this.clock += dt;
    if (!this.app && this.clock >= this.opens) {
      this.#open();
      this.#carryOut(this.app.wake(Object.keys(PLACES)));
    }
    if (this.app && this.clock >= this.asks) this.#ask();
    this.#drive(dt);
  }

  #open() {
    this.app = this.old ? new OldRunner(NAMES) : new Runner(NAMES, this.memory);
    this.asks = this.clock + 0.5;
  }

  #ask() {
    this.asks = this.clock + this.every;
    const ok = this.online && this.random() >= this.loss;
    this.events.push({ kind: 'asked', ok });
    if (!ok) { this.#carryOut(this.app.unreachable()); return; }
    for (const o of this.sent) o.fetched ||= this.clock;
    this.#carryOut(this.app.fetched(this.sent, Object.keys(PLACES)));
  }

  /** The order that a `go` step belongs to. */
  #current() {
    if (!this.old) return this.orders.find((o) => o.id === this.app.current?.id);
    return this.sent.find((o) => o.status === 'PENDING' && o.action === 'MOVE');
  }

  #carryOut(steps) {
    for (const s of steps) {
      this.events.push({ kind: s.do, text: s.text, place: s.place, id: s.id, end: s.end });
      if (s.do === 'go') this.send(s.place, this.#current());
      if (s.do === 'report') this.orders.find((o) => o.id === s.id).end = s.end;
    }
  }

  /** Starts a drive. `order` is null when somebody uses the robot's own screen. */
  send(place, order = null) {
    const r = this.robot;
    const goal = PLACES[place];
    r.goal = place;
    r.order = order;
    r.stuck = 0;
    r.jams = this.random() < this.jam;
    r.path = Math.hypot(goal.x - r.x, goal.y - r.y) < 0.05 ? [] : [{ x: r.x, y: HALL }, { x: goal.x, y: HALL }, goal];
    if (r.x === goal.x && (r.y - HALL) * (goal.y - HALL) > 0) r.path = [goal];
  }

  #drive(dt) {
    const r = this.robot;
    if (!r.goal) return;
    if (r.stuck) {
      if (this.clock > r.stuck) this.#tell('abort');
      return;
    }
    let left = SPEED * dt;
    while (left > 0 && r.path.length) {
      const to = r.path[0];
      const far = Math.hypot(to.x - r.x, to.y - r.y);
      let go = Math.min(left, far);
      if (this.crate !== null && r.y === HALL && to.y === HALL) {
        const gap = (this.crate - r.x) * Math.sign(to.x - r.x) - 0.9;
        if (gap > -0.5 && gap < go) { r.stuck = this.clock + 1.6; go = Math.max(gap, 0); }
      }
      if (far > 0) { r.x += (to.x - r.x) * go / far; r.y += (to.y - r.y) * go / far; r.turn = Math.atan2(to.y - r.y, to.x - r.x) || r.turn; }
      if (go >= far - 1e-9) { r.x = to.x; r.y = to.y; r.path.shift(); }
      if (r.stuck) return;
      left -= go;
    }
    if (r.jams && r.path.length < 2) { r.jams = false; r.stuck = this.clock + 1.6; return; }
    if (!r.path.length) {
      r.order?.arrived.push(this.clock);
      this.#tell('complete');
    }
  }

  /** The robot reports, and hears nothing if the app is closed. */
  #tell(status) {
    const { goal } = this.robot;
    Object.assign(this.robot, { goal: null, path: [], stuck: 0 });
    this.events.push({ kind: status, place: goal });
    if (this.app) this.#carryOut(this.app.robot(goal, status));
  }
}
