import assert from 'node:assert/strict';
import test from 'node:test';
import { doubtMarkKey, doubtMarkStyle } from '../src/lib/readClubMarks';

test('marks only the selected occurrence in the selected story and section', () => {
  const first = doubtMarkKey(1, 'text', 0, 0, 0, 'Hello');
  assert.notEqual(first, doubtMarkKey(1, 'text', 0, 0, 2, 'hello'));
  assert.notEqual(first, doubtMarkKey(2, 'text', 0, 0, 0, 'hello'));
  assert.notEqual(first, doubtMarkKey(1, 'title', 0, 0, 0, 'hello'));
  assert.notEqual(first, doubtMarkKey(1, 'text', 0, 0, 0, 'friend'));
  assert.equal(first, doubtMarkKey(1, 'text', 0, 0, 0, 'hello'));
});

test('a saved occurrence keeps its color across visits', () => {
  const key = doubtMarkKey(5, 'question', 2, 0, 4, 'café');
  assert.deepEqual(doubtMarkStyle(key), doubtMarkStyle(key));
  assert.ok(doubtMarkStyle(key).backgroundColor);
  assert.ok(doubtMarkStyle(key).color);
  assert.equal(key, key.toLowerCase());
});
