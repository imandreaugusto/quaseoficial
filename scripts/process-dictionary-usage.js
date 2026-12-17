import { createHash } from 'node:crypto';
import { createReadStream, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { createGunzip } from 'node:zlib';

const [englishDump] = process.argv.slice(2);
if (!englishDump) throw new Error('Usage: node scripts/process-dictionary-usage.js <en.jsonl.gz>');
const outputDirectory = new URL('../public/data/dict/', import.meta.url);
const letters = 'abcdefghijklmnopqrstuvwxyz';
const normalize = (value) => value.normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLocaleLowerCase('en-US')
  .replace(/[^a-z0-9\s']/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();
const knownWords = new Set();
for (const letter of letters) {
  const shard = JSON.parse(readFileSync(new URL(`en-${letter}.json`, outputDirectory), 'utf8'));
  for (const records of Object.values(shard)) {
    for (const [word] of records) knownWords.add(word.toLocaleLowerCase('en-US'));
  }
}

const classNames = {
  noun: 'Substantivo',
  verb: 'Verbo',
  adj: 'Adjetivo',
  adv: 'Advérbio',
  pron: 'Pronome',
  prep: 'Preposição',
  conj: 'Conjunção',
  intj: 'Interjeição',
};
const records = new Map();
const hash = createHash('sha256');
const stream = createReadStream(englishDump).pipe(createGunzip());
stream.on('data', (chunk) => hash.update(chunk));
const lines = createInterface({ input: stream, crlfDelay: Infinity });
for await (const line of lines) {
  const row = JSON.parse(line);
  if (row.lang_code !== 'en' || typeof row.word !== 'string' || !classNames[row.pos]) continue;
  const key = row.word.toLocaleLowerCase('en-US');
  if (!knownWords.has(key)) continue;
  const usages = records.get(key) ?? new Map();
  const usage = usages.get(row.pos) ?? { partOfSpeech: classNames[row.pos], translations: new Set(), forms: new Set(), americanIpa: '' };
  for (const translation of row.translations ?? []) {
    if (translation.code === 'pt' && typeof translation.word === 'string') usage.translations.add(translation.word);
  }
  for (const form of row.forms ?? []) {
    const tags = form.tags ?? [];
    if (typeof form.form === 'string' && form.form.toLocaleLowerCase('en-US') !== key
      && tags.some((tag) => ['plural', 'past', 'present', 'participle', 'comparative', 'superlative'].includes(tag))
      && !tags.some((tag) => ['archaic', 'obsolete', 'rare', 'alternative', 'table-tags', 'inflection-template'].includes(tag))
      && /^[\p{L}' -]+$/u.test(form.form) && /\p{L}/u.test(form.form)) usage.forms.add(form.form);
  }
  if (!usage.americanIpa) {
    const sound = row.sounds?.find((item) => typeof item.ipa === 'string'
      && item.tags?.some((tag) => ['US', 'General-American'].includes(tag)));
    if (sound) usage.americanIpa = sound.ipa;
  }
  usages.set(row.pos, usage);
  records.set(key, usages);
}
const actualHash = hash.digest('hex');
if (actualHash !== 'ce2b80e5ad1132f14cedd2f531a606e1f0c6aeab422d50515e88db13a16a59a7') {
  throw new Error(`Unexpected English dump checksum: ${actualHash}`);
}

const shards = new Map([...letters].map((letter) => [letter, Object.create(null)]));
for (const [word, usages] of records) {
  const shard = shards.get(normalize(word)[0]);
  if (!shard) continue;
  shard[word] = [...usages.values()].map((usage) => ({
    partOfSpeech: usage.partOfSpeech,
    translations: [...usage.translations].slice(0, 8),
    forms: [...usage.forms].slice(0, 8),
    americanIpa: usage.americanIpa,
  }));
}
for (const [letter, data] of shards) {
  writeFileSync(new URL(`usage-${letter}.json`, outputDirectory), JSON.stringify(data));
}
console.log(`Imported usage information for ${records.size} English words.`);
