import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import {
  Excalidraw,
  exportToBlob,
  exportToSvg,
  serializeAsJSON,
} from '@excalidraw/excalidraw';
import type {
  BinaryFiles,
  ExcalidrawImperativeAPI,
} from '@excalidraw/excalidraw/types';
import type { OrderedExcalidrawElement } from '@excalidraw/excalidraw/element/types';
import '@excalidraw/excalidraw/index.css';
import { gsap } from 'gsap';
import confetti from 'canvas-confetti';
import { jsPDF } from 'jspdf';
import {
  ArrowLeft,
  Check,
  Download,
  FileImage,
  FileJson,
  FileText,
  Grid,
  LoaderCircle,
  Maximize2,
  Minimize2,
  Palette,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { setBoardHasUnsavedChanges } from '../lib/boardExitGuard';

interface BrazilianBoardProps {
  accentColor: string;
  onExit?: () => void;
}

const BOARD_THEMES = [
  { id: 'chalkboard', label: 'Lousa escura', background: '#14231d', theme: 'dark' },
  { id: 'blueprint', label: 'Blueprint', background: '#10243c', theme: 'dark' },
  { id: 'paper', label: 'Papel claro', background: '#fffdf6', theme: 'light' },
] as const;

type BoardTheme = typeof BOARD_THEMES[number]['id'];
type BoardExport = 'png' | 'pdf' | 'svg' | 'excalidraw';
type BoardCssProperties = CSSProperties & {
  '--color-primary': string;
  '--island-bg-color': string;
};

const INITIAL_DATA = {
  appState: { viewBackgroundColor: BOARD_THEMES[0].background },
};

const getFilename = (title: string) => (
  title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  || 'quadro-de-estudos'
);

const downloadBlob = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
};

const blobToDataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === 'string') resolve(reader.result);
    else reject(new Error('The exported image could not be read.'));
  };
  reader.onerror = () => reject(reader.error ?? new Error('The exported image could not be read.'));
  reader.readAsDataURL(blob);
});

export const BrazilianBoard = ({ accentColor, onExit }: BrazilianBoardProps) => {
  const boardId = useRef(Symbol('brazilian-board'));
  const dirtyRef = useRef(false);
  const revisionRef = useRef(0);
  const observedElementsRef = useRef<readonly OrderedExcalidrawElement[] | null>(null);
  const observedFilesRef = useRef<BinaryFiles | null>(null);
  const observedBackgroundRef = useRef<string | null>(null);
  const outerRef = useRef<HTMLDivElement | null>(null);
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const [title, setTitle] = useState('Quadro de estudos');
  const [themeId, setThemeId] = useState<BoardTheme>('chalkboard');
  const [gridEnabled, setGridEnabled] = useState(true);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [isExporting, setIsExporting] = useState<BoardExport | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const activeTheme = BOARD_THEMES.find((theme) => theme.id === themeId) ?? BOARD_THEMES[0];
  const surfaceStyle: BoardCssProperties = {
    '--color-primary': accentColor || '#f59e0b',
    '--island-bg-color': 'rgba(17, 24, 39, 0.94)',
  };

  const updateUnsavedState = useCallback((hasChanges: boolean) => {
    dirtyRef.current = hasChanges;
    setHasUnsavedChanges(hasChanges);
    setBoardHasUnsavedChanges(boardId.current, hasChanges);
  }, []);

  const handleSceneChange = useCallback((
    elements: readonly OrderedExcalidrawElement[],
    appState: { viewBackgroundColor: string },
    files: BinaryFiles,
  ) => {
    const sceneChanged = (
      observedElementsRef.current !== elements
      || observedFilesRef.current !== files
      || observedBackgroundRef.current !== appState.viewBackgroundColor
    );
    if (!sceneChanged) return;

    observedElementsRef.current = elements;
    observedFilesRef.current = files;
    observedBackgroundRef.current = appState.viewBackgroundColor;
    revisionRef.current += 1;
    updateUnsavedState(elements.some((element) => !element.isDeleted));
  }, [updateUnsavedState]);

  useEffect(() => {
    const preventLeavingWithUnsavedChanges = (event: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', preventLeavingWithUnsavedChanges);
    return () => {
      window.removeEventListener('beforeunload', preventLeavingWithUnsavedChanges);
      setBoardHasUnsavedChanges(boardId.current, false);
    };
  }, []);

  useEffect(() => {
    if (!api) return;
    api.updateScene({ appState: { viewBackgroundColor: activeTheme.background } });
  }, [activeTheme.background, api]);

  useEffect(() => {
    const handleFullscreenChange = () => setIsFullscreen(document.fullscreenElement === frameRef.current);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  useLayoutEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const timeline = gsap.timeline();
    if (outerRef.current) {
      timeline.fromTo(outerRef.current, { autoAlpha: 0, y: 16 }, {
        autoAlpha: 1,
        y: 0,
        duration: 0.42,
        ease: 'power2.out',
      });
    }
    if (toolbarRef.current) {
      timeline.fromTo(toolbarRef.current.children, { autoAlpha: 0, y: -8 }, {
        autoAlpha: 1,
        y: 0,
        duration: 0.28,
        stagger: 0.035,
        ease: 'power2.out',
      }, '-=0.2');
    }
    return () => {
      timeline.kill();
    };
  }, []);

  const handleExport = async (format: BoardExport) => {
    if (!api || isExporting) return;
    const sceneRevision = revisionRef.current;
    const elements = api.getSceneElements();
    const appState = { ...api.getAppState(), exportBackground: true };
    const files = api.getFiles();
    const filename = getFilename(title);
    setIsExporting(format);
    setError('');
    setNotice('');

    try {
      if (format === 'excalidraw') {
        const content = serializeAsJSON(elements, appState, files, 'local');
        downloadBlob(new Blob([content], { type: 'application/json' }), `${filename}.excalidraw`);
      } else if (format === 'svg') {
        const svg = await exportToSvg({ elements, appState, files });
        const content = new XMLSerializer().serializeToString(svg);
        downloadBlob(new Blob([content], { type: 'image/svg+xml;charset=utf-8' }), `${filename}.svg`);
      } else {
        const png = await exportToBlob({ elements, appState, files, mimeType: 'image/png' });
        if (format === 'png') {
          downloadBlob(png, `${filename}.png`);
        } else {
          const bitmap = await createImageBitmap(png);
          try {
            const pdf = new jsPDF({
              orientation: bitmap.width >= bitmap.height ? 'landscape' : 'portrait',
              unit: 'pt',
              format: [bitmap.width, bitmap.height],
            });
            pdf.addImage(await blobToDataUrl(png), 'PNG', 0, 0, bitmap.width, bitmap.height);
            pdf.save(`${filename}.pdf`);
          } finally {
            bitmap.close();
          }
        }
      }

      if (sceneRevision === revisionRef.current) {
        updateUnsavedState(false);
        setNotice('Download iniciado. Seu quadro não foi salvo no navegador.');
      } else {
        setNotice('Arquivo baixado; há novas alterações que ainda não foram exportadas.');
      }
      confetti({
        particleCount: 70,
        spread: 58,
        origin: { y: 0.72 },
        disableForReducedMotion: true,
      });
    } catch (exportError) {
      console.error(`Could not export the board as ${format}:`, exportError);
      setError('Não foi possível exportar o quadro. Tente novamente.');
    } finally {
      setIsExporting(null);
    }
  };

  const handleClear = () => {
    if (!api || api.getSceneElements().length === 0) return;
    if (!window.confirm('Limpar o quadro atual? O conteúdo que não foi baixado será perdido.')) return;
    api.resetScene();
    revisionRef.current += 1;
    updateUnsavedState(false);
    setNotice('Quadro limpo. Nada foi salvo.');
    setError('');
  };

  const handleToggleFullscreen = async () => {
    if (!frameRef.current) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await frameRef.current.requestFullscreen();
    } catch (fullscreenError) {
      console.error('Could not toggle Blackboard fullscreen mode:', fullscreenError);
      setError('Não foi possível alternar para tela cheia neste navegador.');
    }
  };

  return (
    <main
      ref={outerRef}
      className="mx-auto flex w-full max-w-[1800px] flex-col gap-3 p-3 text-white sm:gap-4 sm:p-5"
      style={{ height: 'min(88dvh, 58rem)', minHeight: '32rem' }}
      aria-label="Brazilian Board"
    >
      <header
        ref={toolbarRef}
        className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/15 bg-slate-950/65 p-3 shadow-2xl shadow-black/25 backdrop-blur-xl sm:rounded-3xl sm:p-4"
      >
        {onExit && (
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/80 transition hover:bg-white/10 hover:text-white"
          >
            <ArrowLeft size={16} />
            <span className="hidden sm:inline">Voltar</span>
          </button>
        )}
        <div className="min-w-0 flex-1">
          <label className="sr-only" htmlFor="brazilian-board-title">Título do quadro</label>
          <input
            id="brazilian-board-title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={80}
            className="w-full bg-transparent text-base font-bold text-white outline-none placeholder:text-white/40 sm:text-lg"
            placeholder="Dê um título ao quadro"
          />
          <p className="mt-1 text-[11px] text-white/50">
            Não salvamos seu quadro automaticamente. Baixe um arquivo para guardá-lo.
          </p>
        </div>
        <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm">
          <Palette size={16} className="text-amber-300" />
          <span className="sr-only">Tema do quadro</span>
          <select
            value={themeId}
            onChange={(event) => setThemeId(event.target.value as BoardTheme)}
            className="max-w-36 bg-transparent text-white outline-none"
          >
            {BOARD_THEMES.map((theme) => (
              <option key={theme.id} value={theme.id} className="bg-slate-900">
                {theme.label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => setGridEnabled((enabled) => !enabled)}
          aria-pressed={gridEnabled}
          title={gridEnabled ? 'Ocultar grade' : 'Mostrar grade'}
          className={`rounded-xl border p-2.5 transition ${
            gridEnabled ? 'border-amber-300/50 bg-amber-300/10 text-amber-200' : 'border-white/10 bg-white/5 text-white/70'
          }`}
        >
          <Grid size={18} />
        </button>
        <button
          type="button"
          onClick={handleClear}
          disabled={!api || api.getSceneElements().length === 0}
          className="inline-flex items-center gap-2 rounded-xl border border-rose-300/20 bg-rose-400/10 px-3 py-2 text-sm text-rose-100 transition hover:bg-rose-400/20 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Trash2 size={16} />
          <span className="hidden sm:inline">Limpar</span>
        </button>
        <button
          type="button"
          onClick={() => void handleToggleFullscreen()}
          className="rounded-xl border border-white/10 bg-white/5 p-2.5 text-white/80 transition hover:bg-white/10"
          title={isFullscreen ? 'Sair da tela cheia' : 'Abrir em tela cheia'}
          aria-label={isFullscreen ? 'Sair da tela cheia' : 'Abrir em tela cheia'}
        >
          {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
        </button>
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-white/10 bg-black/20 p-1.5">
          <span className="flex items-center gap-1 px-1 text-[11px] font-semibold text-amber-100/80">
            {isExporting ? <LoaderCircle size={14} className="animate-spin" /> : <Download size={14} />}
            Exportar
          </span>
          <button type="button" onClick={() => void handleExport('png')} disabled={Boolean(isExporting)} title="Baixar PNG" className="rounded-lg p-2 text-white/75 transition hover:bg-white/10 hover:text-white disabled:opacity-40">
            <FileImage size={17} />
            <span className="sr-only">Baixar PNG</span>
          </button>
          <button type="button" onClick={() => void handleExport('pdf')} disabled={Boolean(isExporting)} title="Baixar PDF" className="rounded-lg p-2 text-white/75 transition hover:bg-white/10 hover:text-white disabled:opacity-40">
            <FileText size={17} />
            <span className="sr-only">Baixar PDF</span>
          </button>
          <button type="button" onClick={() => void handleExport('svg')} disabled={Boolean(isExporting)} title="Baixar SVG" className="rounded-lg p-2 text-white/75 transition hover:bg-white/10 hover:text-white disabled:opacity-40">
            <Sparkles size={17} />
            <span className="sr-only">Baixar SVG</span>
          </button>
          <button type="button" onClick={() => void handleExport('excalidraw')} disabled={Boolean(isExporting)} title="Baixar arquivo editável do Excalidraw" className="rounded-lg p-2 text-white/75 transition hover:bg-white/10 hover:text-white disabled:opacity-40">
            <FileJson size={17} />
            <span className="sr-only">Baixar arquivo editável</span>
          </button>
        </div>
      </header>

      {(notice || error || hasUnsavedChanges) && (
        <div className="flex min-h-8 items-center gap-2 px-1 text-xs" aria-live="polite">
          {error ? (
            <span role="alert" className="text-rose-200">{error}</span>
          ) : hasUnsavedChanges ? (
            <span className="text-amber-100/80">Alterações ainda não baixadas. Sair agora pode apagá-las.</span>
          ) : notice ? (
            <span className="inline-flex items-center gap-1.5 text-emerald-200"><Check size={14} />{notice}</span>
          ) : null}
        </div>
      )}

      <section
        ref={frameRef}
        className="relative min-h-0 flex-1 overflow-hidden rounded-2xl border border-white/15 bg-slate-950/50 shadow-[0_28px_90px_rgba(0,0,0,0.42)] sm:rounded-3xl"
        style={surfaceStyle}
        aria-label="Área de desenho infinito"
      >
        <Excalidraw
          excalidrawAPI={setApi}
          onChange={handleSceneChange}
          initialData={INITIAL_DATA}
          theme={activeTheme.theme}
          langCode="pt-BR"
          gridModeEnabled={gridEnabled}
          aiEnabled={false}
          UIOptions={{
            canvasActions: {
              changeViewBackgroundColor: false,
              clearCanvas: false,
              export: false,
              loadScene: false,
              saveToActiveFile: false,
              saveAsImage: false,
              toggleTheme: false,
            },
          }}
        />
      </section>
    </main>
  );
};
