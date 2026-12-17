import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { searchLocalDictionary } from '../src/dictionary-action/localDictionary';
import { lookupDictionary } from '../src/dictionary-action/dictionaryLookup';
import { fetchExternalDictionary } from '../src/dictionary-action/externalDictionary';
import { getPortugueseDefinition } from '../src/dictionary-action/portugueseDefinition';
import { getDictionaryUsage } from '../src/dictionary-action/dictionaryUsage';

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

test('expanded lookup supports common words in both directions and keeps curated entries', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const url = String(input);
    const name = url.split('/').pop();
    if (!name || !/^(?:pt|en)-[a-z]\.json$/.test(name)) throw new Error(`Unexpected request: ${url}`);
    return new Response(await readFile(new URL(`../public/data/dict/${name}`, import.meta.url), 'utf8'));
  };
  try {
    for (const [query, word, direction] of [
      ['janela', 'window', 'pt-en'],
      ['garrafa', 'bottle', 'pt-en'],
      ['window', 'window', 'en-pt'],
      ['bottle', 'bottle', 'en-pt'],
    ]) {
      const result = await lookupDictionary(query);
      assert.equal(result.localEntry?.word, word);
      assert.equal(result.direction, direction);
      assert.equal(result.localEntry?.source, 'open');
    }
    const curated = await lookupDictionary('actually');
    assert.equal(curated.entry?.word_key, 'actually');
    assert.equal(curated.localEntry?.source, undefined);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('external definitions are cached and missing words report a clear error', async () => {
  const originalFetch = globalThis.fetch;
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const values = new Map<string, string>();
  const storage: Storage = {
    get length() { return values.size; },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => { values.delete(key); },
    setItem: (key, value) => { values.set(key, value); },
  };
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  let requests = 0;
  globalThis.fetch = async (input) => {
    requests += 1;
    if (String(input).endsWith('/missing')) return new Response('', { status: 404 });
    return Response.json([{ word: 'window', meanings: [{ partOfSpeech: 'noun', definitions: [{ definition: 'An opening.' }] }] }]);
  };
  try {
    assert.equal((await fetchExternalDictionary('window'))[0].word, 'window');
    await fetchExternalDictionary('window');
    assert.equal(requests, 1);
    await assert.rejects(fetchExternalDictionary('missing'), /Não encontramos/);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

test('Portuguese definitions describe the selected translation without inventing missing meanings', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const name = String(input).split('/').pop();
    if (!name || !/^definitions-[a-z]\.json$/.test(name)) throw new Error('Unexpected request');
    return new Response(await readFile(new URL(`../public/data/dict/${name}`, import.meta.url), 'utf8'));
  };
  try {
    assert.match((await getPortugueseDefinition('janela'))?.text ?? '', /parede/);
    assert.match((await getPortugueseDefinition('garrafa'))?.text ?? '', /recipiente/);
    const gold = await getPortugueseDefinition('ouro');
    assert.equal(gold?.partOfSpeech, 'Substantivo');
    assert.match(gold?.text ?? '', /metal/);
    assert.equal(await getPortugueseDefinition('janelainexistente'), null);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('open usage records distinguish close as a verb, adjective and adverb', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const name = String(input).split('/').pop();
    if (!name || !/^usage-[a-z]\.json$/.test(name)) throw new Error('Unexpected request');
    return new Response(await readFile(new URL(`../public/data/dict/${name}`, import.meta.url), 'utf8'));
  };
  try {
    const usages = await getDictionaryUsage('close');
    const verb = usages.find((usage) => usage.partOfSpeech === 'Verbo');
    const adjective = usages.find((usage) => usage.partOfSpeech === 'Adjetivo');
    assert.ok(verb?.translations.includes('fechar'));
    assert.ok(verb.forms.includes('closed'));
    assert.ok(verb.americanIpa);
    assert.ok(adjective?.forms.includes('closer'));
    assert.ok(usages.some((usage) => usage.partOfSpeech === 'Advérbio'));
    assert.ok(usages.every((usage) => !usage.forms.includes('-')));
  } finally {
    globalThis.fetch = originalFetch;
  }
});
