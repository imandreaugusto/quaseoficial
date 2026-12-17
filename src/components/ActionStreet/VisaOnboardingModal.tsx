import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Compass, Globe, MapPin, Plane, ShieldCheck, Volume2, X } from 'lucide-react';
import gsap from 'gsap';
import visaInterviewData from '../../data/visaInterviewData.json';
import { lookupDictionary } from '../../lib/translator';
import type { ActionStreetProfile } from './ActionStreetContext';
import { glass } from './shared/glass';
import { matchesDs160Answer, type IntendedStay, type TripPurpose, type VisaOnboardingRecord } from '../../lib/actionStreet/visaOnboarding';

type Phase = 'ds160' | 'interview' | 'approved' | 'flight' | 'immigration';

interface Props {
  profile: ActionStreetProfile;
  onSave: (record: VisaOnboardingRecord) => boolean;
  onBeginArrival: () => void;
  onComplete: () => void;
  onExit?: () => void;
}

function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

function speak(text: string, role: string): void {
  if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.pitch = role.startsWith('CBP') ? 0.86 : 0.92;
    utterance.rate = 0.92;
    window.speechSynthesis.speak(utterance);
  } catch (error) {
    console.warn('O navegador não conseguiu iniciar a voz do onboarding.', error);
  }
}

function playStampSound(): void {
  if (typeof window.AudioContext === 'undefined') return;
  try {
    const audio = new window.AudioContext();
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(980, audio.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(210, audio.currentTime + 0.12);
    gain.gain.setValueAtTime(0.18, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.16);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.onended = () => void audio.close();
    oscillator.start();
    oscillator.stop(audio.currentTime + 0.16);
  } catch (error) {
    console.warn('O navegador não conseguiu reproduzir o som do carimbo.', error);
  }
}

function normalizeEnglishWord(word: string): string {
  return word.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z']/g, '');
}

function InteractivePrompt({
  text,
  excludedWords,
  selectedWord,
  onWordClick,
}: {
  text: string;
  excludedWords?: string[];
  selectedWord: string | null;
  onWordClick: (word: string) => void;
}) {
  const excluded = new Set(excludedWords?.map(normalizeEnglishWord) ?? []);

  return text.split(/(\s+)/).map((token, index) => {
    const word = normalizeEnglishWord(token);
    if (!word || excluded.has(word)) return token;

    return (
      <button
        key={`${index}-${word}`}
        type="button"
        aria-label={`Ver tradução e ouvir ${word}`}
        aria-pressed={selectedWord === word}
        onClick={() => onWordClick(word)}
        className="notranslate mx-px inline rounded-sm border-b border-dotted border-white/40 px-px text-white/95 transition-colors hover:border-amber-200 hover:text-amber-100 focus-visible:outline focus-visible:outline-1 focus-visible:outline-amber-200"
        title="Clique para ver a tradução e ouvir a pronúncia"
        translate="no"
      >
        {token}
      </button>
    );
  });
}

function InterviewWordHint({
  word,
  translation,
  role,
  onClose,
}: {
  word: string;
  translation: string | null;
  role: string;
  onClose: () => void;
}) {
  return (
    <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-amber-200/20 bg-amber-100/5 px-3 py-2" role="status" aria-live="polite">
      <div className="min-w-0">
        <p className="text-[10px] font-black uppercase tracking-wide text-amber-100">{word}</p>
        <p className="mt-0.5 text-xs text-white/80">
          {translation ?? 'Tradução offline não disponível para esta palavra.'}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={() => speak(word, role)}
          aria-label={`Ouvir pronúncia de ${word}`}
          className="rounded-lg p-2 text-white/70 hover:bg-white/10 hover:text-amber-100"
        >
          <Volume2 className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar tradução"
          className="rounded-lg p-2 text-white/60 hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

function DigitalPassport({
  profile,
  visaApproved,
  admitted,
}: {
  profile: ActionStreetProfile;
  visaApproved: boolean;
  admitted: boolean;
}) {
  const [photoFailed, setPhotoFailed] = useState(false);
  const playerName = [profile.firstName, profile.lastName].filter(Boolean).join(' ') || 'Viajante';
  const initials = playerName.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();

  return (
    <div className="relative isolate overflow-hidden rounded-3xl border border-amber-100/35 bg-gradient-to-br from-[#0c1a2e] via-[#173353] to-[#0a1525] p-4 text-white shadow-[0_18px_48px_rgba(0,0,0,0.35)] sm:p-5">
      <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(244,211,142,0.16),transparent_48%)]" />
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-100/70 to-transparent" />
      <Globe className="pointer-events-none absolute -right-7 top-8 h-40 w-40 text-amber-100/[0.08]" strokeWidth={0.7} aria-hidden="true" />
      <div className="relative">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-100/30 bg-amber-100/10 text-amber-100">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-[9px] font-black uppercase tracking-[0.16em] text-amber-50/90">Brazilian in Action</p>
              <p className="text-[9px] font-bold uppercase leading-tight tracking-wide text-white/60">Passaporte digital · treinamento</p>
            </div>
          </div>
          <span className="shrink-0 rounded-full border border-amber-100/30 bg-amber-100/10 px-2.5 py-1 text-[8px] font-black uppercase tracking-wider text-amber-50">
            Simulação
          </span>
        </div>
        <div className="my-4 border-t border-amber-100/15" />
        <div className="grid grid-cols-[4.25rem_minmax(0,1fr)] items-center gap-4 sm:grid-cols-[5.25rem_minmax(0,1fr)]">
          <div className="relative aspect-[0.78] overflow-hidden rounded-xl border border-amber-100/55 bg-slate-800 text-sm font-black text-amber-50 shadow-lg">
            {profile.photoUrl && !photoFailed ? (
              <img
                src={profile.photoUrl}
                alt={`Foto de ${playerName}`}
                className="h-full w-full object-cover"
                onError={() => setPhotoFailed(true)}
              />
            ) : (
              <span className="flex h-full items-center justify-center bg-gradient-to-br from-slate-700 to-slate-950">{initials}</span>
            )}
            <span aria-hidden="true" className="pointer-events-none absolute inset-1 rounded-lg border border-white/15" />
          </div>
          <div className="min-w-0">
            <p className="text-[8px] font-black uppercase tracking-[0.18em] text-amber-100/70">Viajante · Brasil</p>
            <p className="mt-1 break-words text-base font-black uppercase leading-tight sm:text-lg">{playerName}</p>
            <p className="mt-1 truncate text-[10px] font-medium text-white/65">
              {profile.city || profile.country
                ? [profile.city, profile.country].filter(Boolean).join(', ')
                : 'Brazil · Brazilian in Action'}
            </p>
            <p className="mt-3 inline-flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-wide text-sky-100">
              <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
              Próximo destino · New York City
            </p>
          </div>
        </div>
        {(visaApproved || admitted) && (
          <div className="mt-4 flex flex-wrap gap-2 border-t border-amber-100/15 pt-3">
            {visaApproved && (
              <span data-passport-stamp="visa" className="inline-flex rotate-[-4deg] items-center gap-1.5 rounded-lg border border-emerald-200/50 bg-emerald-300/10 px-2.5 py-1.5 text-[8px] font-black uppercase leading-tight text-emerald-100">
                <Check className="h-3 w-3" aria-hidden="true" />
                U.S. Visa B1/B2 · Training Only
              </span>
            )}
            {admitted && (
              <span data-passport-stamp="admission" className="inline-flex rotate-[3deg] items-center gap-1.5 rounded-lg border border-emerald-200/50 bg-emerald-300/10 px-2.5 py-1.5 text-[8px] font-black uppercase leading-tight text-emerald-100">
                <Check className="h-3 w-3" aria-hidden="true" />
                Admitted · JFK · Training Only
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function VisaOnboardingModal({ profile, onSave, onBeginArrival, onComplete, onExit }: Props) {
  const [phase, setPhase] = useState<Phase>('ds160');
  const [purpose, setPurpose] = useState<TripPurpose | null>(null);
  const [intendedStay, setIntendedStay] = useState<IntendedStay | null>(null);
  const [destinationSelected, setDestinationSelected] = useState(false);
  const [showDs160Confirmation, setShowDs160Confirmation] = useState(false);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [retryUsed, setRetryUsed] = useState(false);
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [answerFeedback, setAnswerFeedback] = useState('');
  const [answerHint, setAnswerHint] = useState('');
  const [answerCorrect, setAnswerCorrect] = useState(false);
  const [typing, setTyping] = useState(false);
  const [immigrationAnswer, setImmigrationAnswer] = useState<string | null>(null);
  const [immigrationFeedback, setImmigrationFeedback] = useState('');
  const [visaApproved, setVisaApproved] = useState(false);
  const [visaApprovedAt, setVisaApprovedAt] = useState<number | null>(null);
  const [admitted, setAdmitted] = useState(false);
  const [admissionRecord, setAdmissionRecord] = useState<VisaOnboardingRecord | null>(null);
  const [storageError, setStorageError] = useState('');
  const [selectedInterviewWord, setSelectedInterviewWord] = useState<{ word: string; translation: string | null } | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const passportRef = useRef<HTMLDivElement>(null);
  const planeRef = useRef<SVGSVGElement>(null);
  const typingTimer = useRef<number | null>(null);
  const onBeginArrivalRef = useRef(onBeginArrival);
  const onCompleteRef = useRef(onComplete);
  const playerName = [profile.firstName, profile.lastName].filter(Boolean).join(' ') || 'traveler';
  const consularQuestions = visaInterviewData.consularInterview.questions;
  const currentQuestion = consularQuestions[questionIndex];
  const playerPrompt = currentQuestion?.prompt.replace('{{playerName}}', playerName);
  const immigration = visaInterviewData.airportImmigration;
  const hasForm = purpose !== null && intendedStay !== null && destinationSelected;
  const promptRole = phase === 'immigration'
    ? immigration.officerRole
    : visaInterviewData.consularInterview.officerRole;
  const promptNameWords = phase === 'interview' ? playerName.split(/\s+/).map(normalizeEnglishWord) : [];

  onBeginArrivalRef.current = onBeginArrival;
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const context = gsap.context(() => {
      if (!prefersReducedMotion()) {
        gsap.fromTo(dialog, { opacity: 0, y: 18, scale: 0.985 }, {
          opacity: 1,
          y: 0,
          scale: 1,
          duration: 0.36,
          ease: 'power2.out',
          clearProps: 'transform',
        });
      }
    }, dialog);
    dialog.querySelector<HTMLElement>('button:not([disabled])')?.focus();
    return () => {
      context.revert();
      if (typingTimer.current !== null) window.clearTimeout(typingTimer.current);
      window.speechSynthesis?.cancel();
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, []);

  useEffect(() => {
    if (phase !== 'interview' && phase !== 'immigration') return;
    const prompt = phase === 'interview' ? playerPrompt : immigration.prompt;
    const role = phase === 'interview'
      ? visaInterviewData.consularInterview.officerRole
      : immigration.officerRole;
    if (!prompt) return;
    setTyping(true);
    typingTimer.current = window.setTimeout(() => {
      setTyping(false);
      speak(prompt, role);
      typingTimer.current = null;
    }, 800);
    return () => {
      if (typingTimer.current !== null) {
        window.clearTimeout(typingTimer.current);
        typingTimer.current = null;
      }
      window.speechSynthesis?.cancel();
    };
  }, [phase, questionIndex, playerPrompt, immigration.prompt, immigration.officerRole]);

  useEffect(() => {
    setSelectedInterviewWord(null);
  }, [phase, questionIndex]);

  const handleInterviewWordClick = (word: string) => {
    const cleanWord = normalizeEnglishWord(word);
    if (!cleanWord) return;
    const translation = visaInterviewData.wordTranslations[cleanWord] ?? lookupDictionary(cleanWord);
    setSelectedInterviewWord({ word: cleanWord, translation });
    speak(cleanWord, promptRole);
  };

  useEffect(() => {
    if (phase !== 'approved') return;
    speak(visaInterviewData.consularInterview.approval, visaInterviewData.consularInterview.officerRole);
    const stamp = passportRef.current?.querySelector<HTMLElement>('[data-passport-stamp="visa"]');
    if (!stamp || prefersReducedMotion()) return;
    const context = gsap.context(() => {
      gsap.fromTo(stamp, { scale: 2.3, rotation: -22, opacity: 0 }, {
        scale: 1,
        rotation: -7,
        opacity: 1,
        duration: 0.36,
        ease: 'back.out(1.7)',
      });
    }, stamp);
    return () => context.revert();
  }, [phase]);

  useEffect(() => {
    if (phase !== 'flight') return;
    const plane = planeRef.current;
    if (!plane || prefersReducedMotion()) {
      setPhase('immigration');
      return;
    }
    const context = gsap.context(() => {
      gsap.fromTo(plane, { x: -145, opacity: 0.2 }, {
        x: 145,
        opacity: 1,
        duration: 1.65,
        ease: 'power1.inOut',
        onComplete: () => setPhase('immigration'),
      });
    }, plane);
    return () => context.revert();
  }, [phase]);

  useEffect(() => {
    if (!admitted || !admissionRecord) return;
    const overlay = overlayRef.current;
    const stamp = passportRef.current?.querySelector<HTMLElement>('[data-passport-stamp="admission"]');
    if (!overlay) return;
    let active = true;
    const finish = () => {
      if (active) onCompleteRef.current();
    };
    onBeginArrivalRef.current();
    if (prefersReducedMotion()) {
      finish();
      return () => {
        active = false;
      };
    }

    const context = gsap.context(() => {
      const timeline = gsap.timeline({ onComplete: finish });
      timeline.to(overlay, { opacity: 0, duration: 0.58, ease: 'power2.inOut' }, 0);
      if (stamp) {
        timeline.fromTo(stamp, { scale: 2.4, rotation: 14, opacity: 0 }, {
          scale: 1,
          rotation: 4,
          opacity: 1,
          duration: 0.34,
          ease: 'back.out(1.7)',
        }, 0);
      }
    }, overlay);
    return () => {
      active = false;
      context.revert();
    };
  }, [admitted, admissionRecord]);

  const confirmDs160 = () => {
    if (!hasForm) return;
    if (!showDs160Confirmation) {
      setShowDs160Confirmation(true);
      return;
    }
    setShowDs160Confirmation(false);
    setQuestionIndex(0);
    setRetryUsed(false);
    setSelectedAnswer(null);
    setAnswerFeedback('');
    setAnswerHint('');
    setAnswerCorrect(false);
    setPhase('interview');
  };

  const chooseInterviewAnswer = (value: string, feedback: string, correct?: boolean) => {
    if (selectedAnswer !== null || !currentQuestion) return;
    const matchesForm = currentQuestion.consistencyField && purpose && intendedStay
      ? matchesDs160Answer(currentQuestion.consistencyField, value, { purpose, intendedStay })
      : correct === true;
    setSelectedAnswer(value);
    setAnswerCorrect(matchesForm);
    if (!matchesForm && currentQuestion.consistencyField) {
      setAnswerFeedback(currentQuestion.mismatchLine ?? 'Hold on, that is different from your DS-160.');
      setAnswerHint(currentQuestion.mismatchFeedback ?? 'Confira o DS-160 e tente novamente.');
      speak(currentQuestion.mismatchLine ?? 'Hold on, that is different from your DS-160.', visaInterviewData.consularInterview.officerRole);
      return;
    }
    setAnswerFeedback(feedback);
    setAnswerHint(matchesForm ? '' : 'Tente outra resposta. Você pode tentar novamente.');
  };

  const continueInterview = () => {
    if (!answerCorrect) {
      if (!retryUsed) {
        setRetryUsed(true);
        setSelectedAnswer(null);
        setAnswerFeedback('');
        setAnswerHint('');
        return;
      }
      setPhase('ds160');
      setShowDs160Confirmation(false);
      setQuestionIndex(0);
      setRetryUsed(false);
      setSelectedAnswer(null);
      setAnswerFeedback('');
      setAnswerHint('');
      setAnswerCorrect(false);
      return;
    }
    if (questionIndex < consularQuestions.length - 1) {
      setQuestionIndex((index) => index + 1);
      setRetryUsed(false);
      setSelectedAnswer(null);
      setAnswerFeedback('');
      setAnswerHint('');
      setAnswerCorrect(false);
      return;
    }
    setVisaApprovedAt(Date.now());
    setVisaApproved(true);
    setPhase('approved');
    playStampSound();
  };

  const answerImmigration = (value: string, feedback: string, correct: boolean) => {
    if (immigrationAnswer !== null) return;
    setImmigrationAnswer(value);
    setImmigrationFeedback(feedback);
    if (!correct || !purpose || !intendedStay) return;

    const record: VisaOnboardingRecord = {
      hasCompletedOnboarding: true,
      purpose,
      intendedStay,
      destination: 'new-york-city',
      visaApprovedAt: visaApprovedAt ?? Date.now(),
      admittedAt: Date.now(),
    };
    if (!onSave(record)) {
      setStorageError('Não foi possível salvar seu visto neste navegador. Verifique o espaço disponível e selecione a resposta correta novamente.');
      setImmigrationAnswer(null);
      return;
    }
    setStorageError('');
    setAdmissionRecord(record);
    setAdmitted(true);
    playStampSound();
  };

  const phaseLabel = phase === 'ds160'
    ? '1 · DS-160'
    : phase === 'interview' || phase === 'approved'
      ? '2 · Consular Interview'
      : '3 · JFK Airport';
  const journeyStep = phase === 'ds160'
    ? 0
    : phase === 'interview' || phase === 'approved'
      ? 1
      : 2;
  const passportVisaVisible = visaApproved || phase === 'flight' || phase === 'immigration';

  return (
    <div ref={overlayRef} className="absolute inset-0 z-[90] flex items-center justify-center overflow-y-auto bg-slate-950/85 p-2 text-white sm:p-6">
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Simulação de passaporte e viagem pelos Estados Unidos · treinamento, não oficial"
        className="my-auto w-full max-w-4xl rounded-3xl border border-white/15 bg-slate-950/90 p-3 shadow-[0_20px_80px_rgba(0,0,0,0.65)] backdrop-blur-[8px] sm:p-5"
      >
        <header className="relative mb-4 min-h-48 overflow-hidden rounded-3xl border border-white/15 bg-slate-900 sm:min-h-52">
          <img
            src={`${import.meta.env.BASE_URL}backgrounds/times-square-ny-1920.jpg`}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full object-cover object-center"
            fetchPriority="high"
          />
          <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-[#07111f] via-[#07111f]/85 to-[#07111f]/35" />
          <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-[#07111f]/90 via-transparent to-[#07111f]/20" />
          <div className="relative flex min-h-48 flex-col justify-between gap-5 p-4 sm:min-h-52 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-slate-950/35 px-3 py-1.5 text-[9px] font-black uppercase tracking-[0.16em] text-sky-50 backdrop-blur-sm">
                <Compass className="h-3.5 w-3.5 text-amber-200" aria-hidden="true" />
                Action Street · simulação educativa
              </p>
              <div className="flex shrink-0 items-center gap-2">
                <span className="inline-flex rounded-full border border-amber-200/35 bg-slate-950/45 px-2 py-1.5 text-[7px] font-black uppercase tracking-wide text-amber-100 backdrop-blur-sm sm:px-3 sm:text-[8px] sm:tracking-wider">
                  Simulação · não oficial
                </span>
                {onExit && (
                  <button type="button" onClick={onExit} aria-label="Voltar ao lobby" title="Voltar ao lobby" className={`${glass.iconButton} !bg-slate-950/55 backdrop-blur-sm`}>
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
            <div className="max-w-2xl">
              <h1 className="text-2xl font-black leading-tight text-white drop-shadow-lg sm:text-3xl">Sua viagem pelos EUA começa aqui</h1>
              <p className="mt-2 max-w-xl text-xs leading-relaxed text-white/85 drop-shadow sm:text-sm">
                Monte seu passaporte digital de treinamento e simule uma viagem pelos EUA, do formulário à chegada, praticando inglês.
              </p>
            </div>
          </div>
        </header>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <div className="space-y-3">
            <div ref={passportRef}>
              <DigitalPassport
                profile={profile}
                visaApproved={passportVisaVisible}
                admitted={admitted}
              />
            </div>

            <div className="grid grid-cols-3 gap-2" role="group" aria-label={`Etapa atual: ${phaseLabel}`}>
              {['DS-160', 'Consulado', 'JFK'].map((label, index) => {
                const complete = index < journeyStep;
                const active = index === journeyStep;
                return (
                  <div
                    key={label}
                    aria-current={active ? 'step' : undefined}
                    className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-[9px] font-black uppercase tracking-wider transition-colors sm:px-3 sm:text-[10px] ${
                      active
                        ? 'border-sky-200/35 bg-sky-300/10 text-sky-50'
                        : complete
                          ? 'border-emerald-200/20 bg-emerald-300/[0.06] text-emerald-100/80'
                          : 'border-white/10 bg-white/[0.03] text-white/40'
                    }`}
                  >
                    <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] ${
                      active ? 'bg-sky-200/20 text-sky-100' : complete ? 'bg-emerald-200/15 text-emerald-100' : 'bg-white/10 text-white/45'
                    }`}>
                      {complete ? <Check className="h-3 w-3" aria-hidden="true" /> : index + 1}
                    </span>
                    <span className="truncate">{label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.025] p-3 sm:p-4">
            {phase === 'ds160' && (
              <div className="space-y-4">
                <div className="flex items-center gap-2 border-b border-white/10 pb-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-sky-200/20 bg-sky-300/10">
                    <ShieldCheck className="h-4 w-4 text-sky-100" aria-hidden="true" />
                  </div>
                  <div>
                    <p className={glass.label}>Etapa 1 · formulário</p>
                    <h2 className="text-sm font-black">{visaInterviewData.ds160.title}</h2>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <fieldset className="rounded-2xl border border-white/10 bg-white/[0.025] p-3 sm:p-4">
                    <legend className="mb-2 text-xs font-bold text-white/80">{visaInterviewData.ds160.purposeLabel}</legend>
                    <div className="grid gap-2">
                      {visaInterviewData.ds160.purposeOptions.map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          aria-pressed={purpose === option.value}
                          onClick={() => {
                            if (option.value === 'tourism' || option.value === 'business') setPurpose(option.value);
                            setShowDs160Confirmation(false);
                          }}
                          className={`rounded-xl border px-3 py-2.5 text-left text-sm font-bold transition hover:-translate-y-0.5 ${
                            purpose === option.value ? 'border-sky-200/70 bg-sky-400/15 text-white shadow-[0_8px_24px_rgba(56,189,248,0.08)]' : 'border-white/15 bg-white/5 text-white/75 hover:bg-white/10'
                          }`}
                        >
                          {option.label} <span className="ml-1 text-[10px] text-white/55">{option.visaClass}</span>
                        </button>
                      ))}
                    </div>
                  </fieldset>

                  <fieldset className="rounded-2xl border border-white/10 bg-white/[0.025] p-3 sm:p-4">
                    <legend className="mb-2 text-xs font-bold text-white/80">{visaInterviewData.ds160.stayLabel}</legend>
                    <div className="grid gap-2">
                      {visaInterviewData.ds160.stayOptions.map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          aria-pressed={intendedStay === option.value}
                          onClick={() => {
                            if (option.value === '10-days' || option.value === '2-weeks' || option.value === '1-month') setIntendedStay(option.value);
                            setShowDs160Confirmation(false);
                          }}
                          className={`rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition hover:-translate-y-0.5 sm:text-sm ${
                            intendedStay === option.value ? 'border-sky-200/70 bg-sky-400/15 text-white shadow-[0_8px_24px_rgba(56,189,248,0.08)]' : 'border-white/15 bg-white/5 text-white/75 hover:bg-white/10'
                          }`}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  </fieldset>

                  <fieldset className="rounded-2xl border border-white/10 bg-white/[0.025] p-3 sm:col-span-2 sm:p-4">
                    <legend className="mb-2 text-xs font-bold text-white/80">{visaInterviewData.ds160.destinationLabel}</legend>
                    <button
                      type="button"
                      aria-pressed={destinationSelected}
                      onClick={() => {
                        setDestinationSelected(true);
                        setShowDs160Confirmation(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left text-sm font-bold transition ${
                        destinationSelected ? 'border-sky-200/70 bg-sky-400/15 text-white' : 'border-white/15 bg-white/5 text-white/75 hover:bg-white/10'
                      }`}
                    >
                      <span>{visaInterviewData.ds160.destination.label} <span className="text-xs font-medium text-white/55">· {visaInterviewData.ds160.destination.country}</span></span>
                      <span className="rounded-full border border-emerald-200/30 px-2 py-0.5 text-[9px] font-black uppercase text-emerald-100">Desbloqueada</span>
                    </button>
                  </fieldset>
                </div>

                {showDs160Confirmation && (
                  <div className="rounded-xl border border-emerald-200/25 bg-emerald-300/10 px-3 py-2.5 text-xs font-bold leading-relaxed text-emerald-100" role="status">
                    {visaInterviewData.ds160.confirmation}
                  </div>
                )}
                <p className="text-[10px] leading-relaxed text-white/45">Exercício de idioma. Nenhuma solicitação oficial, taxa ou coleta biométrica é realizada.</p>
                {!hasForm && (
                  <p className="rounded-xl border border-sky-200/15 bg-sky-300/10 px-3 py-2 text-xs leading-relaxed text-sky-100" role="status">
                    Para continuar, selecione: finalidade da viagem, tempo de permanência e destino.
                  </p>
                )}
                <button type="button" onClick={confirmDs160} disabled={!hasForm} className={`w-full ${glass.primaryButton}`}>
                  {showDs160Confirmation ? 'Ir para a entrevista consular' : 'Confirmar DS-160'}
                  {showDs160Confirmation ? <ArrowRight className="h-4 w-4" /> : <Check className="h-4 w-4" />}
                </button>
          </div>
        )}

        {phase === 'interview' && currentQuestion && (
          <div className="space-y-3">
            <div className={`${glass.chip} !rounded-2xl px-4 py-3`}>
              <p className={glass.label}>{visaInterviewData.consularInterview.officerRole} · Pergunta {questionIndex + 1} de {consularQuestions.length}</p>
              {typing ? (
                <p className="mt-2 text-sm font-semibold text-white/55" role="status" aria-live="polite">Typing...</p>
              ) : (
                <p className="mt-2 text-base font-semibold leading-relaxed">
                  <InteractivePrompt
                    text={playerPrompt ?? ''}
                    excludedWords={promptNameWords}
                    selectedWord={selectedInterviewWord?.word ?? null}
                    onWordClick={handleInterviewWordClick}
                  />
                </p>
              )}
              {selectedInterviewWord && (
                <InterviewWordHint
                  word={selectedInterviewWord.word}
                  translation={selectedInterviewWord.translation}
                  role={promptRole}
                  onClose={() => setSelectedInterviewWord(null)}
                />
              )}
            </div>
            {!typing && (
              <div className="space-y-2">
                {currentQuestion.options.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    disabled={selectedAnswer !== null}
                    onClick={() => chooseInterviewAnswer(option.value, option.feedback, option.correct)}
                    className={`w-full rounded-xl border px-3 py-2.5 text-left text-sm font-semibold leading-relaxed transition disabled:cursor-default ${
                      selectedAnswer === option.value
                        ? answerCorrect
                          ? 'border-emerald-200/60 bg-emerald-300/15 text-white'
                          : 'border-amber-200/50 bg-amber-300/10 text-white'
                        : 'border-white/15 bg-white/5 text-white/80 hover:bg-white/10'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            )}
            {selectedAnswer !== null && (
              <div className="space-y-2" role="status" aria-live="polite">
                <p className={`rounded-xl border px-3 py-2 text-xs leading-relaxed ${answerCorrect ? 'border-emerald-200/20 bg-emerald-300/10 text-emerald-100' : 'border-amber-200/20 bg-amber-300/10 text-amber-50'}`}>
                  {answerFeedback}
                  {answerHint && <span className="mt-1 block text-amber-100/80">{answerHint}</span>}
                </p>
                <button type="button" onClick={continueInterview} className={`w-full ${glass.primaryButton}`}>
                  {answerCorrect
                    ? questionIndex === consularQuestions.length - 1 ? 'Continuar para aprovação' : 'Continuar entrevista'
                    : retryUsed ? 'Revisar DS-160' : 'Tentar novamente'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {phase === 'approved' && (
          <div className="space-y-4 text-center">
            <div className="rounded-2xl border border-white/15 bg-slate-900/70 p-4">
              <p className={glass.label}>{visaInterviewData.consularInterview.officerRole}</p>
              <p className="mt-2 text-lg font-black text-emerald-100">{visaInterviewData.consularInterview.approval}</p>
            </div>
            <button type="button" onClick={() => setPhase('flight')} className={`w-full ${glass.primaryButton}`}>
              Board Flight to NYC <Plane className="h-4 w-4" />
            </button>
          </div>
        )}

        {phase === 'flight' && (
          <div className="space-y-5 py-6 text-center">
            <p className={glass.label}>Embarque · New York City</p>
            <div className="relative mx-auto flex h-16 max-w-md items-center justify-between overflow-hidden rounded-full border border-white/15 bg-slate-900/75 px-5">
              <span className="text-[10px] font-black uppercase tracking-wider text-white/65">Brazil</span>
              <span className="absolute left-1/2 top-1/2 h-px w-1/2 -translate-y-1/2 bg-gradient-to-r from-sky-200/10 via-sky-200/65 to-sky-200/10" />
              <Plane ref={planeRef} className="relative z-10 h-5 w-5 text-sky-100" aria-hidden="true" />
              <span className="text-[10px] font-black uppercase tracking-wider text-white/65">JFK · NYC</span>
            </div>
            <p className="text-sm text-white/65">Voo concluído. Apresentando sua pasta de viagem à imigração.</p>
          </div>
        )}

        {phase === 'immigration' && (
          <div className="space-y-3">
            <div className={`${glass.chip} !rounded-2xl px-4 py-3`}>
              <p className={glass.label}>{immigration.officerRole} · JFK Airport</p>
              {typing ? (
                <p className="mt-2 text-sm font-semibold text-white/55" role="status" aria-live="polite">Typing...</p>
              ) : (
                <p className="mt-2 text-base font-semibold leading-relaxed">
                  <InteractivePrompt
                    text={immigration.prompt}
                    selectedWord={selectedInterviewWord?.word ?? null}
                    onWordClick={handleInterviewWordClick}
                  />
                </p>
              )}
              {selectedInterviewWord && (
                <InterviewWordHint
                  word={selectedInterviewWord.word}
                  translation={selectedInterviewWord.translation}
                  role={promptRole}
                  onClose={() => setSelectedInterviewWord(null)}
                />
              )}
            </div>
            {!typing && !admitted && (
              <div className="space-y-2">
                {immigration.options.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    disabled={immigrationAnswer !== null}
                    onClick={() => answerImmigration(option.value, option.feedback, option.correct === true)}
                    className={`w-full rounded-xl border px-3 py-2.5 text-left text-sm font-semibold leading-relaxed transition disabled:cursor-default ${
                      immigrationAnswer === option.value
                        ? option.correct ? 'border-emerald-200/60 bg-emerald-300/15' : 'border-amber-200/50 bg-amber-300/10'
                        : 'border-white/15 bg-white/5 hover:bg-white/10'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            )}
            {immigrationFeedback && (
              <p className="rounded-xl border border-white/15 bg-slate-900/75 px-3 py-2 text-xs leading-relaxed text-white/80" role="status" aria-live="polite">
                {immigrationFeedback}
              </p>
            )}
            {immigrationAnswer && !admitted && (
              <button
                type="button"
                onClick={() => {
                  setImmigrationAnswer(null);
                  setImmigrationFeedback('');
                }}
                className={`w-full ${glass.secondaryButton}`}
              >
                Tentar responder novamente
              </button>
            )}
            {storageError && <p className="text-xs leading-relaxed text-rose-200" role="alert">{storageError}</p>}
          </div>
        )}
          </div>
        </div>
      </section>
    </div>
  );
}
