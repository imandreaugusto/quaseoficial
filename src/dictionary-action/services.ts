import { getSupabaseClient } from '../utils/supabaseClient';
import { curatedCollocations, getMockEntry } from './data';
import { searchLocalDictionary } from './localDictionary';
import type {
  CulturalEntry,
  UserHighlight,
} from './types';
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

export const lookupDictionary = (term: string): DictionaryLookup => {
  const matches = searchLocalDictionary(term);
  const exactMatches = matches.filter((match) => match.matchType === 'exact');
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

const highlightCacheKey = (userId: string) => `dictionary-action:highlights:${userId}`;

export const readCachedHighlights = (userId: string): UserHighlight[] => {
  try {
    const cached = localStorage.getItem(highlightCacheKey(userId));
    if (!cached) return [];
    const parsed: unknown = JSON.parse(cached);
    return Array.isArray(parsed) ? parsed as UserHighlight[] : [];
  } catch (error) {
    console.warn('Não foi possível ler o cache local dos grifos:', error);
    return [];
  }
};

export const cacheHighlights = (userId: string, highlights: UserHighlight[]) => {
  try {
    localStorage.setItem(highlightCacheKey(userId), JSON.stringify(highlights));
  } catch (error) {
    console.warn('Não foi possível atualizar o cache local dos grifos:', error);
  }
};

export const loadHighlightsFromSupabase = async (userId: string) => {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data, error } = await client
    .from('user_text_highlights')
    .select('id,user_id,word_key,highlighted_text,color_tag,created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data as UserHighlight[];
};

export const syncHighlightToSupabase = async (highlight: UserHighlight) => {
  const client = getSupabaseClient();
  if (!client) return;
  const { error } = await client
    .from('user_text_highlights')
    .upsert(highlight, { onConflict: 'user_id,word_key,highlighted_text' });
  if (error) throw error;
};

export const deleteHighlightFromSupabase = async (highlight: UserHighlight) => {
  const client = getSupabaseClient();
  if (!client) return;
  const { error } = await client
    .from('user_text_highlights')
    .delete()
    .eq('id', highlight.id)
    .eq('user_id', highlight.user_id);
  if (error) throw error;
};
