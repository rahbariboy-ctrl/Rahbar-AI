import React from 'react';

interface LiveVoiceButtonProps {
  onClick: () => void;
  active?: boolean;
  size?: 'sm' | 'md';
  label?: string;
  className?: string;
  title?: string;
}

/**
 * Gemini Live-style voice call icon button (speaking face + soundwaves)
 * inspired by the user's reference screenshot.
 */
export function LiveVoiceButton({
  onClick,
  active = false,
  size = 'md',
  label,
  className = '',
  title = 'Start Live Voice Call (Gemini Live)',
}: LiveVoiceButtonProps) {
  const dim = size === 'sm' ? 'h-8 w-8' : 'h-9 w-9';
  const iconDim = size === 'sm' ? 'w-4 h-4' : 'w-[18px] h-[18px]';

  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={label || title}
      className={`relative inline-flex items-center justify-center rounded-full transition-all shrink-0 ${
        label ? 'px-3.5 gap-2 h-9' : dim
      } ${
        active
          ? 'bg-emerald-500/20 text-emerald-300 ring-2 ring-emerald-400/60 shadow-[0_0_16px_rgba(16,185,129,0.28)]'
          : 'bg-sky-400/15 hover:bg-sky-400/25 text-sky-200 ring-1 ring-sky-400/35 hover:ring-sky-300/60'
      } ${className}`}
    >
      {active && (
        <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
      )}
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={iconDim}
        aria-hidden="true"
      >
        <path d="M5.5 6.5c1.5-1.6 3.7-2 5.4-.9.7.5 1.1 1.3 1.1 2.2v1.6l1.8 2.2c.3.4.1 1-.4 1.1l-1 .2v1.8c0 1.4-1.1 2.5-2.5 2.5H8.5v2.3" />
        <path d="M16.5 9.8c.7.9.7 2.5 0 3.4" />
        <path d="M19.2 7.8c1.5 1.9 1.5 5.5 0 7.4" />
      </svg>
      {label && <span className="text-xs font-medium whitespace-nowrap">{label}</span>}
    </button>
  );
}
