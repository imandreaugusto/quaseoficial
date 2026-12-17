import { normalizeDictionaryTerm } from './localDictionary';
import type { DictionarySearchDirection, LocalDictionaryEntry, LocalDictionaryMatch } from './localDictionary';

type DictionaryShard = Record<string, Array<[string, string[]]>>;
const shards = new Map<string, Promise<DictionaryShard>>();

const loadShard = (direction: DictionarySearchDirection, letter: string) => {
  const language = direction === 'en-pt' ? 'en' : 'pt';
  const name = `${language}-${letter}`;
  let pending = shards.get(name);
  if (!pending) {
    pending = fetch(`${import.meta.env?.BASE_URL ?? '/'}data/dict/${name}.json`).then(async (response) => {
      if (!response.ok) throw new Error(`Failed to load dictionary shard ${name}: ${response.status}`);
      const data: unknown = await response.json();
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error(`Invalid dictionary shard ${name}`);
      }
      return data as DictionaryShard;
    }).catch((error: unknown) => {
      shards.delete(name);
      throw error;
    });
    shards.set(name, pending);
  }
  return pending;
};

export async function searchExpandedDictionary(term: string): Promise<LocalDictionaryMatch[]> {
  const query = normalizeDictionaryTerm(term);
  if (query.length < 2 || query.length > 40 || !/^[a-z]/.test(query)) return [];
  const directions: DictionarySearchDirection[] = ['en-pt', 'pt-en'];
  const data = await Promise.all(directions.map((direction) => loadShard(direction, query[0])));
  return directions.flatMap((direction, index) => {
    const records = data[index][query] ?? [];
    return records.map(([word, translations]) => {
      const entry: LocalDictionaryEntry = {
        word,
        translations,
        partOfSpeech: 'Palavra ou expressão',
        examples: [],
        source: 'open',
      };
      return { entry, direction, distance: 0, matchType: 'exact' as const };
    });
  });
}
