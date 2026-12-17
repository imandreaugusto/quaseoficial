import { useState } from 'react';
import { Volume2 } from 'lucide-react';
import { fetchExternalDictionary, safeExternalUrl } from './externalDictionary';
import type { ExternalDictionaryEntry } from './externalDictionary';

export default function ExternalDictionaryDetails({ word, speak }: { word: string; speak: () => void }) {
  const [entries, setEntries] = useState<ExternalDictionaryEntry[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      setEntries(await fetchExternalDictionary(word));
    } catch (cause) {
      console.warn('Não foi possível carregar o verbete externo:', cause);
      setError(cause instanceof Error ? cause.message : 'Não foi possível carregar o verbete externo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="da-result-wrap">
      <article className="da-result da-external-result">
        <p className="da-eyebrow">APROFUNDE SEU VOCABULÁRIO</p>
        <h2>Verbete em inglês</h2>
        {!entries && (
          <>
            <p className="da-muted">Opcional: a palavra “{word}” será enviada à Free Dictionary API para buscar definições e pronúncia. Não usa tokens de IA.</p>
            <button type="button" className="da-pill" onClick={() => void load()} disabled={loading}>
              {loading ? 'Buscando verbete...' : 'Consultar verbete externo'}
            </button>
          </>
        )}
        {error && <p role="status">{error}</p>}
        {entries && <p className="da-muted">A fonte externa pode incluir sentidos raros ou não relacionados à tradução escolhida; confira o contexto.</p>}
        {entries?.map((entry, entryIndex) => {
          const phonetic = entry.phonetics?.find((item) => safeExternalUrl(item.audio));
          const audio = safeExternalUrl(phonetic?.audio);
          const audioSource = safeExternalUrl(phonetic?.sourceUrl);
          const audioLicense = safeExternalUrl(phonetic?.license?.url);
          const license = safeExternalUrl(entry.license?.url);
          return (
            <div className="da-external-entry" key={`${entry.word}-${entryIndex}`}>
              <div className="da-word-line">
                <h3>{entry.word}</h3>
                {(entry.phonetic || phonetic?.text) && <span className="da-ipa">{entry.phonetic || phonetic?.text}</span>}
                <button type="button" className="da-icon-button" aria-label={`Ouvir ${entry.word}`} onClick={() => {
                  if (!audio) {
                    speak();
                    return;
                  }
                  void new Audio(audio).play().catch((cause: unknown) => {
                    console.warn('Áudio externo indisponível; usando voz do navegador:', cause);
                    speak();
                  });
                }}><Volume2 size={17} /></button>
              </div>
              {entry.meanings.map((meaning, meaningIndex) => (
                <div className="da-external-meaning" key={`${meaning.partOfSpeech}-${meaningIndex}`}>
                  <h4>{meaning.partOfSpeech}</h4>
                  <ol>{meaning.definitions.map((definition, definitionIndex) => (
                    <li key={`${definition.definition}-${definitionIndex}`}>
                      {definition.definition}
                      {definition.example && <p className="da-muted">{definition.example}</p>}
                      {definition.synonyms?.length ? <p className="da-muted">Sinônimos: {definition.synonyms.join(', ')}</p> : null}
                    </li>
                  ))}</ol>
                  {meaning.synonyms?.length ? <p className="da-muted">Sinônimos: {meaning.synonyms.join(', ')}</p> : null}
                </div>
              ))}
              <p className="da-muted da-external-credit">
                Verbete: {entry.sourceUrls?.map((source) => safeExternalUrl(source)).filter((source): source is string => Boolean(source)).map((source) => (
                  <a key={source} href={source} target="_blank" rel="noopener noreferrer">fonte</a>
                ))} {license && <a href={license} target="_blank" rel="noopener noreferrer">{entry.license?.name || 'Licença'}</a>}
                {audioSource && <> · Áudio: <a href={audioSource} target="_blank" rel="noopener noreferrer">fonte</a> {audioLicense && <a href={audioLicense} target="_blank" rel="noopener noreferrer">{phonetic?.license?.name || 'Licença'}</a>}</>}
              </p>
            </div>
          );
        })}
      </article>
    </section>
  );
}
