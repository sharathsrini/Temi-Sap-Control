// The office around the app: does the robot end up where the order said?
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { block, render } from '../examples/limits.mjs';
import { NAMES, PLACES, World } from '../playground/world.js';

const live = (world, seconds) => { for (let t = 0; t < seconds; t += 0.05) world.step(0.05); };

test('every order ends with the robot in the right room, once', () => {
  const world = new World();
  for (const target of ['Room B', 'front desk', 'Library', 'coffee corner', 'Room A']) {
    const order = world.create(target);
    live(world, 40);
    const place = PLACES[NAMES[target] ?? target];
    assert.equal(order.end, 'DONE');
    assert.equal(order.arrived.length, 1);
    assert.ok(Math.hypot(world.robot.x - place.x, world.robot.y - place.y) < 1e-9);
  }
});

test('a blocked corridor fails an order across it, and not one on this side', () => {
  const world = new World();
  world.crate = 9;
  const [across, near] = [world.create('Room B'), world.create('Room A')];
  live(world, 60);
  assert.equal(across.end, 'FAILED');
  assert.equal(near.end, 'DONE');
  assert.ok(world.robot.x < 9);
});

test('without a network orders wait, and arrive once it is back', () => {
  const world = new World();
  world.online = false;
  const order = world.create('Library');
  live(world, 30);
  assert.equal(order.arrived.length, 0);
  world.online = true;
  live(world, 30);
  assert.equal(order.arrived.length, 1);
});

test('closing the app half way does not lose the order', () => {
  const world = new World();
  const order = world.create('Room B');
  live(world, 8);
  assert.equal(world.robot.goal, 'Room B');
  world.restart(3);
  live(world, 40);
  assert.equal(order.end, 'DONE');
});

test('the old app never gets to the second order', () => {
  const world = new World({ old: true });
  const [first, second] = [world.create('Library'), world.create('Room B')];
  live(world, 300);
  assert.ok(first.arrived.length > 5);
  assert.equal(second.arrived.length, 0);
});

test('the README shows what the script prints', () => {
  const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
  assert.equal(block(read('../README.md')), render(JSON.parse(read('../examples/limits.json'))));
});
