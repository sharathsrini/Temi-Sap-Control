// Reads the files in situations/, and makes a random one.
import { readFileSync } from 'node:fs';
import { Memory, Runner } from '../playground/runner.js';

const line = (s) => ({ go: `go ${s.place}`, say: `say ${s.text}`, note: `note ${s.text}`, report: `report ${s.id} ${s.end}` })[s.do];

/** Plays one story and returns it with the answers this code gives. */
export function play(story) {
  const names = {};
  let places = [];
  const memory = new Memory();
  let runner = new Runner(names, memory);
  const out = [];
  for (const row of story.split('\n').filter((r) => r && !r.startsWith('>'))) {
    out.push(row);
    const [word, rest = ''] = [row.split(' ')[0], row.slice(row.indexOf(' ') + 1)];
    let steps = [];
    if (word === 'names') { const [a, b] = rest.split(' = '); names[a] = b; }
    if (word === 'places') places = rest.split(', ');
    if (word === 'offline') steps = runner.unreachable();
    if (word === 'restart') { runner = new Runner(names, memory); steps = runner.wake(places); }
    if (word === 'robot') steps = runner.robot(rest.slice(0, rest.lastIndexOf(' ')), rest.slice(rest.lastIndexOf(' ') + 1));
    if (word === 'fetch') {
      const orders = row === 'fetch' ? [] : rest.split('; ').map((o) => {
        const w = o.split(' ');
        return { id: w[0], action: w[1], target: w.slice(2, -1).join(' '), status: w.at(-1) };
      });
      steps = runner.fetched(orders, places);
    }
    out.push(...steps.map((s) => `> ${line(s)}`));
  }
  return out.join('\n');
}

export const stories = (name) => readFileSync(new URL(`../situations/${name}`, import.meta.url), 'utf8').trim().split('\n\n');

/** 300 stories of random events, always the same ones. */
export function randomStories() {
  let seed = 42;
  const pick = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  const all = [];
  for (let i = 0; i < 300; i++) {
    const rows = [`# Random ${i + 1}`, 'names front desk = Lobby', 'places Lobby, Kitchen, Home'];
    const queue = [];
    for (let n = 0; n < 14; n++) {
      if (pick(3) === 0) queue.push(`${queue.length + 1} ${['MOVE', 'MOVE', 'MOVE', 'SPEAK'][pick(4)]} ${['Front Desk', 'Kitchen', 'Moon', 'Lobby'][pick(4)]} ${['PENDING', 'PENDING', 'PENDING', 'DONE'][pick(4)]}`);
      const what = pick(10);
      if (what < 4) rows.push(`fetch ${queue.join('; ')}`.trim());
      else if (what < 8) rows.push(`robot ${['Lobby', 'Kitchen', 'Home'][pick(3)]} ${['start', 'going', 'complete', 'abort'][pick(4)]}`);
      else rows.push(what === 8 ? 'offline' : 'restart');
    }
    all.push(play(rows.join('\n')));
  }
  return all;
}
