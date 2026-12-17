import { useEffect, useState } from 'react';
import { getPortugueseDefinition } from './portugueseDefinition';
import type { PortugueseDefinition } from './portugueseDefinition';

export default function PortugueseDefinitionCard({ word }: { word: string }) {
  const [definition, setDefinition] = useState<PortugueseDefinition | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    setDefinition(null);
    setError(false);
    void getPortugueseDefinition(word).then((result) => {
      if (active) setDefinition(result);
    }).catch((cause: unknown) => {
      console.warn('Não foi possível carregar a definição em português:', cause);
      if (active) setError(true);
    });
    return () => { active = false; };
  }, [word]);

  if (error) return <p className="da-muted" role="status">Não foi possível carregar a definição em português.</p>;
  if (!definition) return null;
  return (
    <div className="da-portuguese-definition">
      <h3>Significado de {word} · {definition.partOfSpeech.toLocaleLowerCase('pt-BR')}</h3>
      <p>{definition.text}</p>
      <a href={`https://pt.wiktionary.org/wiki/${encodeURIComponent(word)}`} target="_blank" rel="noopener noreferrer">Fonte: Wikcionário</a>
    </div>
  );
}
