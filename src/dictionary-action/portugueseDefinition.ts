import { normalizeDictionaryTerm } from './localDictionary';

export interface PortugueseDefinition {
  text: string;
  partOfSpeech: string;
}

const cache = new Map<string, Promise<Record<string, PortugueseDefinition>>>();

export async function getPortugueseDefinition(word: string): Promise<PortugueseDefinition | null> {
  const letter = normalizeDictionaryTerm(word)[0];
  if (!letter || !/^[a-z]$/.test(letter)) return null;
  let pending = cache.get(letter);
  if (!pending) {
    pending = fetch(`${import.meta.env?.BASE_URL ?? '/'}data/dict/definitions-${letter}.json`).then(async (response) => {
      if (!response.ok) throw new Error(`Failed to load Portuguese definitions: ${response.status}`);
      const data: unknown = await response.json();
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid Portuguese definitions');
      return data as Record<string, PortugueseDefinition>;
    }).catch((error: unknown) => {
      cache.delete(letter);
      throw error;
    });
    cache.set(letter, pending);
  }
  const definitions = await pending;
  const value = definitions[word.trim().toLocaleLowerCase('pt-BR')];
  if (value !== undefined && (!value || typeof value.text !== 'string' || typeof value.partOfSpeech !== 'string')) {
    throw new Error('Invalid Portuguese definition');
  }
  return value ?? null;
}
