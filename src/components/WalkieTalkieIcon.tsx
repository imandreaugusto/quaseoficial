import React from 'react';

interface WalkieTalkieIconProps {
  size?: number;
  style?: React.CSSProperties;
  className?: string;
}

export const WalkieTalkieIcon: React.FC<WalkieTalkieIconProps> = ({
  size = 20,
  style,
  className,
}) => (
  <svg
    aria-hidden="true"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    style={style}
    className={className}
  >
    <path d="M9 4V2.5a1 1 0 0 1 1-1h5" />
    <rect x="6" y="4" width="13" height="18" rx="2" />
    <rect x="8.5" y="7" width="8" height="6" rx="1" />
    <path d="M10 9h5M10 11h5M4 9.5h2v4H4z" />
    <circle cx="12.5" cy="16.5" r="1.5" />
    <path d="M9 20h7" />
  </svg>
);
