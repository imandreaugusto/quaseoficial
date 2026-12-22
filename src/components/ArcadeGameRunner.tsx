import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { celebrateCorrectAnswer } from '../lib/gameRewards';
import '../../english-games/vocabulary-data.js';
import '../../english-games/new-games.js';
import arcadeStyles from '../../english-games/styles.css?raw';

export type ArcadeGameId = 'five-letters' | 'speed-typing' | 'falling-words' | 'word-pairs';

interface ArcadeData {
  vocabulary: Array<{ english: string; portuguese: string; hint: string }>;
  fiveLetterWords: string[];
  typingPhrases: string[];
  wordPairs: Array<{ type: 'synonym' | 'antonym'; left: string; right: string }>;
}

interface ArcadeApi {
  data: ArcadeData;
  content: HTMLDivElement;
  panel: (title: string, subtitle: string, score: number, current: number, max: number, body: string) => void;
  setStatus: (message: string, isError?: boolean) => void;
  finishGame: (id: ArcadeGameId, score: number, title: string, description: string) => void;
  markAnswer: (correct: boolean) => void;
  celebrate: () => void;
  escapeHtml: (value: string | number) => string;
  shuffle: <T>(items: T[]) => T[];
  reducedMotion: boolean;
}

declare global {
  interface Window {
    EnglishArcadeData: ArcadeData;
    EnglishArcadeExtraGames: { start: (id: ArcadeGameId, api: ArcadeApi) => () => void };
  }
}

interface RoundResult {
  score: number;
  title: string;
  description: string;
  sessionId: string;
  status: 'none' | 'saving' | 'saved' | 'error';
}

const escapeHtml = (value: string | number) => String(value).replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[character] || character);

function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const target = Math.floor(Math.random() * (index + 1));
    [result[index], result[target]] = [result[target], result[index]];
  }
  return result;
}

export const ArcadeGameRunner: React.FC<{
  gameId: ArcadeGameId;
  onBack: () => void;
  newSessionId: () => string;
  onComplete: (points: number, sessionId: string) => Promise<boolean>;
}> = ({ gameId, onBack, newSessionId, onComplete }) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const mountedRef = useRef(false);
  const versionRef = useRef(0);
  const savingRef = useRef(false);
  const [round, setRound] = useState(0);
  const [result, setResult] = useState<RoundResult | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const saveResult = async (score: number, sessionId: string, version: number) => {
    if (savingRef.current) return;
    savingRef.current = true;
    setResult((current) => current && { ...current, status: 'saving' });
    try {
      const saved = await onCompleteRef.current(score, sessionId);
      if (mountedRef.current && version === versionRef.current) {
        setResult((current) => current && { ...current, status: saved ? 'saved' : 'error' });
      }
    } catch (error) {
      console.error('Brazilian Games: falha ao sincronizar pontuação.', error);
      if (mountedRef.current && version === versionRef.current) {
        setResult((current) => current && { ...current, status: 'error' });
      }
    } finally {
      savingRef.current = false;
    }
  };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const root = host.shadowRoot || host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = `${arcadeStyles}\n:host{display:block;color:#f5f6ff;font-family:Nunito,system-ui,sans-serif;color-scheme:dark}`;
    const content = document.createElement('div');
    root.replaceChildren(style, content);
    const sessionId = newSessionId();
    const version = versionRef.current;
    let finished = false;
    let streak = 0;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const api: ArcadeApi = {
      data: window.EnglishArcadeData,
      content,
      reducedMotion,
      shuffle,
      escapeHtml,
      celebrate: celebrateCorrectAnswer,
      markAnswer: (correct) => { streak = correct ? streak + 1 : 0; },
      setStatus: (message, isError = false) => {
        const status = content.querySelector<HTMLElement>('#game-status');
        if (!status) return;
        status.textContent = message;
        status.classList.toggle('error', isError);
      },
      panel: (title, subtitle, score, current, max, body) => {
        content.innerHTML = `<div class="game-panel">
          <div class="game-head"><div><div class="eyebrow">✦ &nbsp; ENGLISH ARCADE</div>
          <h1>${escapeHtml(title)}</h1><p>${escapeHtml(subtitle)}</p></div>
          <div class="round-score"><small>NA RODADA</small><strong>${score} pts</strong><small>🔥 ${streak} sequência</small></div></div>
          <div class="progress-label"><span>PROGRESSO</span><span>${current} de ${max}</span></div>
          <div class="progress" role="progressbar" aria-label="Progresso da rodada" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${current}">
          <div class="progress-bar" style="width:${current / max * 100}%"></div></div>
          ${body}<p id="game-status" class="status" role="status"></p></div>`;
      },
      finishGame: (id, score, title, description) => {
        if (finished || id !== gameId) return;
        finished = true;
        setResult({ score, title, description, sessionId, status: score > 0 ? 'saving' : 'none' });
        if (score > 0) void saveResult(score, sessionId, version);
      }
    };
    const cleanup = window.EnglishArcadeExtraGames.start(gameId, api);
    return () => { finished = true; cleanup(); };
  }, [gameId, newSessionId, round]);

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6 sm:py-10">
      <button type="button" onClick={onBack} disabled={result?.status === 'saving'} className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm font-semibold text-white/85 backdrop-blur-xl transition hover:bg-white/20 disabled:opacity-50">
        <ChevronLeft size={18} /> Voltar aos jogos
      </button>
      {result ? (
        <section className="rounded-3xl border border-white/20 bg-white/[0.08] px-6 py-12 text-center text-white shadow-xl backdrop-blur-xl">
          <span className="text-4xl" aria-hidden="true">✨</span>
          <h1 className="mt-4 text-3xl font-black">{result.title}</h1>
          <p className="mt-3 text-white/70">{result.description}</p>
          <p className="mt-4 text-xl font-black text-emerald-300">{result.score} pontos</p>
          <p className="mt-4 min-h-6 text-sm text-cyan-100" role="status">
            {result.status === 'saving' && 'Enviando pontos ao ranking...'}
            {result.status === 'saved' && 'Pontuação enviada ao ranking da semana!'}
            {result.status === 'error' && 'Não foi possível registrar seus pontos. Tente novamente antes de sair.'}
            {result.status === 'none' && 'Nenhum ponto a enviar nesta rodada.'}
          </p>
          {result.status === 'error' && <button type="button" onClick={() => void saveResult(result.score, result.sessionId, versionRef.current)} className="mt-4 rounded-2xl bg-amber-300 px-5 py-3 font-bold text-slate-950">Tentar enviar novamente</button>}
          <button type="button" disabled={result.status === 'saving'} onClick={() => { versionRef.current++; setResult(null); setRound((value) => value + 1); }} className="mt-4 rounded-2xl bg-violet-500 px-5 py-3 font-bold text-white disabled:opacity-50">Jogar novamente</button>
        </section>
      ) : <div ref={hostRef} />}
    </main>
  );
};
