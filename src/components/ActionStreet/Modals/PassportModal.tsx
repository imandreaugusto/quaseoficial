import { useEffect, useRef, useState } from 'react';
import { Banknote, BookMarked, BookOpen, Backpack, Check, Globe, Lock, MapPin, Plane, ScrollText, ShieldCheck, X } from 'lucide-react';
import gsap from 'gsap';
import { getAdventureItem, getAdventurePhrase } from '../../../lib/actionStreet/adventureCatalog';
import { loadVisaOnboardingRecord } from '../../../lib/actionStreet/visaOnboarding';
import { getVisaStatus } from '../../../lib/actionStreet/visa';
import { useActionStreet } from '../ActionStreetContext';
import { glass } from '../shared/glass';
import DiscoveryAtlas from './DiscoveryAtlas';
import TravelJournal from './TravelJournal';
import StampBadge from '../shared/StampBadge';
import StreakChip from '../shared/StreakChip';
import VisaNotice from './VisaNotice';
import VisaRenewalQuiz from './VisaRenewalQuiz';
import ActionDollarNotes from '../ActionDollarNotes';
import StreetSlangNotebook from './StreetSlangNotebook';

export type PassportTab = 'stamps' | 'backpack' | 'journal' | 'slang' | 'dollars';
export interface PassportHighlight {
  stampId: string;
  kind: 'earn' | 'renew';
}

interface Props {
  initialTab: PassportTab;
  highlight?: PassportHighlight;
  onClose: () => void;
  onExploreSpot: (cityId: string, spotId: string) => void;
}

export default function PassportModal({ initialTab, highlight: initialHighlight, onClose, onExploreSpot }: Props) {
  const { state, allCities, speechRate, profile } = useActionStreet();
  const [tab, setTab] = useState<PassportTab>(initialTab);
  const [highlight, setHighlight] = useState<PassportHighlight | undefined>(initialHighlight);
  const [renewingCityId, setRenewingCityId] = useState<string | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (renewingCityId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, renewingCityId]);

  useEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    const context = gsap.context(() => {
      gsap.fromTo(card, { opacity: 0, y: 24, scale: 0.94 }, { opacity: 1, y: 0, scale: 1, duration: 0.3, ease: 'power2.out' });
    }, card);
    return () => context.revert();
  }, []);

  useEffect(() => {
    if (!highlight || tab !== 'stamps') return;
    const card = cardRef.current;
    const stamp = card?.querySelector<HTMLElement>(`[data-stamp-id="${highlight.stampId}"]`);
    if (!card || !stamp) return;

    const context = gsap.context(() => {
      const timeline = gsap.timeline({ delay: 0.2 });
      if (highlight.kind === 'earn') {
        timeline
          .fromTo(stamp, { scale: 2.5, rotation: -24, opacity: 0 }, { scale: 1, rotation: -8, opacity: 1, duration: 0.28, ease: 'power4.in' })
          .fromTo(card, { x: -5 }, { x: 0, duration: 0.24, ease: 'power2.out' }, '<')
          .fromTo(stamp, { filter: 'brightness(1.8)' }, { filter: 'brightness(1)', duration: 0.32 }, '<');
      } else {
        timeline
          .fromTo(stamp, { filter: 'saturate(0.4) brightness(0.8)', opacity: 0.6 }, { filter: 'saturate(1) brightness(1.4)', opacity: 1, duration: 0.3, ease: 'power2.out' })
          .fromTo(stamp, { scale: 1.2, rotation: -14 }, { scale: 1, rotation: -8, duration: 0.34, ease: 'power2.out' }, '<')
          .to(stamp, { filter: 'brightness(1)', duration: 0.32 });
      }
    }, card);
    return () => context.revert();
  }, [highlight, tab]);

  const earnedByCity = new Map(state.stamps.map((stamp) => [stamp.cityId, stamp]));
  const cityNames = new Map(allCities.map((city) => [city.id, city.city]));
  const visaOnboardingRecord = loadVisaOnboardingRecord(profile?.userId);
  const expiredCities = allCities
    .map((city) => ({ city, visa: getVisaStatus(state, city.id) }))
    .filter(({ visa }) => visa.hasStamp && visa.expired);

  return (
    <div className={`absolute inset-0 z-50 flex items-center justify-center p-4 ${glass.backdrop}`} onClick={onClose}>
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-label="Passaporte digital"
        onClick={(event) => event.stopPropagation()}
        className={`relative max-h-[92dvh] w-full max-w-3xl overflow-y-auto p-6 text-white ${glass.modal}`}
      >
        <div className="relative mb-4 flex items-center justify-between">
          <div>
            <p className={glass.label}>Action Street</p>
            <h2 className="text-xl font-black">Passaporte Digital</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className={glass.iconButton}>
            <X className="h-5 w-5" />
          </button>
        </div>

        <StreakChip count={state.streak.count} className="relative mb-4" />

        <div className={`relative mb-5 grid grid-cols-5 gap-1 p-1 ${glass.chip}`} role="tablist">
          {([
            ['stamps', 'Carimbos', BookOpen],
            ['backpack', 'Mochila', Backpack],
            ['journal', 'Diário', ScrollText],
            ['slang', 'Caderno', BookMarked],
            ['dollars', 'Dólares', Banknote],
          ] as const).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              title={label}
              className={`flex min-w-0 items-center justify-center gap-1 rounded-full border px-1.5 py-2 text-[10px] font-bold transition sm:gap-2 sm:px-3 sm:text-sm ${
                tab === id ? glass.chipActive + ' text-white' : 'border-transparent text-white/60 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>

        {tab === 'stamps' ? (
          <div className="relative">
            {visaOnboardingRecord && (
              <section
                className="relative isolate mb-5 overflow-hidden rounded-3xl border border-amber-100/25 bg-gradient-to-br from-[#0c1a2e] via-[#173353] to-[#0a1525] p-4 shadow-[0_18px_48px_rgba(0,0,0,0.28)] sm:p-5"
                aria-label="Visto e entrada simulados"
              >
                <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(244,211,142,0.13),transparent_48%)]" />
                <Globe className="pointer-events-none absolute -right-8 -top-8 h-40 w-40 text-amber-100/[0.07]" strokeWidth={0.7} aria-hidden="true" />
                <div className="relative">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-100/30 bg-amber-100/10 text-amber-100">
                        <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[9px] font-black uppercase tracking-[0.16em] text-amber-50/75">Action Street · passaporte digital</p>
                        <h3 className="mt-0.5 text-base font-black sm:text-lg">Sua jornada de treinamento</h3>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full border border-amber-100/30 bg-amber-100/10 px-2.5 py-1 text-[8px] font-black uppercase tracking-wider text-amber-50">
                      Simulação
                    </span>
                  </div>

                  <div className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,1fr)_13rem]">
                    <div className="min-w-0">
                      <p className="text-[9px] font-black uppercase tracking-[0.16em] text-sky-100/70">Prática de visto B1/B2 · chegada pelo JFK</p>
                      <p className="mt-1 text-xs leading-relaxed text-white/65">
                        Exercício educativo de viagem e inglês. Não é uma solicitação oficial e não gera documentos válidos.
                      </p>
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2">
                          <p className="text-[8px] font-black uppercase tracking-wider text-white/45">Finalidade</p>
                          <p className="mt-1 text-xs font-bold text-white/90">
                            {visaOnboardingRecord.purpose === 'tourism' ? 'Tourism / Vacation' : 'Business'}
                          </p>
                        </div>
                        <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2">
                          <p className="text-[8px] font-black uppercase tracking-wider text-white/45">Permanência simulada</p>
                          <p className="mt-1 text-xs font-bold text-white/90">
                            {visaOnboardingRecord.intendedStay === '10-days' ? '10 Days' : visaOnboardingRecord.intendedStay === '2-weeks' ? '2 Weeks' : '1 Month'}
                          </p>
                        </div>
                      </div>
                      <p className="mt-3 text-[10px] text-white/45">
                        Concluído em {new Date(visaOnboardingRecord.admittedAt).toLocaleDateString('pt-BR')}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <span className="inline-flex rotate-[-3deg] items-center gap-1.5 rounded-lg border border-emerald-200/45 bg-emerald-300/10 px-2.5 py-1.5 text-[8px] font-black uppercase tracking-wide text-emerald-100">
                          <Check className="h-3 w-3" aria-hidden="true" />
                          U.S. Visa B1/B2 · Training Only
                        </span>
                        <span className="inline-flex rotate-[2deg] items-center gap-1.5 rounded-lg border border-emerald-200/45 bg-emerald-300/10 px-2.5 py-1.5 text-[8px] font-black uppercase tracking-wide text-emerald-100">
                          <Check className="h-3 w-3" aria-hidden="true" />
                          Admitted · JFK · Training Only
                        </span>
                      </div>
                    </div>

                    <div className="relative min-h-36 overflow-hidden rounded-2xl border border-white/15 bg-slate-900 sm:min-h-full">
                      <img
                        src={`${import.meta.env.BASE_URL}backgrounds/empire-state-building-ny-1920.jpg`}
                        alt=""
                        aria-hidden="true"
                        loading="lazy"
                        className="absolute inset-0 h-full w-full object-cover"
                      />
                      <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/35 to-slate-950/10" />
                      <div className="absolute inset-x-0 bottom-0 p-3">
                        <p className="inline-flex items-center gap-1.5 text-[8px] font-black uppercase tracking-[0.16em] text-sky-100/80">
                          <MapPin className="h-3 w-3" aria-hidden="true" />
                          Próximo destino
                        </p>
                        <p className="mt-1 text-lg font-black text-white">New York City</p>
                        <p className="mt-1 inline-flex items-center gap-1.5 text-[10px] font-semibold text-white/65">
                          <Plane className="h-3 w-3" aria-hidden="true" />
                          JFK · Estados Unidos
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            )}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {allCities.map((city) => {
                const earned = earnedByCity.get(city.id);
                const expired = getVisaStatus(state, city.id).expired;
                return earned ? (
                  <div key={city.id} className="flex justify-center">
                    <StampBadge stamp={earned} expired={expired} hidden={highlight?.kind === 'earn' && earned.id === highlight.stampId} />
                  </div>
                ) : (
                  <div key={city.id} className="flex justify-center">
                    <div className="flex h-28 w-28 flex-col items-center justify-center gap-1 rounded-full border-2 border-dashed border-white/20 text-center text-white/40">
                      <Lock className="h-4 w-4" />
                      <span className="text-[10px] font-semibold uppercase">{city.stamp.subtitle}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {expiredCities.length > 0 && (
              <div className="mt-5 space-y-3">
                {expiredCities.map(({ city, visa }) => (
                  <VisaNotice key={city.id} stateName={city.stateName} days={visa.daysSince} onRenew={() => setRenewingCityId(city.id)} />
                ))}
              </div>
            )}
          </div>
        ) : tab === 'backpack' ? (
          <div className="relative space-y-5">
            <section aria-label="Itens de viagem">
              <div className="mb-2 flex items-center justify-between gap-3">
                <h3 className="font-black">Itens de viagem</h3>
                <span className={glass.label}>{state.inventory.length}</span>
              </div>
              {state.inventory.length ? (
                <ul className="grid gap-2 sm:grid-cols-2">
                  {state.inventory.map((itemId) => {
                    const item = getAdventureItem(itemId);
                    return (
                      <li key={itemId} className={`rounded-2xl px-4 py-3 ${glass.chip}`}>
                        <p className="font-bold">{item.name}</p>
                        {item.translation && <p className="mt-1 text-xs text-white/55">{item.translation}</p>}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className={`rounded-2xl px-4 py-4 text-sm text-white/55 ${glass.chip}`}>Os itens que você ganhar em conversas aparecerão aqui.</p>
              )}
            </section>

            <section aria-label="Expressões aprendidas">
              <div className="mb-2 flex items-center justify-between gap-3">
                <h3 className="font-black">Expressões aprendidas</h3>
                <span className={glass.label}>{state.learnedPhrases.length}</span>
              </div>
              {state.learnedPhrases.length ? (
                <ul className="grid gap-2 sm:grid-cols-2">
                  {state.learnedPhrases.map((phraseId) => {
                    const phrase = getAdventurePhrase(phraseId);
                    return (
                      <li key={phraseId} className={`rounded-2xl px-4 py-3 ${glass.chip}`}>
                        <p className="font-bold">{phrase.phrase}</p>
                        {phrase.translation && <p className="mt-1 text-xs text-white/55">{phrase.translation}</p>}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className={`rounded-2xl px-4 py-4 text-sm text-white/55 ${glass.chip}`}>As expressões que você aprender em conversas aparecerão aqui.</p>
              )}
            </section>

            <section aria-label="Atlas de descobertas">
              <h3 className="mb-2 font-black">Atlas de descobertas</h3>
              <DiscoveryAtlas onExploreSpot={onExploreSpot} />
            </section>
          </div>
        ) : tab === 'journal' ? (
          <TravelJournal state={state} cityNames={cityNames} />
        ) : tab === 'slang' ? (
          <StreetSlangNotebook cities={allCities} state={state} speechRate={speechRate} />
        ) : (
          <ActionDollarNotes balance={state.balance} />
        )}
      </div>

      {renewingCityId && (
        <VisaRenewalQuiz
          cityId={renewingCityId}
          onClose={() => setRenewingCityId(null)}
          onRenewed={(stampId) => {
            setRenewingCityId(null);
            setTab('stamps');
            setHighlight({ stampId, kind: 'renew' });
          }}
        />
      )}
    </div>
  );
}
