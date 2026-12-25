import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import test from 'node:test';
import { play, randomStories, stories } from './situations.mjs';

for (const story of stories('written.txt')) {
  test(story.split('\n')[0].slice(2), () => assert.equal(play(story), story));
}

test('the random stories on file are the ones this code tells', () => {
  const file = new URL('../situations/random.txt', import.meta.url);
  const text = `${randomStories().join('\n\n')}\n`;
  if (process.env.WRITE) writeFileSync(file, text);
  assert.equal(readFileSync(file, 'utf8'), text);
});
