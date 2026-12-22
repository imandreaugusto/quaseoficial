import { useEffect, useState } from 'react';
import { Download, Instagram, Share2 } from 'lucide-react';
import { createRankingArtwork } from '../lib/gameRankingShare';

interface Artwork {
  file: File;
  url: string;
}

export function RankingShare({ name, rank, points, weekStart }: { name: string; rank: number; points: number; weekStart: string }) {
  const [artwork, setArtwork] = useState<Artwork | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    let url = '';
    setArtwork(null);
    setError('');
    void createRankingArtwork({ name, rank, points, weekStart }).then((file) => {
      if (!active) return;
      url = URL.createObjectURL(file);
      setArtwork({ file, url });
    }).catch((reason: unknown) => {
      console.error('Brazilian Games: falha ao criar imagem da conquista.', reason);
      if (active) setError('Não foi possível criar a imagem da conquista neste navegador.');
    });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [name, rank, points, weekStart]);

  const canShare = artwork && typeof navigator.share === 'function'
    && typeof navigator.canShare === 'function' && navigator.canShare({ files: [artwork.file] });

  const share = async () => {
    if (!artwork || !canShare) return;
    setError('');
    try {
      await navigator.share({ files: [artwork.file], title: 'Minha conquista no Brazilian Games' });
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === 'AbortError') return;
      console.error('Brazilian Games: falha ao compartilhar conquista.', reason);
      setError('Não foi possível compartilhar. Baixe a imagem e publique pelo Instagram.');
    }
  };

  const download = () => {
    if (!artwork) return;
    setError('');
    const link = document.createElement('a');
    link.href = artwork.url;
    link.download = artwork.file.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <div className="mt-4 border-t border-white/10 pt-4">
      <p className="flex items-center gap-2 text-sm font-bold text-white"><Instagram size={16} /> Celebre sua conquista</p>
      <p className="mt-1 text-xs leading-5 text-white/65">Mostre sua posição atual nos Stories. Ela pode mudar até o fim da semana.</p>
      {artwork ? (
        <div className="mt-3 flex items-start gap-3">
          <a href={artwork.url} target="_blank" rel="noopener noreferrer" aria-label="Abrir imagem da conquista em tamanho maior" className="w-20 shrink-0">
            <img src={artwork.url} alt="Prévia da imagem da sua conquista para os Stories" className="w-full rounded-lg border border-white/20" />
          </a>
          <div className="flex min-w-0 flex-col gap-2">
            {canShare && <button type="button" onClick={() => void share()} className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-fuchsia-500 to-violet-500 px-3 py-2 text-xs font-bold text-white"><Share2 size={14} /> Compartilhar no Instagram</button>}
            <button type="button" onClick={download} className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-bold text-white"><Download size={14} /> Baixar para Instagram</button>
            <a href="https://www.instagram.com/" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-bold text-white"><Instagram size={14} /> Abrir Instagram</a>
            <p className="text-[11px] leading-4 text-white/60">Escolha Instagram na lista de compartilhamento. Se não aparecer, baixe e publique a imagem manualmente.</p>
          </div>
        </div>
      ) : !error && <p className="mt-3 text-xs text-white/60">Preparando sua imagem…</p>}
      {error && <p role="status" className="mt-3 text-xs text-amber-200">{error}</p>}
    </div>
  );
}
