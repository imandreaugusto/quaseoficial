import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, MessagesSquare } from 'lucide-react';
import gsap from 'gsap';
import { journeyStore } from '../../../lib/actionStreet/journeyStore';
import { persistenceManager } from '../../../lib/actionStreet/persistenceManager';
import { getDiscoveredSpotIds } from '../../../lib/actionStreet/discovery';
import { getVisaStatus } from '../../../lib/actionStreet/visa';
import { chooseLocalChallenge, type LocalChallenge } from '../../../lib/actionStreet/challengeEngine';
import { appendJournalEntry, createJournalEntry, spendChallengeTicket } from '../../../lib/actionStreet/progression';
import { useActionStreet } from '../ActionStreetContext';
import PassportModal, { type PassportTab } from '../Modals/PassportModal';
import { glass } from '../shared/glass';
import PolaroidCamera from '../PolaroidCamera';
import VocabularyCard from '../VocabularyCard/VocabularyCard';
import HUDBottom from './HUDBottom';
import HUDTop from './HUDTop';
import MiniMapGoogle from './MiniMapGoogle';
import MissionPanel from './MissionPanel';
import StreetChallengeModal from './StreetChallengeModal';
import StreetScene from './StreetScene';
import TravelCompanion from './TravelCompanion';
import SecretPager from './SecretPager';
import type { City } from '../../../types/actionStreet';

export interface StreetResume {
  spotId?: string;
  openMission?: boolean;
}

interface Props {
  cityId: string;
  onBack: () => void;
  onExploreSpot: (cityId: string, spotId: string) => void;
  onBoardNextCity: (cityId: string, spotId?: string) => void;
  onOpenDestination: (cityId?: string) => void;
  resume?: StreetResume;
}

interface PassportState {
  tab: PassportTab;
  highlight?: { stampId: string; kind: 'earn' | 'renew' };
}

function findEntrySpotId(city: City | undefined, preferredSpotId: string | undefined, unlockedRoutes: string[]): string {
  if (!city) return '';
  const available = (spot: City['spots'][number]) => !spot.requiresRoute || unlockedRoutes.includes(spot.requiresRoute);
  return city.spots.find((spot) => spot.id === preferredSpotId && available(spot))?.id
    ?? city.spots.find((spot) => spot.id === city.arrivalSpotId && available(spot))?.id
    ?? city.spots.find(available)?.id
    ?? city.spots[0]?.id
    ?? '';
}

export default function StreetViewer360({ cityId, onBack, onExploreSpot, onBoardNextCity, onOpenDestination, resume }: Props) {
  const { state, updateState, getCityData, allCities, profile, reportActivity } = useActionStreet();
  const city = getCityData(cityId);
  const [spotId, setSpotId] = useState(() => findEntrySpotId(
    city,
    resume?.openMission ? city?.mission.locationSpotId : resume?.spotId,
    state.unlockedRoutes
  ));
  const [hotspotId, setHotspotId] = useState<string | null>(null);
  const [showMission, setShowMission] = useState(() => resume?.openMission === true);
  const [showCamera, setShowCamera] = useState(false);
  const [passport, setPassport] = useState<PassportState | null>(null);
  const [challenge, setChallenge] = useState<LocalChallenge | null>(null);
  const [showPager, setShowPager] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<HTMLDivElement>(null);
  const traveling = useRef(false);
  const arrivalRecorded = useRef<string | null>(null);
  const travelTimeline = useRef<gsap.core.Timeline | null>(null);
  const travelContext = useRef<gsap.Context | null>(null);
  const activeCityId = useRef(cityId);
  const unlockedRoutes = useRef(state.unlockedRoutes);
  unlockedRoutes.current = state.unlockedRoutes;

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const context = gsap.context(() => {
      gsap.fromTo(root, { opacity: 0, scale: 1.06 }, { opacity: 1, scale: 1, duration: 0.9, ease: 'power2.out', clearProps: 'transform' });
    }, root);
    return () => {
      context.revert();
      travelContext.current?.revert();
      travelTimeline.current?.kill();
    };
  }, []);

  useEffect(() => {
    if (!city || arrivalRecorded.current === cityId) return;
    arrivalRecorded.current = cityId;
    updateState((previous) => {
      const visited = persistenceManager.visitCity(previous, cityId);
      return appendJournalEntry(
        visited.currentCity === cityId ? visited : { ...visited, currentCity: cityId },
        createJournalEntry(cityId, 'arrival', `Arrived in ${city.city}.`)
      );
    });
  }, [cityId, city, updateState]);

  useEffect(() => {
    if (!city) return;
    const cityChanged = activeCityId.current !== cityId;
    activeCityId.current = cityId;
    if (!cityChanged) return;
    const firstSpotId = findEntrySpotId(
      city,
      resume?.openMission ? city.mission.locationSpotId : resume?.spotId,
      unlockedRoutes.current
    );
    travelContext.current?.revert();
    travelContext.current = null;
    travelTimeline.current = null;
    traveling.current = false;
    setSpotId(firstSpotId);
    setHotspotId(null);
    setShowMission(false);
    setShowCamera(false);
    setChallenge(null);
    setPassport(null);
    setShowPager(false);
    updateState((previous) => previous.currentCity === cityId ? previous : { ...previous, currentCity: cityId });
  }, [cityId, city, resume?.openMission, resume?.spotId, updateState]);

  useEffect(() => {
    if (spotId) {
      updateState((previous) => persistenceManager.discoverSpot(previous, cityId, spotId));
    }
  }, [cityId, spotId, updateState]);

  useEffect(() => {
    if (spotId) journeyStore.patch({ view: 'street360', cityId, spotId }, profile?.userId);
  }, [cityId, spotId, profile?.userId]);

  const collectedIds = useMemo(() => new Set(state.souvenirs.map((item) => item.id)), [state.souvenirs]);
  const discoveredSpotIds = useMemo(
    () => getDiscoveredSpotIds(allCities, state.discoveredSpots, state.souvenirs),
    [allCities, state.discoveredSpots, state.souvenirs]
  );

  if (!city) return null;
  const spot = city.spots.find((item) => item.id === spotId) ?? city.spots[0];
  const hotspots = city.hotspots.filter((item) => item.spotId === spot.id);
  const guide = spot.guide ?? city.touristGuide;
  const missionDone = state.completedMissions.includes(city.mission.id);
  const visaExpired = getVisaStatus(state, city.id).expired;
  const anyVisaExpired = state.stamps.some((stamp) => getVisaStatus(state, stamp.cityId).expired);
  const streetPaused = Boolean(hotspotId || showMission || showCamera || passport || challenge || showPager);

  const travel = (nextSpotId: string) => {
    if (traveling.current || nextSpotId === spot.id) return;
    const destination = city.spots.find((item) => item.id === nextSpotId);
    if (!destination || (destination.requiresRoute && !state.unlockedRoutes.includes(destination.requiresRoute))) return;
    traveling.current = true;
    travelTimeline.current?.kill();
    travelContext.current?.revert();
    travelContext.current = gsap.context(() => {
      travelTimeline.current = gsap.timeline({
        onComplete: () => {
          traveling.current = false;
          travelTimeline.current = null;
        },
      });
      travelTimeline.current
        .to(sceneRef.current, { opacity: 0, duration: 0.4 })
        .call(() => {
          setSpotId(nextSpotId);
          updateState((previous) => appendJournalEntry(
            previous,
            createJournalEntry(cityId, 'arrival', `Visited ${destination.name}.`)
          ));
          reportActivity('travel', cityId, nextSpotId);
        })
        .to(sceneRef.current, { opacity: 1, duration: 0.7 });
    }, sceneRef);
  };

  const openMission = () => {
    if (city.mission.locationSpotId) travel(city.mission.locationSpotId);
    setShowMission(true);
  };

  const boardNextMission = (nextCityId: string) => {
    const destination = allCities.find((item) => item.id === nextCityId);
    if (!destination) return;
    const missionSpotId = destination.mission.locationSpotId
      ?? destination.arrivalSpotId
      ?? destination.spots[0]?.id;
    onBoardNextCity(destination.id, missionSpotId);
  };

  const exploreSpot = (targetCityId: string, targetSpotId: string) => {
    setPassport(null);
    if (targetCityId === city.id) {
      travel(targetSpotId);
      return;
    }
    onExploreSpot(targetCityId, targetSpotId);
  };

  const startChallenge = () => {
    const updated = spendChallengeTicket(state);
    if (!updated) return;
    updateState(() => updated);
    const previousChallengeId = [...state.journal].reverse().find((entry) => entry.type === 'challenge')?.detail?.split(':')[0];
    setChallenge(chooseLocalChallenge(previousChallengeId));
  };

  return (
    <div ref={rootRef} className="absolute inset-0 bg-slate-950 text-white">
      <div ref={sceneRef} className="absolute inset-0">
        <StreetScene
          city={city}
          spot={spot}
          hotspots={hotspots}
          collectedIds={collectedIds}
          onHotspot={setHotspotId}
          paused={streetPaused}
        />
      </div>
      <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-slate-950/70 to-transparent" />

      <HUDTop
        cityName={city.city}
        spotName={spot.name}
        balance={state.balance}
        streak={state.streak.count}
        visaAlert={anyVisaExpired}
        weatherPreset={city.weatherPreset}
        onBack={onBack}
        onOpenCamera={() => setShowCamera(true)}
        onPassport={() => setPassport({ tab: 'stamps' })}
        onBackpack={() => setPassport({ tab: 'backpack' })}
        onNotebook={() => setPassport({ tab: 'slang' })}
      />

      <button
        type="button"
        onClick={openMission}
        className={`absolute left-4 top-[8.25rem] z-20 flex max-w-[min(20rem,calc(100vw-2rem))] items-center gap-3 px-4 py-3 text-left transition hover:bg-white/10 sm:left-6 ${glass.panelOverImagery} !rounded-2xl`}
      >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/25 bg-violet-500/40">
            {missionDone ? <Check className="h-4 w-4" /> : <MessagesSquare className="h-4 w-4" />}
          </span>
          <span className="min-w-0">
            <span className={`block ${glass.label}`}>{missionDone ? 'Missão concluída · praticar novamente' : 'Missão atual · toque para começar'}</span>
            <span className="block truncate text-sm font-black">{city.mission.title}</span>
            {visaExpired && <span className="block text-[11px] font-bold text-amber-300">Visto expirado · bônus desligados</span>}
          </span>
      </button>

      <HUDBottom key={spot.id} title={guide.title} text={guide.text} />
      <MiniMapGoogle
        city={city}
        currentSpotId={spot.id}
        discoveredSpotIds={discoveredSpotIds}
        unlockedRoutes={state.unlockedRoutes}
        onTravel={travel}
      />
      <TravelCompanion
        cityId={city.id}
        spotId={spot.id}
        paused={streetPaused}
        onStartChallenge={startChallenge}
        onHotspot={setHotspotId}
      />
      <SecretPager
        cityId={city.id}
        spotId={spot.id}
        paused={streetPaused}
        onModalChange={setShowPager}
        onOpenPassport={(stampId) => setPassport({ tab: 'stamps', highlight: { stampId, kind: 'earn' } })}
      />

      {hotspotId && <VocabularyCard cityId={city.id} hotspotId={hotspotId} onClose={() => setHotspotId(null)} />}
      {showCamera && <PolaroidCamera cityId={city.id} cityName={city.city} spotName={spot.name} onClose={() => setShowCamera(false)} />}
      {challenge && (
        <StreetChallengeModal
          cityId={city.id}
          spotId={spot.id}
          challenge={challenge}
          onClose={() => setChallenge(null)}
        />
      )}
      {showMission && (
        <MissionPanel
          cityId={city.id}
          onClose={() => setShowMission(false)}
          onLocationChange={(nextSpotId) => travel(nextSpotId)}
          onAdvanceToCity={boardNextMission}
          onOpenDestination={onOpenDestination}
        />
      )}
      {passport && (
        <PassportModal
          initialTab={passport.tab}
          highlight={passport.highlight}
          onClose={() => setPassport(null)}
          onExploreSpot={exploreSpot}
        />
      )}
    </div>
  );
}
