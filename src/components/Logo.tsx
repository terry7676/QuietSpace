import React from 'react';

interface LogoProps {
  onClick?: () => void;
  compact?: boolean;
}

export const Logo: React.FC<LogoProps> = ({ onClick, compact = false }) => {
  const content = (
    <span className="inline-flex items-center gap-3 whitespace-nowrap shrink-0">
      <span className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-[#151A21] border border-[#3A4653] shadow-[inset_0_1px_0_rgba(245,248,252,0.08)]">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="text-[#49B8FF]"
        >
          {/* Outer focus ring */}
          <circle
            cx="12"
            cy="11"
            r="8.5"
            stroke="currentColor"
            strokeOpacity="0.35"
            strokeWidth="1.5"
          />
          {/* Location pin / focus point */}
          <path
            d="M12 4.5C8.96243 4.5 6.5 6.96243 6.5 10C6.5 13.75 12 19.5 12 19.5C12 19.5 17.5 13.75 17.5 10C17.5 6.96243 15.0376 4.5 12 4.5Z"
            stroke="#1683FF"
            strokeWidth="1.75"
            fill="rgba(22, 131, 255, 0.14)"
          />
          <circle cx="12" cy="10" r="2.25" fill="#F5F8FC" />
        </svg>
      </span>
      {!compact && (
        <span className="font-display text-lg font-semibold tracking-tight text-[#F5F8FC]">
          QuietSpace
        </span>
      )}
    </span>
  );

  if (!onClick) {
    return content;
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="QuietSpace — Return to welcome screen"
      className="inline-flex items-center rounded-xl py-1 pr-2 text-left transition-opacity duration-150 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#49B8FF]"
    >
      {content}
    </button>
  );
};
