import { normalizeDictionaryTerm } from './localDictionary';

export interface DictionaryUsage {
  partOfSpeech: string;
  translations: string[];
  forms: string[];
  americanIpa: string;
}

const cache = new Map<string, Promise<Record<string, DictionaryUsage[]>>>();

export async function getDictionaryUsage(word: string): Promise<DictionaryUsage[]> {
  const letter = normalizeDictionaryTerm(word)[0];
  if (!letter || !/^[a-z]$/.test(letter)) return [];
  let pending = cache.get(letter);
  if (!pending) {
    pending = fetch(`${import.meta.env?.BASE_URL ?? '/'}data/dict/usage-${letter}.json`).then(async (response) => {
      if (!response.ok) throw new Error(`Failed to load dictionary usage: ${response.status}`);
      const data: unknown = await response.json();
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid dictionary usage');
      return data as Record<string, DictionaryUsage[]>;
    }).catch((error: unknown) => {
      cache.delete(letter);
      throw error;
    });
    cache.set(letter, pending);
  }
  const shard = await pending;
  const result = shard[word.trim().toLocaleLowerCase('en-US')];
  if (result !== undefined && !Array.isArray(result)) throw new Error('Invalid dictionary usage entry');
  return result ?? [];
}
