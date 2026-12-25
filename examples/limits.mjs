// What goes wrong between SAP and the robot. Writes examples/limits.json and the README tables.
//   node examples/limits.mjs            run, save, update the README
//   node examples/limits.mjs --check    run, and fail if anything has changed
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { World, dice } from '../playground/world.js';

const SAVED = new URL('./limits.json', import.meta.url);
const README = new URL('../README.md', import.meta.url);
const MARKS = ['<!-- limits:begin -->', '<!-- limits:end -->'];
const RUNS = 20;
const ORDERS = 500;

/**
 * One run: 500 orders, one every 60 s on average. 2% name a place the robot does not know, 5% of
 * drives are blocked once. In about 1% of drives the app closes for 5 to 60 s, at any moment, and now and then somebody sends the
 * robot to reception by hand. With `closing`, a person marks the first open order as done 10 to
 * 60 s after hearing the robot say so.
 */
export function run({ old, loss, closing = false, forgets = false, seed }) {
  const random = dice(seed);
  const world = new World({ old, every: 10, loss, jam: 0.05, random });
  const places = ['front desk', 'coffee corner', 'Room A', 'Room B', 'Library'];
  let next = 5;
  const toClose = [];
  while (world.orders.length < ORDERS || world.clock < next + 1800) {
    if (world.orders.length < ORDERS && world.clock >= next) {
      world.create(random() < 0.02 ? 'Room C' : places[Math.floor(random() * places.length)]);
      next = world.clock - 60 * Math.log(1 - random());
    }
    world.step(0.5);
    if (world.app && world.robot.goal && random() < 0.0004) {
      world.restart(5 + 55 * random());
      if (forgets) world.memory.save({}, null);
    }
    if (!world.robot.goal && random() < 0.0005) world.send('Reception');
    for (const e of world.events) {
      if (closing && e.kind === 'say' && /completed|do not know/.test(e.text)) {
        const order = world.sent.find((o) => o.status === 'PENDING');
        if (order && !toClose.some((c) => c.order === order)) toClose.push({ order, at: world.clock + 10 + 50 * random(), end: /completed/.test(e.text) ? 'DONE' : 'REFUSED' });
      }
    }
    world.events.length = 0;
    for (const c of toClose) if (world.clock >= c.at && c.order.status === 'PENDING') { c.order.status = c.end; c.order.end = c.end; }
    if (toClose.length && toClose[0].order.status !== 'PENDING') toClose.shift();
  }
  const o = world.orders;
  const waits = o.filter((x) => x.arrived.length).map((x) => x.arrived[0] - x.made).sort((a, b) => a - b);
  return {
    lost: o.filter((x) => !x.arrived.length && x.end !== 'REFUSED' && x.end !== 'FAILED' && x.end !== 'DONE').length,
    repeated: o.filter((x) => x.arrived.length > 1).length,
    wrong: o.filter((x) => !x.arrived.length && x.end === 'DONE').length,
    refused: o.filter((x) => x.end === 'REFUSED').length,
    open: o.filter((x) => x.status === 'PENDING').length,
    wait: waits.length ? Math.round(waits[Math.floor(waits.length / 2)]) : null,
  };
}

const CASES = [
  ['before', { old: true }], ['closed by hand', { old: true, closing: true }], ['after', { old: false }], ['after, forgetful', { old: false, forgets: true }],
];
const LOSSES = [0.01, 0.05, 0.2];

function measure() {
  const out = {};
  for (const [name, how] of CASES) {
    for (const loss of LOSSES) out[`${name},${loss}`] = Array.from({ length: RUNS }, (_, seed) => run({ ...how, loss, seed: seed + 1 }));
  }
  return out;
}

const middle = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
function spread(runs, key, digits = 0) {
  const v = runs.map((r) => r[key]);
  const [low, high] = [Math.min(...v), Math.max(...v)];
  return low === high ? low.toFixed(digits) : `${middle(v).toFixed(digits)} (${low.toFixed(digits)}–${high.toFixed(digits)})`;
}

export function render(data) {
  const names = {
    before: 'Before', 'closed by hand': 'Before, and a person closes each order in SAP', after: 'After', 'after, forgetful': 'After, but a restart wipes its memory',
  };
  const lines = [
    `Each cell is ${RUNS} runs of ${ORDERS} orders, seeds 1 to ${RUNS}: the middle run, then the lowest and highest in brackets. `
    + 'About one order a minute, 2% to unknown places, 5% of drives blocked once, and about 1% during which the app closes for up to a minute. Both versions ask SAP every 10 seconds. The old app really asked only when someone pressed its button.',
    '',
    '| | Network fails | Never delivered | Driven twice or more | Marked done but never driven | Typical wait, seconds |',
    '|---|--:|--:|--:|--:|--:|',
  ];
  for (const [name] of CASES) {
    for (const loss of LOSSES) {
      const runs = data[`${name},${loss}`];
      lines.push(`| ${names[name]} | ${100 * loss}% | ${spread(runs, 'lost')} | ${spread(runs, 'repeated')} | ${spread(runs, 'wrong')} | ${runs.some((r) => r.wait === null) ? 'none' : spread(runs, 'wait')} |`);
    }
  }
  const after = data['after,0.05'];
  lines.push(
    '',
    '*Why it failed before:* the app always took the first order marked `PENDING`, and nothing ever changed that mark. So it drove the first order again and again, and never got to the second. '
    + 'With a person closing orders by hand nothing is lost, but the app asks again before the person gets there, and drives the same order twice.',
    '',
    `**What I did not expect.** The network hardly matters. Losing one question in five changes the typical wait from ${spread(data['after,0.01'], 'wait').split(' ')[0]} to ${spread(data['after,0.2'], 'wait').split(' ')[0]} seconds and loses nothing, because the app just asks again. `
    + 'What hurt was memory: who knows that this order is done?',
    '',
    `**What is still wrong.** After ${ORDERS} orders, SAP still lists ${spread(after, 'open')} of them as \`PENDING\`. The robot knows which are done and SAP does not. `
    + 'Fixing that needs a call that changes an order\'s status, and this app only knows how to read the list. Without a system to check against, that call is not guessed here. '
    + 'The app already produces the message, as `Report(id, DONE)`, and writes it to its log.',
    '',
    `A few orders can still be driven twice: ${spread(after, 'repeated')} of ${ORDERS}. If the robot arrives while the app is closed, nobody hears it, and the app goes again to be sure. The other choice, not going, would sometimes lose an order. The last three rows show why the memory has to survive a restart: without it, the robot starts the whole list again.`,
  );
  return lines.join('\n');
}

export const block = (page) => page.split(MARKS[0])[1].split(MARKS[1])[0].trim();

if (process.argv[1]?.endsWith('limits.mjs')) {
  const data = measure();
  const page = readFileSync(README, 'utf8');
  if (process.argv.includes('--check')) {
    assert.deepEqual(data, JSON.parse(readFileSync(SAVED, 'utf8')));
    assert.equal(block(page), render(data));
    console.log('The README matches.');
  } else {
    writeFileSync(SAVED, `${JSON.stringify(data)}\n`);
    const [before, rest] = page.split(MARKS[0]);
    writeFileSync(README, `${before}${MARKS[0]}\n${render(data)}\n${MARKS[1]}${rest.split(MARKS[1])[1]}`);
    console.log(render(data));
  }
}
