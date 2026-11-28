import React from 'react';
import { Bookmark, Star, Volume2, Wifi, Zap } from 'lucide-react';
import { Place } from '../types';
import { getNoiseMeta } from '../utils/noise';
import { PlaceImage } from './PlaceImage';

interface PlaceCardProps {
  place: Place;
  isSaved: boolean;
  onSelect: (placeId: string) => void;
  onToggleSave: (placeId: string) => void;
  compact?: boolean;
}

export const PlaceCard: React.FC<PlaceCardProps> = ({
  place,
  isSaved,
  onSelect,
  onToggleSave,
  compact = false,
}) => {
  const noiseMeta = getNoiseMeta(place.noiseLevel);

  return (
    <article className="chrome-surface group relative flex flex-col overflow-hidden rounded-2xl transition-all duration-200 hover:-translate-y-0.5 hover:border-[#49B8FF]/55">
      {/* Image Header */}
      <div className={`relative w-full overflow-hidden ${compact ? 'h-44' : 'h-48 sm:h-52'}`}>
        <button
          type="button"
          onClick={() => onSelect(place.id)}
          className="block h-full w-full text-left focus-visible:outline-none"
          aria-label={`Open details for ${place.name}`}
        >
          <PlaceImage
            src={place.imageUrl}
            alt={`${place.name} — ${place.category}`}
            className="h-full w-full transition-transform duration-300 group-hover:scale-[1.03]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#0B0D10]/90 via-[#0B0D10]/20 to-transparent"
          />
        </button>

        {/* Bookmark Button (44x44 touch target) */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSave(place.id);
          }}
          aria-label={isSaved ? `Remove ${place.name} from saved` : `Save ${place.name}`}
          aria-pressed={isSaved}
          className={`absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-xl border backdrop-blur-md transition-all duration-150 ${
            isSaved
              ? 'border-[#49B8FF] bg-[#1683FF] text-[#F5F8FC] shadow-[0_0_18px_rgba(22,131,255,0.65)]'
              : 'border-[#3A4653]/80 bg-[#0B0D10]/75 text-[#F5F8FC] hover:border-[#49B8FF]/70 hover:bg-[#151A21]'
          }`}
        >
          <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} aria-hidden="true" />
        </button>

        {/* Bottom-left image status caption (color + explicit text, zero pill clutter) */}
        <div className="pointer-events-none absolute bottom-3 left-4 right-4 flex items-center justify-between gap-3 text-xs">
          <span className={`inline-flex items-center gap-1.5 font-medium ${noiseMeta.textClass}`}>
            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{place.noiseLevel}</span>
          </span>
          <span className="font-mono tabular-nums text-[#F5F8FC]/90">
            {place.distanceMiles} mi away
          </span>
        </div>
      </div>

      {/* Card Content */}
      <button
        type="button"
        onClick={() => onSelect(place.id)}
        className="flex flex-1 flex-col justify-between p-4 sm:p-5 text-left focus-visible:outline-none"
      >
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-3">
            <h3 className="font-display text-lg font-semibold tracking-tight text-[#F5F8FC] group-hover:text-[#49B8FF] transition-colors">
              {place.name}
            </h3>
            <span className="inline-flex shrink-0 items-center gap-1 font-mono text-sm font-medium tabular-nums text-[#F5F8FC]">
              <Star className="h-3.5 w-3.5 fill-[#49B8FF] text-[#49B8FF]" aria-hidden="true" />
              {place.rating.toFixed(1)}
            </span>
          </div>

          <p className="text-sm leading-relaxed text-[#AAB6C4] line-clamp-2">
            {place.description}
          </p>
        </div>

        {/* Clean Unboxed Metadata Footer */}
        <div className="mt-4 space-y-2 border-t border-[#3A4653]/50 pt-3.5 text-xs text-[#AAB6C4]">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="inline-flex items-center gap-1 text-[#F5F8FC]">
              <Wifi className="h-3.5 w-3.5 text-[#49B8FF]" aria-hidden="true" />
              Wi-Fi: {place.wifiQuality}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <Zap className="h-3.5 w-3.5 text-[#49B8FF]" aria-hidden="true" />
              Outlets: {place.outlets}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs">
            <span className={`font-medium ${place.hoursKnown === false ? 'text-[#FFB547]' : place.isOpen ? 'text-[#31D6C1]' : 'text-[#FF5C64]'}`}>
              {place.hoursLabel}
            </span>
            <span className="font-mono font-medium tabular-nums text-[#F5F8FC]">
              {place.price}
            </span>
          </div>
        </div>
      </button>
    </article>
  );
};
