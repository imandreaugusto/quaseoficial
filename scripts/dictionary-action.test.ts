import assert from 'node:assert/strict';
import test from 'node:test';
import { searchLocalDictionary } from '../src/dictionary-action/localDictionary';

test('local lookup translates Portuguese to English without a remote dictionary', () => {
  const result = searchLocalDictionary('excelente');

  assert.equal(result[0]?.entry.word, 'excellent');
  assert.equal(result[0]?.direction, 'pt-en');
});

test('local lookup ignores accents in Portuguese searches', () => {
  const matches = searchLocalDictionary('otimo');

  assert.ok(matches.some((match) => match.entry.word === 'excellent'));
  assert.ok(matches.every((match) => match.matchType === 'exact'));
});

test('local lookup suggests the intended word for a common spelling typo', () => {
  const matches = searchLocalDictionary('excelllent');

  assert.equal(matches[0]?.entry.word, 'excellent');
  assert.equal(matches[0]?.matchType, 'fuzzy');
});
