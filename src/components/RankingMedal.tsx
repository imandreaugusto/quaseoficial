import { useEffect, useId, useRef } from 'react';
import { gsap } from 'gsap';

const palettes: Record<number, { light: string; mid: string; dark: string; ribbon: string; ribbonDark: string; glow: string }> = {
  1: { light: '#fff2ae', mid: '#edb83e', dark: '#80501a', ribbon: '#9567ff', ribbonDark: '#3d246e', glow: '#ffc85f' },
  2: { light: '#f5fbff', mid: '#b7cce3', dark: '#526b87', ribbon: '#5faef3', ribbonDark: '#1d456d', glow: '#b7e0ff' },
  3: { light: '#ffe1bd', mid: '#d8874c', dark: '#783a25', ribbon: '#f27c85', ribbonDark: '#742f49', glow: '#ffb17a' },
  4: { light: '#dcffff', mid: '#70d4d8', dark: '#23677b', ribbon: '#6ec8b8', ribbonDark: '#245c64', glow: '#81f0e2' }
};

export function RankingMedal({ rank, className = '' }: { rank: number; className?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const id = useId().replace(/:/g, '');
  const colors = palettes[rank];

  useEffect(() => {
    if (!ref.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const context = gsap.context(() => {
      gsap.fromTo(ref.current, { autoAlpha: 0, y: 12, scale: 0.88 }, {
        autoAlpha: 1, y: 0, scale: 1, duration: 0.6, delay: (rank - 1) * 0.08, ease: 'back.out(1.5)'
      });
      gsap.to('.medal-sparkle', {
        opacity: 0.25, scale: 0.75, transformOrigin: 'center', duration: 1.2,
        delay: 0.7 + rank * 0.2, repeat: 3, yoyo: true, ease: 'sine.inOut'
      });
    }, ref);
    return () => context.revert();
  }, [rank]);

  return (
    <span className={`inline-flex shrink-0 items-center justify-center ${className}`} aria-label={`${rank}º lugar`}>
      <svg ref={ref} viewBox="0 0 120 148" className="h-auto w-full overflow-visible" aria-hidden="true" style={{ filter: `drop-shadow(0 6px 12px ${colors.glow}55)` }}>
        <defs>
          <linearGradient id={`${id}-metal`} x1="0" y1="0" x2="1" y2="1">
            <stop stopColor={colors.light} /><stop offset=".35" stopColor={colors.mid} />
            <stop offset=".6" stopColor={colors.light} /><stop offset="1" stopColor={colors.dark} />
          </linearGradient>
          <linearGradient id={`${id}-face`} x1="0" y1="0" x2=".8" y2="1">
            <stop stopColor={colors.light} /><stop offset=".48" stopColor={colors.mid} /><stop offset="1" stopColor={colors.dark} />
          </linearGradient>
          <linearGradient id={`${id}-ribbon`} x1="0" y1="0" x2="1" y2="1">
            <stop stopColor={colors.ribbon} /><stop offset="1" stopColor={colors.ribbonDark} />
          </linearGradient>
        </defs>
        <path d="M22 8 48 4 67 50 45 67 32 53Z" fill={`url(#${id}-ribbon)`} stroke={colors.light} strokeOpacity=".35" strokeWidth="1.5" />
        <path d="m98 8-26-4-19 46 22 17 13-14Z" fill={`url(#${id}-ribbon)`} stroke={colors.light} strokeOpacity=".35" strokeWidth="1.5" />
        <path d="m31 11 15-2 15 37-11 8Z M89 11 74 9 59 46l11 8Z" fill="#fff" opacity=".14" />
        <circle cx="60" cy="93" r="44" fill={colors.dark} opacity=".7" />
        <circle cx="60" cy="88" r="44" fill={`url(#${id}-metal)`} stroke={colors.light} strokeWidth="2" />
        <circle cx="60" cy="88" r="37" fill={`url(#${id}-face)`} stroke={colors.dark} strokeOpacity=".6" strokeWidth="2" />
        <circle cx="60" cy="88" r="32" fill="none" stroke={colors.light} strokeOpacity=".65" strokeWidth="1.2" strokeDasharray="1 3" />
        <path d="M31 80c-2 12 2 23 12 29M89 80c2 12-2 23-12 29" fill="none" stroke={colors.light} strokeOpacity=".8" strokeWidth="2" strokeLinecap="round" />
        <g fill={colors.light} opacity=".8">
          <path d="m33 85-6-4 1 7 6 2Zm2 9-7-2 3 6 6 1Zm5 8-7 0 5 5 6-1Z" />
          <path d="m87 85 6-4-1 7-6 2Zm-2 9 7-2-3 6-6 1Zm-5 8 7 0-5 5-6-1Z" />
        </g>
        <text x="60" y="101" textAnchor="middle" fill={colors.dark} opacity=".5" fontFamily="Georgia, serif" fontSize="39" fontWeight="bold">{rank}</text>
        <text x="59" y="99" textAnchor="middle" fill={colors.light} fontFamily="Georgia, serif" fontSize="39" fontWeight="bold">{rank}</text>
        <path className="medal-sparkle" d="m23 47 2.5 6.5L32 56l-6.5 2.5L23 65l-2.5-6.5L14 56l6.5-2.5Zm72 21 1.7 4.3L101 74l-4.3 1.7L95 80l-1.7-4.3L89 74l4.3-1.7Z" fill="#fff9de" />
      </svg>
    </span>
  );
}
