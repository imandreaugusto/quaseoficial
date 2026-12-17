import { curatedCollocations, getMockEntry } from './data';
import { searchLocalDictionary } from './localDictionary';
import { searchExpandedDictionary } from './expandedLookup';
import type { CulturalEntry } from './types';
import type { DictionarySearchDirection, LocalDictionaryEntry, LocalDictionaryMatch } from './localDictionary';

export interface DictionaryLookup {
  entry: CulturalEntry | null;
  localEntry: LocalDictionaryEntry | null;
  direction: DictionarySearchDirection | null;
  alternatives: LocalDictionaryEntry[];
  suggestions: LocalDictionaryMatch[];
  collocations: string[];
  notices: string[];
}

export const lookupDictionary = async (term: string): Promise<DictionaryLookup> => {
  const matches = searchLocalDictionary(term);
  let exactMatches = matches.filter((match) => match.matchType === 'exact');
  if (!exactMatches.length) exactMatches = await searchExpandedDictionary(term);
  const primaryMatch = exactMatches[0];
  const curatedEntry = primaryMatch ? getMockEntry(primaryMatch.entry.word) ?? null : null;

  return {
    entry: curatedEntry,
    localEntry: primaryMatch?.entry ?? null,
    direction: primaryMatch?.direction ?? null,
    alternatives: exactMatches.slice(1).map((match) => match.entry),
    suggestions: primaryMatch ? [] : matches,
    collocations: primaryMatch ? curatedCollocations[primaryMatch.entry.word] ?? [] : [],
    notices: [],
  };
};
