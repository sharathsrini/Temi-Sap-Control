// The same decisions as errands/src/main/kotlin/errands/Runner.kt. Both must agree on every
// file in situations/. No drawing code in here.

/** Remembers in a plain object. In the app this is the phone's storage. */
export class Memory {
  constructor() { this.ends = {}; this.current = null; }
  save(ends, current) { this.ends = { ...ends }; this.current = current; }
}

const go = (place) => ({ do: 'go', place });
const say = (text) => ({ do: 'say', text });
const note = (text) => ({ do: 'note', text });
const report = (id, end) => ({ do: 'report', id, end });

export class Runner {
  constructor(names, memory, tries = 3) {
    Object.assign(this, { names, memory, tries, tried: 0, ends: { ...memory.ends }, current: memory.current });
  }

  wake(places) {
    if (!this.current) return [note('Ready.')];
    return [note(`Going on with ${this.current.id} after a restart.`), ...this.#go(this.current, places)];
  }

  fetched(orders, places) {
    if (this.current) return [note(`Busy with ${this.current.id}.`)];
    const steps = [];
    for (const order of orders) {
      if (order.action !== 'MOVE' || order.status !== 'PENDING' || order.id in this.ends) continue;
      steps.push(...this.#go(order, places));
      if (this.current) return steps;
    }
    return steps.length ? steps : [note('Nothing new.')];
  }

  unreachable() {
    return [note(this.current ? `SAP is out of reach. Going on with ${this.current.id}.` : 'SAP is out of reach.')];
  }

  robot(place, status) {
    const order = this.current;
    if (!order || this.placeFor(order) !== place) return [];
    if (status === 'complete') return [...this.#end(order, 'DONE'), say(`I have arrived at ${place}.`)];
    if (status !== 'abort') return [];
    if (this.tried < this.tries) {
      this.tried++;
      return [note(`Blocked. Try ${this.tried} of ${this.tries}.`), go(place)];
    }
    return [...this.#end(order, 'FAILED'), say(`I could not get to ${place}.`)];
  }

  placeFor(order) {
    const target = order.target.trim();
    return this.names[target.toLowerCase()] ?? target;
  }

  #go(order, places) {
    const place = this.placeFor(order);
    if (!places.includes(place)) return [...this.#end(order, 'REFUSED'), say(`I do not know where ${place} is.`)];
    this.current = order;
    this.tried = 1;
    this.memory.save(this.ends, this.current);
    return [say(`New order. Going to ${place}.`), go(place)];
  }

  #end(order, how) {
    this.ends[order.id] = how;
    this.current = null;
    this.memory.save(this.ends, null);
    return [report(order.id, how)];
  }
}

/** What the app did until December 2026, kept to show the difference. */
export class OldRunner {
  constructor(names) { this.names = names; }
  wake() { return []; }
  fetched(orders, places) {
    const order = orders.find((o) => o.status === 'PENDING' && o.action === 'MOVE');
    if (!order) return [note('No pending MOVE commands.')];
    const place = this.names[order.target.trim().toLowerCase()] ?? order.target;
    if (!places.includes(place)) return [say(`I do not know where ${place} is.`)];
    return [say(`New command. Moving to ${place}`), go(place)];
  }
  unreachable() { return [say('Connection to SAP failed.')]; }
  robot(place, status) {
    if (status === 'complete') return [say(`Task completed at ${place}.`)];
    if (status === 'abort') return [say('Movement aborted.')];
    return [];
  }
}
