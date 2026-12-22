import { useCallback, useEffect, useRef, useState } from 'react';
import type { TransitionEvent as ReactTransitionEvent } from 'react';
import { motion } from 'motion/react';
import { MapPin } from 'lucide-react';
import type { AppSettings } from '../types';
import { BACKGROUND_SLIDES } from '../data';

interface BackgroundSlideshowProps {
  settings: AppSettings;
  paused: boolean;
  hidden?: boolean;
}

type MediaSlide = { name: string; url: string };
type PendingSlide = {
  index: number;
  position: number;
  sequence: number[];
};

const SLIDE_CROSSFADE_DURATION_MS = 1000;

const getLandmarkImageUrl = (slide: (typeof BACKGROUND_SLIDES)[number]) =>
  window.innerWidth * window.devicePixelRatio > 1920 ? slide.highResolutionUrl : slide.url;

const imageSlides: MediaSlide[] = BACKGROUND_SLIDES.map((slide) => ({
  name: slide.name,
  url: getLandmarkImageUrl(slide),
}));

const mediaSlides = imageSlides;

const shuffleMediaIndexes = (avoidFirst?: number) => {
  const indexes = mediaSlides.map((_, index) => index);
  for (let index = indexes.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [indexes[index], indexes[swapIndex]] = [indexes[swapIndex], indexes[index]];
  }

  if (indexes.length > 1 && indexes[0] === avoidFirst) {
    const swapIndex = 1 + Math.floor(Math.random() * (indexes.length - 1));
    [indexes[0], indexes[swapIndex]] = [indexes[swapIndex], indexes[0]];
  }
  return indexes;
};

const brightness = (settings: AppSettings) =>
  settings.bgBright === 'darker'
    ? 'brightness(0.45) saturate(1.1)'
    : settings.bgBright === 'lighter'
      ? 'brightness(0.92) saturate(1.15)'
      : 'brightness(0.78) saturate(1.2)';

export function BackgroundSlideshow({ settings, paused, hidden = false }: BackgroundSlideshowProps) {
  const [sequence, setSequence] = useState(() => shuffleMediaIndexes());
  const [currentPosition, setCurrentPosition] = useState(0);
  const [currentIndex, setCurrentIndex] = useState(() => sequence[0] ?? 0);
  const [incomingIndex, setIncomingIndex] = useState<number | null>(null);
  const [isPreloading, setIsPreloading] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const pendingSlideRef = useRef<PendingSlide | null>(null);

  const finishTransition = useCallback(() => {
    const pendingSlide = pendingSlideRef.current;
    if (!pendingSlide) return;

    pendingSlideRef.current = null;
    setCurrentIndex(pendingSlide.index);
    setCurrentPosition(pendingSlide.position);
    setSequence(pendingSlide.sequence);
    setIncomingIndex(null);
    setIsTransitioning(false);
  }, []);

  const handleIncomingTransitionEnd = useCallback((event: ReactTransitionEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget && event.propertyName === 'opacity') finishTransition();
  }, [finishTransition]);

  const advanceToNext = useCallback(() => {
    if (isPreloading || incomingIndex !== null) return;

    const startsNewSequence = currentPosition + 1 >= sequence.length;
    const nextSequence = startsNewSequence
      ? shuffleMediaIndexes(currentIndex)
      : sequence;
    const nextPosition = startsNewSequence ? 0 : currentPosition + 1;
    const nextIndex = nextSequence[nextPosition] ?? currentIndex;
    const pendingSlide = { index: nextIndex, position: nextPosition, sequence: nextSequence };

    const nextSlide = mediaSlides[nextIndex];
    const preloadedImage = new Image();
    let handled = false;
    setIsPreloading(true);
    const showPreloadedSlide = () => {
      if (handled) return;
      handled = true;
      pendingSlideRef.current = pendingSlide;
      setIsPreloading(false);
      setIsTransitioning(false);
      setIncomingIndex(nextIndex);
    };

    preloadedImage.onload = showPreloadedSlide;
    preloadedImage.onerror = () => {
      if (handled) return;
      handled = true;
      console.error('Background slideshow image failed to load:', nextSlide.url);
      if (startsNewSequence) setSequence(nextSequence);
      setCurrentPosition(nextPosition);
      setIsPreloading(false);
      setIncomingIndex(null);
    };
    preloadedImage.src = nextSlide.url;
    if (preloadedImage.complete) {
      if (preloadedImage.naturalWidth > 0) showPreloadedSlide();
      else preloadedImage.onerror?.(new Event('error'));
    }
  }, [currentIndex, currentPosition, incomingIndex, isPreloading, sequence]);

  useEffect(() => {
    if (hidden || !settings.bgEnabled || paused || isPreloading || incomingIndex !== null) return;

    const slideDuration =
      (settings.bgInterval && settings.bgInterval > 0 ? settings.bgInterval : 8) * 1000;
    const slideTimer = window.setTimeout(() => {
      advanceToNext();
    }, slideDuration);

    return () => {
      window.clearTimeout(slideTimer);
    };
  }, [advanceToNext, currentIndex, hidden, incomingIndex, isPreloading, paused, settings.bgEnabled, settings.bgInterval]);

  useEffect(() => {
    if (incomingIndex === null) return;
    let transitionFrame = 0;
    const initialFrame = window.requestAnimationFrame(() => {
      transitionFrame = window.requestAnimationFrame(() => setIsTransitioning(true));
    });
    return () => {
      window.cancelAnimationFrame(initialFrame);
      window.cancelAnimationFrame(transitionFrame);
    };
  }, [incomingIndex]);

  useEffect(() => {
    if (incomingIndex === null || !isTransitioning) return;
    const fallbackTimer = window.setTimeout(
      finishTransition,
      SLIDE_CROSSFADE_DURATION_MS + 250,
    );
    return () => window.clearTimeout(fallbackTimer);
  }, [finishTransition, incomingIndex, isTransitioning]);

  useEffect(() => {
    if ((!hidden && settings.bgEnabled) || incomingIndex === null) return;
    finishTransition();
  }, [finishTransition, hidden, incomingIndex, settings.bgEnabled]);

  if (hidden || !settings.bgEnabled) return null;

  const currentSlide = mediaSlides[currentIndex];
  const incomingSlide = incomingIndex === null ? null : mediaSlides[incomingIndex];

  const renderMedia = (slide: MediaSlide, key: string, opacity: number) => {
    return (
      <div
        key={key}
        className="absolute inset-0 bg-cover bg-center"
        style={{
          opacity,
          backgroundImage: `url(${slide.url})`,
          filter: brightness(settings),
        }}
      />
    );
  };

  return (
    <>
      <div className="fixed inset-0 pointer-events-none z-[1] overflow-hidden bg-neutral-950">
        {renderMedia(currentSlide, 'current', 1)}
        {incomingSlide && (
          <div
            key={`incoming-${incomingSlide.name}`}
            className="background-slideshow-crossfade absolute inset-0 bg-cover bg-center"
            style={{
              opacity: isTransitioning ? 1 : 0,
              backgroundImage: `url(${incomingSlide.url})`,
              filter: brightness(settings),
            }}
            onTransitionEnd={handleIncomingTransitionEnd}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-black/10 to-black/55 pointer-events-none" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0, right: 'clamp(0.75rem, 2vw, 2rem)' }}
        transition={{ type: 'spring', damping: 25, stiffness: 240 }}
        style={{ position: 'fixed', right: 'clamp(0.75rem, 2vw, 2rem)', bottom: '12px', zIndex: 2500 }}
        className="select-none relative grid grid-cols-1 text-right items-center gap-2 p-1.5 px-3 rounded-2xl"
      >
        <div
          className="background-slideshow-crossfade col-start-1 row-start-1 flex max-w-[min(80vw,24rem)] items-center gap-1.5 text-xs font-medium text-white/90 drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]"
          style={{ opacity: incomingSlide && isTransitioning ? 0 : 1 }}
        >
          <MapPin size={12} className="text-amber-400 shrink-0" />
          <span className="font-semibold tracking-wide uppercase text-[11px] text-white/90">
            {currentSlide.name}
          </span>
        </div>
        {incomingSlide && (
          <div
            className="background-slideshow-crossfade col-start-1 row-start-1 flex max-w-[min(80vw,24rem)] items-center gap-1.5 text-xs font-medium text-white/90 drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]"
            style={{ opacity: isTransitioning ? 1 : 0 }}
          >
            <MapPin size={12} className="text-amber-400 shrink-0" />
            <span className="font-semibold tracking-wide uppercase text-[11px] text-white/90">
              {incomingSlide.name}
            </span>
          </div>
        )}
      </motion.div>
    </>
  );
}
