import React, { useEffect } from 'react';
import { Bookmark, MapPin, VolumeX, X } from 'lucide-react';

interface HowItWorksModalProps {
  onClose: () => void;
  onExploreNearby: () => void;
}

const STEPS = [
  {
    icon: MapPin,
    title: '1. Find a quiet spot',
    body: 'Explore nearby cafés, libraries, and coworking lounges around Downtown Plano. Search by name, or filter by noise level, distance, price, and amenities.',
  },
  {
    icon: VolumeX,
    title: '2. Check live noise, Wi-Fi & outlets',
    body: 'Open any space to see its live noise level, Wi-Fi quality, outlet availability, seating, and hours — plus recent check-ins from people who were just there.',
  },
  {
    icon: Bookmark,
    title: '3. Save it & check in',
    body: 'Save your favorites to your focus list, check in when you arrive to share the live vibe, and get alerted when a busy spot near you goes quiet.',
  },
];

export const HowItWorksModal: React.FC<HowItWorksModalProps> = ({
  onClose,
  onExploreNearby,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-[#05070A]/80 p-4 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="How QuietSpace works"
      onClick={onClose}
    >
      <div
        className="chrome-surface w-full max-w-lg rounded-3xl p-6 sm:p-7"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-medium tracking-wide text-[#49B8FF]">
              Downtown quiet zone index
            </p>
            <h2 className="mt-1 font-display text-2xl font-semibold tracking-tight text-[#F5F8FC]">
              How it works
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#3A4653] bg-[#151A21] text-[#AAB6C4] transition-colors hover:border-[#49B8FF]/60 hover:text-[#F5F8FC]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <ol className="mt-6 space-y-5">
          {STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <li key={step.title} className="flex gap-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#49B8FF]/40 bg-[#1683FF]/12 text-[#49B8FF]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="font-display text-base font-semibold text-[#F5F8FC]">
                    {step.title}
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-[#AAB6C4]">{step.body}</p>
                </div>
              </li>
            );
          })}
        </ol>

        <button
          type="button"
          onClick={() => {
            onClose();
            onExploreNearby();
          }}
          className="electric-cta mt-7 inline-flex min-h-[52px] w-full items-center justify-center rounded-2xl px-7 py-3.5 text-base font-semibold text-[#F5F8FC] transition-transform duration-150 active:scale-[0.98]"
        >
          Explore nearby
        </button>
      </div>
    </div>
  );
};
