import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, MapPin, VolumeX, Wifi, Zap } from 'lucide-react';
import { Place } from '../types';
import { Logo } from './Logo';

interface WelcomeScreenProps {
  places: Place[];
  onExploreNearby: () => void;
  onPersonalize: () => void;
  onSeeHowItWorks: () => void;
  onSelectPlace: (placeId: string) => void;
}

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  places,
  onExploreNearby,
  onPersonalize,
  onSeeHowItWorks,
  onSelectPlace,
}) => {
  const [hoveredId, setHoveredId] = useState<string>(places[0]?.id ?? 'oak-bean-cafe');
  const activePreview = places.find((p) => p.id === hoveredId) ?? places[0];
  // Hero stat is computed from the same places list Explore shows, so the
  // count can never drift from the list again (it used to hardcode 12 while
  // Explore listed 19).
  const spacesWithin2Mi = places.filter((p) => p.distanceMiles <= 2).length;

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#0B0D10] text-[#F5F8FC]">
      {/* Ambient edge lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 h-[520px] w-[820px] -translate-x-1/2 rounded-full bg-[#1683FF]/12 blur-[120px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 right-0 h-[360px] w-[480px] rounded-full bg-[#49B8FF]/8 blur-[120px]"
      />

      {/* Minimal Top Bar */}
      <header className="relative z-10 mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-5 lg:px-10">
        <Logo />

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#AAB6C4]">
          <button
            type="button"
            onClick={onExploreNearby}
            className="hover:text-[#F5F8FC] transition-colors whitespace-nowrap shrink-0"
          >
            Explore
          </button>
          <button
            type="button"
            onClick={onPersonalize}
            className="hover:text-[#F5F8FC] transition-colors whitespace-nowrap shrink-0"
          >
            Personalize
          </button>
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={onExploreNearby}
            className="min-h-[44px] rounded-xl border border-[#3A4653] bg-[#151A21] px-4 py-2 text-xs font-medium text-[#F5F8FC] transition-colors hover:border-[#49B8FF]/60 hover:bg-[#1E2530] whitespace-nowrap shrink-0"
          >
            Open dashboard
          </button>
        </div>
      </header>

      {/* Main Hero Grid */}
      <main className="relative z-10 mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-6 pb-16 pt-6 lg:min-h-[calc(100vh-88px)] lg:grid-cols-12 lg:gap-10 lg:px-10 lg:py-10">
        {/* Left Copy Column */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-6 space-y-7"
        >
          <div className="space-y-4">
            <p className="text-sm font-medium tracking-wide text-[#49B8FF]">
              Downtown quiet zone index
            </p>
            <h1 className="font-display text-4xl font-semibold leading-[1.08] tracking-tight text-[#F5F8FC] sm:text-5xl lg:text-[3.5rem] [text-wrap:balance]">
              Find your focus zone.
            </h1>
            <p className="max-w-lg text-base leading-relaxed text-[#AAB6C4] sm:text-lg">
              QuietSpace finds quiet cafés, libraries, and coworking spots
              near you, with live noise levels, open hours, and directions —
              plus rides and community check-ins, so you know what it&apos;s
              like before you go.
            </p>
          </div>

          {/* Primary & Secondary Actions */}
          <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={onExploreNearby}
              className="electric-cta inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-2xl px-7 py-3.5 text-base font-semibold text-[#F5F8FC] transition-transform duration-150 active:scale-[0.98] whitespace-nowrap shrink-0"
            >
              <span>Explore nearby</span>
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onSeeHowItWorks}
              className="inline-flex min-h-[52px] items-center justify-center rounded-2xl border border-[#3A4653] bg-[#151A21]/80 px-6 py-3.5 text-sm font-medium text-[#AAB6C4] transition-colors hover:border-[#49B8FF]/50 hover:text-[#F5F8FC] whitespace-nowrap shrink-0"
            >
              See how it works
            </button>
          </div>

          {/* Subtle Acoustic Wave + Clean Metrics Strip */}
          <div className="border-t border-[#3A4653]/60 pt-6">
            <div className="grid grid-cols-3 gap-4 sm:gap-6">
              <div>
                <p className="font-mono text-xl font-medium tabular-nums text-[#F5F8FC] sm:text-2xl">
                  {spacesWithin2Mi}
                </p>
                <p className="mt-0.5 text-xs text-[#AAB6C4]">Spaces within 2 mi</p>
              </div>
              <div>
                <p className="font-mono text-xl font-medium tabular-nums text-[#31D6C1] sm:text-2xl">
                  Quiet
                </p>
                <p className="mt-0.5 text-xs text-[#AAB6C4]">Live ambient reports</p>
              </div>
              <div>
                <p className="font-mono text-xl font-medium tabular-nums text-[#49B8FF] sm:text-2xl">
                  24/7
                </p>
                <p className="mt-0.5 text-xs text-[#AAB6C4]">Libraries & studios</p>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Right Hero Visualization: Dark Futuristic City Radar Map */}
        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.55, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-6"
        >
          <div className="chrome-surface relative overflow-hidden rounded-3xl p-4 sm:p-5">
            {/* Subtle top glass reflection */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#49B8FF]/60 to-transparent"
            />

            {/* Interactive Dark City Radar Canvas */}
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[#3A4653]/70 bg-[#0B0D10]">
              {/* City Grid & Roads SVG */}
              <svg
                viewBox="0 0 400 300"
                className="h-full w-full"
                aria-label="Interactive preview of quiet spaces glowing on a dark city map"
              >
                <defs>
                  <radialGradient id="welcomeRadar" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#1683FF" stopOpacity="0.28" />
                    <stop offset="55%" stopColor="#1683FF" stopOpacity="0.06" />
                    <stop offset="100%" stopColor="#0B0D10" stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* Base city blocks */}
                <rect width="400" height="300" fill="#0B0D10" />
                <g fill="#12171E" stroke="#1E2631" strokeWidth="0.75">
                  <rect x="24" y="22" width="66" height="48" rx="4" />
                  <rect x="104" y="22" width="84" height="48" rx="4" />
                  <rect x="204" y="22" width="76" height="48" rx="4" />
                  <rect x="294" y="22" width="82" height="48" rx="4" />

                  <rect x="24" y="84" width="66" height="62" rx="4" />
                  <rect x="104" y="84" width="84" height="62" rx="4" />
                  <rect x="204" y="84" width="76" height="62" rx="4" />
                  <rect x="294" y="84" width="82" height="62" rx="4" />

                  <rect x="24" y="162" width="66" height="58" rx="4" />
                  <rect x="104" y="162" width="84" height="58" rx="4" />
                  <rect x="204" y="162" width="76" height="58" rx="4" />
                  <rect x="294" y="162" width="82" height="58" rx="4" />

                  <rect x="24" y="234" width="164" height="44" rx="4" />
                  <rect x="204" y="234" width="172" height="44" rx="4" />
                </g>

                {/* Arterial roads */}
                <g stroke="#293340" strokeWidth="1.5" fill="none">
                  <path d="M0 77 H400" />
                  <path d="M0 154 H400" />
                  <path d="M0 227 H400" />
                  <path d="M97 0 V300" />
                  <path d="M196 0 V300" />
                  <path d="M287 0 V300" />
                  <path d="M20 280 Q 170 210 385 60" stroke="#3A4653" strokeDasharray="3 4" />
                </g>

                {/* Radar sweep glow */}
                <circle cx="196" cy="154" r="130" fill="url(#welcomeRadar)" />
                <circle
                  cx="196"
                  cy="154"
                  r="58"
                  fill="none"
                  stroke="#1683FF"
                  strokeOpacity="0.26"
                  strokeWidth="1"
                />
                <circle
                  cx="196"
                  cy="154"
                  r="102"
                  fill="none"
                  stroke="#49B8FF"
                  strokeOpacity="0.18"
                  strokeDasharray="4 4"
                  strokeWidth="1"
                />

                {/* Minimal neighborhood labels */}
                <text x="112" y="40" fill="#5D6B7C" fontSize="8" fontFamily="DM Sans, sans-serif">
                  CIVIC CENTER
                </text>
                <text x="210" y="102" fill="#5D6B7C" fontSize="8" fontFamily="DM Sans, sans-serif">
                  DOWNTOWN
                </text>
                <text x="32" y="180" fill="#5D6B7C" fontSize="8" fontFamily="DM Sans, sans-serif">
                  ARTS DISTRICT
                </text>
                <text x="300" y="180" fill="#5D6B7C" fontSize="8" fontFamily="DM Sans, sans-serif">
                  MIDTOWN
                </text>

                {/* Acoustic quiet wave accent at bottom of map */}
                <path
                  d="M 16 266 Q 56 254, 96 266 T 176 266 T 256 266 T 336 266 T 384 266"
                  fill="none"
                  stroke="#1683FF"
                  strokeOpacity="0.35"
                  strokeWidth="1.25"
                />
              </svg>

              {/* Center User Radar Pulse */}
              <div
                className="pointer-events-none absolute left-[49%] top-[51%] -translate-x-1/2 -translate-y-1/2"
                aria-hidden="true"
              >
                <span className="animate-radar-pulse absolute inset-0 h-10 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#49B8FF]/60" />
                <span className="animate-radar-pulse-delayed absolute inset-0 h-10 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#1683FF]/50" />
                <span className="relative block h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#F5F8FC] bg-[#1683FF] shadow-[0_0_16px_#49B8FF]" />
              </div>

              {/* Interactive Glowing Blue Pins */}
              {places.map((place) => {
                const isSelected = activePreview?.id === place.id;
                const isModerate = place.noiseLevel === 'Moderate';
                return (
                  <button
                    key={place.id}
                    type="button"
                    onMouseEnter={() => setHoveredId(place.id)}
                    onFocus={() => setHoveredId(place.id)}
                    onClick={() => onSelectPlace(place.id)}
                    aria-label={`${place.name} — ${place.noiseLevel}, ${place.distanceMiles} miles away`}
                    style={{
                      left: `${place.mapCoords.x}%`,
                      top: `${place.mapCoords.y}%`,
                    }}
                    className={`group absolute -translate-x-1/2 -translate-y-1/2 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full transition-transform duration-150 ${
                      isSelected ? 'scale-110 z-20' : 'hover:scale-110 z-10'
                    }`}
                  >
                    <span
                      className={`flex h-7 w-7 items-center justify-center rounded-full border transition-all ${
                        isModerate
                          ? 'border-[#FFB547] bg-[#FFB547]/20 text-[#FFB547] shadow-[0_0_16px_rgba(255,181,71,0.45)]'
                          : isSelected
                          ? 'border-[#F5F8FC] bg-[#1683FF] text-[#F5F8FC] shadow-[0_0_22px_#49B8FF]'
                          : 'border-[#49B8FF]/80 bg-[#151A21]/95 text-[#49B8FF] shadow-[0_0_14px_rgba(22,131,255,0.45)]'
                      }`}
                    >
                      <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Active Pin Preview Bar */}
            {activePreview && (
              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#3A4653]/70 bg-[#11151B] px-4 py-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate font-display text-sm font-semibold text-[#F5F8FC]">
                      {activePreview.name}
                    </p>
                    <span className="text-xs text-[#31D6C1] font-medium whitespace-nowrap">
                      {activePreview.noiseLevel}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#AAB6C4]">
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <VolumeX className="h-3.5 w-3.5 text-[#49B8FF]" aria-hidden="true" />
                      {activePreview.distanceMiles} mi away
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Wifi className="h-3.5 w-3.5 text-[#49B8FF]" aria-hidden="true" />
                      {activePreview.wifiQuality} Wi-Fi
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Zap className="h-3.5 w-3.5 text-[#49B8FF]" aria-hidden="true" />
                      Outlets {activePreview.outlets.toLowerCase()}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectPlace(activePreview.id)}
                  className="min-h-[40px] rounded-xl border border-[#3A4653] bg-[#151A21] px-3.5 py-2 text-xs font-medium text-[#F5F8FC] transition-colors hover:border-[#49B8FF]/70 hover:text-[#49B8FF] whitespace-nowrap shrink-0"
                >
                  Inspect space
                </button>
              </div>
            )}
          </div>
        </motion.div>
      </main>
    </div>
  );
};
