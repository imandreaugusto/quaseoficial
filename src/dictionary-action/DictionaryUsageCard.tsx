import { useEffect, useState } from 'react';
import { getDictionaryUsage } from './dictionaryUsage';
import type { DictionaryUsage } from './dictionaryUsage';

export default function DictionaryUsageCard({ word }: { word: string }) {
  const [usages, setUsages] = useState<DictionaryUsage[]>([]);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    setUsages([]);
    setError(false);
    void getDictionaryUsage(word).then((result) => {
      if (active) setUsages(result);
    }).catch((cause: unknown) => {
      console.warn('Não foi possível carregar os usos da palavra:', cause);
      if (active) setError(true);
    });
    return () => { active = false; };
  }, [word]);

  if (error) return <p className="da-muted" role="status">Não foi possível carregar as classes e formas desta palavra.</p>;
  if (!usages.length) return null;
  return (
    <section className="da-word-usages">
      <h3>Usos e formas de {word}</h3>
      <p className="da-muted">Os sentidos variam conforme o contexto. A pronúncia é americana quando indicada.</p>
      <div className="da-word-usages__list">
        {usages.map((usage) => (
          <div className="da-word-usages__item" key={usage.partOfSpeech}>
            <h4>{usage.partOfSpeech} {usage.americanIpa && <span className="da-ipa">{usage.americanIpa} · EUA</span>}</h4>
            {usage.translations.length > 0 && <p>Traduções possíveis: {usage.translations.join(', ')}</p>}
            {usage.forms.length > 0 && <p>Formas: {usage.forms.join(', ')}</p>}
          </div>
        ))}
      </div>
      <a href={`https://en.wiktionary.org/wiki/${encodeURIComponent(word)}`} target="_blank" rel="noopener noreferrer">Fonte: Wiktionary</a>
    </section>
  );
}
