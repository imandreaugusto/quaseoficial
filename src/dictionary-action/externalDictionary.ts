export interface ExternalDictionaryEntry {
  word: string;
  phonetic?: string;
  phonetics?: Array<{
    text?: string;
    audio?: string;
    sourceUrl?: string;
    license?: { name?: string; url?: string };
  }>;
  meanings: Array<{
    partOfSpeech: string;
    definitions: Array<{ definition: string; example?: string; synonyms?: string[] }>;
    synonyms?: string[];
  }>;
  sourceUrls?: string[];
  license?: { name?: string; url?: string };
}

const cacheKey = 'dictionary-action:external-entries:v1';

const isOptionalString = (value: unknown) => value === undefined || typeof value === 'string';
const isStringArray = (value: unknown) => value === undefined || (Array.isArray(value) && value.every((item) => typeof item === 'string'));
const isLicense = (value: unknown) => {
  if (value === undefined) return true;
  if (!value || typeof value !== 'object') return false;
  const license = value as Record<string, unknown>;
  return isOptionalString(license.name) && isOptionalString(license.url);
};

const isEntry = (value: unknown): value is ExternalDictionaryEntry => {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Record<string, unknown>;
  return typeof entry.word === 'string' && isOptionalString(entry.phonetic)
    && isStringArray(entry.sourceUrls) && isLicense(entry.license)
    && (entry.phonetics === undefined || (Array.isArray(entry.phonetics) && entry.phonetics.every((phonetic: unknown) => {
      if (!phonetic || typeof phonetic !== 'object') return false;
      const item = phonetic as Record<string, unknown>;
      return isOptionalString(item.text) && isOptionalString(item.audio)
        && isOptionalString(item.sourceUrl) && isLicense(item.license);
    })))
    && Array.isArray(entry.meanings)
    && entry.meanings.every((meaning: unknown) => {
      if (!meaning || typeof meaning !== 'object') return false;
      const item = meaning as Record<string, unknown>;
      return typeof item.partOfSpeech === 'string' && isStringArray(item.synonyms)
        && Array.isArray(item.definitions)
        && item.definitions.every((definition: unknown) => {
          if (!definition || typeof definition !== 'object') return false;
          const details = definition as Record<string, unknown>;
          return typeof details.definition === 'string' && isOptionalString(details.example) && isStringArray(details.synonyms);
        });
    });
};

const readCache = (): Array<{ word: string; entries: ExternalDictionaryEntry[] }> => {
  try {
    const raw = localStorage.getItem(cacheKey);
    if (!raw) return [];
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) throw new Error('Invalid dictionary cache');
    return value.filter((item): item is { word: string; entries: ExternalDictionaryEntry[] } =>
      item && typeof item === 'object' && typeof item.word === 'string'
      && Array.isArray(item.entries) && item.entries.length > 0 && item.entries.every(isEntry),
    );
  } catch (error) {
    console.warn('Não foi possível ler o cache dos verbetes:', error);
    return [];
  }
};

export async function fetchExternalDictionary(word: string): Promise<ExternalDictionaryEntry[]> {
  const key = word.trim().toLocaleLowerCase('en-US');
  if (!key || key.length > 100) throw new Error('Palavra inválida para consulta externa.');
  const cache = readCache();
  const existing = cache.find((item) => item.word === key);
  let entries = existing?.entries;
  if (!entries) {
    const response = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(key)}`);
    if (response.status === 404) throw new Error('Não encontramos um verbete externo para esta palavra.');
    if (!response.ok) throw new Error('O serviço de verbetes está indisponível. Tente novamente mais tarde.');
    const data: unknown = await response.json();
    if (!Array.isArray(data) || !data.length || !data.every(isEntry)) {
      throw new Error('O serviço retornou um verbete inválido.');
    }
    entries = data;
  }
  try {
    localStorage.setItem(cacheKey, JSON.stringify([{ word: key, entries }, ...cache.filter((item) => item.word !== key)].slice(0, 100)));
  } catch (error) {
    console.warn('Não foi possível salvar o verbete no cache local:', error);
  }
  return entries;
}

export function safeExternalUrl(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value.startsWith('//') ? `https:${value}` : value);
    return url.protocol === 'https:' ? url.href : undefined;
  } catch {
    return undefined;
  }
}
