import { createHash } from 'node:crypto';
import { createReadStream, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { createGunzip } from 'node:zlib';

const args = process.argv.slice(2);
const definitionsOnly = args[0] === '--definitions-only';
const [portugueseDump, englishDump, translationsFile] = definitionsOnly ? args.slice(1) : args;
if (!portugueseDump || (!definitionsOnly && (!englishDump || !translationsFile))) {
  throw new Error('Usage: node scripts/process-kaikki.js <pt.jsonl.gz> <en.jsonl.gz> <sense-translations.json> or node scripts/process-kaikki.js --definitions-only <pt.jsonl.gz>');
}

const expectedHashes = {
  pt: 'e3511d7818fee4ccc09ee4fe57b6dbe3fb4e26ac3381822f4e9822f89c8b3816',
  en: 'ce2b80e5ad1132f14cedd2f531a606e1f0c6aeab422d50515e88db13a16a59a7',
  translations: 'ba9bc814c82f81a6e989113239e7fad077ed9433f45dfd4737421b9839996bb0',
};
const entries = new Map();
const definitions = new Map();
const definitionClasses = {
  noun: ['Substantivo', 0],
  verb: ['Verbo', 1],
  adj: ['Adjetivo', 2],
  adv: ['Advérbio', 3],
};
const normalize = (value) => value.normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLocaleLowerCase('en-US')
  .replace(/[^a-z0-9\s']/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();
const addPair = (english, portuguese) => {
  if (typeof english !== 'string' || typeof portuguese !== 'string') return;
  english = english.trim().replace(/\s+/g, ' ');
  portuguese = portuguese.trim().replace(/\s+/g, ' ');
  if (!english || !portuguese || english.length > 40 || portuguese.length > 40) return;
  const translations = entries.get(english) ?? new Set();
  translations.add(portuguese);
  entries.set(english, translations);
};

async function readDump(path, language, expectedHash) {
  const hash = createHash('sha256');
  const stream = createReadStream(path).pipe(createGunzip());
  stream.on('data', chunk => hash.update(chunk));
  const lines = createInterface({ input: stream, crlfDelay: Infinity });
  for await (const line of lines) {
    const row = JSON.parse(line);
    if (row.lang_code !== language || typeof row.word !== 'string') continue;
    if (language === 'pt') {
      const key = row.word.trim().toLocaleLowerCase('pt-BR');
      const sense = row.senses?.find((item) =>
        !item.form_of && !item.tags?.includes('form-of') && !item.tags?.includes('alt-of')
        && typeof item.glosses?.[0] === 'string' && item.glosses[0].trim(),
      );
      if (sense) {
        const [partOfSpeech, priority] = definitionClasses[row.pos] ?? ['Palavra ou expressão', 4];
        const existing = definitions.get(key);
        if (!existing || priority < existing.priority) {
          definitions.set(key, { text: sense.glosses[0].trim(), partOfSpeech, priority });
        }
      }
    }
    for (const translation of row.translations ?? []) {
      if (language === 'pt' && translation.lang_code === 'en') addPair(translation.word, row.word);
      if (language === 'en' && translation.code === 'pt') addPair(row.word, translation.word);
    }
  }
  const actualHash = hash.digest('hex');
  if (actualHash !== expectedHash) throw new Error(`Unexpected ${language} dump checksum: ${actualHash}`);
}

await readDump(portugueseDump, 'pt', expectedHashes.pt);
if (!definitionsOnly) {
  await readDump(englishDump, 'en', expectedHashes.en);
  const input = readFileSync(translationsFile);
  const translationsHash = createHash('sha256').update(input).digest('hex');
  if (translationsHash !== expectedHashes.translations) throw new Error(`Unexpected translations checksum: ${translationsHash}`);
  for (const { sense_translation: pair } of JSON.parse(input)) {
    if (pair.sense_a.language_tag === 'en' && pair.sense_b.language_tag === 'pt') {
      addPair(pair.sense_a.lemma, pair.sense_b.lemma);
    }
  }
}

const letters = 'abcdefghijklmnopqrstuvwxyz';
const shards = new Map();
for (const language of ['en', 'pt']) {
  for (const letter of letters) shards.set(`${language}-${letter}`, Object.create(null));
}
const addRecord = (language, key, english, portuguese) => {
  const normalized = normalize(key);
  const shard = shards.get(`${language}-${normalized[0]}`);
  if (!shard || normalized.length < 2 || normalized.length > 40) return;
  const records = shard[normalized] ??= new Map();
  const translations = records.get(english) ?? new Set();
  translations.add(portuguese);
  records.set(english, translations);
};
for (const [english, translations] of entries) {
  for (const portuguese of translations) {
    addRecord('en', english, english, portuguese);
    addRecord('pt', portuguese, english, portuguese);
  }
}
const outputDirectory = new URL('../public/data/dict/', import.meta.url);
mkdirSync(outputDirectory, { recursive: true });
if (!definitionsOnly) {
  for (const [name, shard] of shards) {
    const serializable = Object.fromEntries(Object.entries(shard).map(([key, records]) =>
      [key, [...records].map(([word, translations]) => [word, [...translations]])],
    ));
    writeFileSync(new URL(`${name}.json`, outputDirectory), JSON.stringify(serializable));
  }
  console.log(`Imported ${entries.size} English entries and ${[...entries.values()].reduce((total, translations) => total + translations.size, 0)} translation pairs.`);
}

let definitionCount = 0;
for (const letter of letters) {
  const translations = JSON.parse(readFileSync(new URL(`pt-${letter}.json`, outputDirectory), 'utf8'));
  const portugueseWords = new Set(Object.values(translations).flatMap((records) =>
    records.flatMap(([, words]) => words.map((word) => word.trim().toLocaleLowerCase('pt-BR'))),
  ));
  const result = Object.create(null);
  for (const word of portugueseWords) {
    if (normalize(word).startsWith(letter) && definitions.has(word)) {
      const { text, partOfSpeech } = definitions.get(word);
      result[word] = { text, partOfSpeech };
    }
  }
  definitionCount += Object.keys(result).length;
  writeFileSync(new URL(`definitions-${letter}.json`, outputDirectory), JSON.stringify(result));
}
console.log(`Imported first Portuguese definitions for ${definitionCount} words.`);
