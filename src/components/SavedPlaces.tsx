import React, { useState } from 'react';
import { ArrowUpDown, Bookmark, Clock, Compass, LogIn, Star, Volume2 } from 'lucide-react';
import { Place, SortOption } from '../types';
import { getNoiseMeta, isKnownOpen } from '../utils/noise';
import { PlaceImage } from './PlaceImage';

interface SavedPlacesProps {
  savedPlaces: Place[];
  openNowOnly?: boolean;
  onToggleOpenNow?: () => void;
  isSignedIn?: boolean;
  onSignIn?: () => void;
  onSelectPlace: (placeId: string) => void;
  onRemoveSaved: (placeId: string) => void;
  onExplore: () => void;
}

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: 'recent', label: 'Recently saved' },
  { value: 'closest', label: 'Closest' },
  { value: 'highest', label: 'Highest rated' },
  { value: 'quietest', label: 'Quietest' },
];

export const SavedPlaces: React.FC<SavedPlacesProps> = ({
  savedPlaces,
  openNowOnly,
  onToggleOpenNow,
  isSignedIn = false,
  onSignIn,
  onSelectPlace,
  onRemoveSaved,
  onExplore,
}) => {
  const [sortBy, setSortBy] = useState<SortOption>('recent');
  const [localOpenNow, setLocalOpenNow] = useState<boolean>(false);

  const isOpenNow = openNowOnly ?? localOpenNow;
  const handleToggleOpen = onToggleOpenNow ?? (() => setLocalOpenNow((prev) => !prev));
  const openCount = savedPlaces.filter(isKnownOpen).length;

  const visiblePlaces = isOpenNow ? savedPlaces.filter(isKnownOpen) : savedPlaces;

  const sortedPlaces = [...visiblePlaces].sort((a, b) => {
    switch (sortBy) {
      case 'closest':
        return a.distanceMiles - b.distanceMiles;
      case 'highest':
        return b.rating - a.rating;
      case 'quietest':
        return getNoiseMeta(a.noiseLevel).rank - getNoiseMeta(b.noiseLevel).rank;
      case 'recent':
      default:
        return 0;
    }
  });

  /* Page 8: Empty Saved State */
  if (savedPlaces.length === 0) {
    return (
      <div className="mx-auto flex min-h-[80vh] w-full max-w-2xl flex-col items-center justify-center px-6 py-16 text-center">
        <div className="chrome-surface relative mb-6 flex h-24 w-24 items-center justify-center rounded-full">
          <span
            aria-hidden="true"
            className="animate-radar-pulse absolute inset-0 rounded-full border border-[#1683FF]/45"
          />
          <svg
            width="40"
            height="40"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="text-[#49B8FF]"
          >
            <circle cx="12" cy="11" r="9" stroke="currentColor" strokeOpacity="0.3" strokeWidth="1.4" />
            <path
              d="M12 4.5C9.1 4.5 6.8 6.8 6.8 9.7C6.8 13.5 12 19.2 12 19.2C12 19.2 17.2 13.5 17.2 9.7C17.2 6.8 14.9 4.5 12 4.5Z"
              stroke="#1683FF"
              strokeWidth="1.6"
              fill="rgba(22, 131, 255, 0.14)"
            />
            <circle cx="12" cy="9.7" r="2" fill="#F5F8FC" />
          </svg>
        </div>

        <h1 className="font-display text-2xl font-semibold tracking-tight text-[#F5F8FC] sm:text-3xl">
          Your focus list is empty.
        </h1>
        <p className="mt-2.5 max-w-sm text-sm leading-relaxed text-[#AAB6C4]">
          Save places you love so you can find them quickly next time.
        </p>

        <button
          type="button"
          onClick={onExplore}
          className="electric-cta mt-7 inline-flex min-h-[48px] items-center gap-2 rounded-2xl px-6 py-3 text-sm font-semibold text-[#F5F8FC] transition-transform active:scale-[0.98]"
        >
          <Compass className="h-4 w-4" aria-hidden="true" />
          <span>Explore quiet places</span>
        </button>
      </div>
    );
  }

  /* Page 7: Populated Saved Places */
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-24 pt-6 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#F5F8FC] sm:text-3xl">
            Your saved places
          </h1>
          <p className="mt-1 text-sm text-[#AAB6C4]">
            {isOpenNow
              ? `${sortedPlaces.length} open now (of ${savedPlaces.length} saved)`
              : `Your personal list of focus zones · ${openCount} open now`}
          </p>
        </div>

        {/* Open Now & Sort Controls */}
        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleToggleOpen}
            aria-pressed={isOpenNow}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition-all whitespace-nowrap shrink-0 ${
              isOpenNow
                ? 'border-[#49B8FF] bg-[#1683FF] text-[#F5F8FC] shadow-[0_0_16px_-4px_rgba(22,131,255,0.65)]'
                : 'border-[#3A4653] bg-[#151A21] text-[#AAB6C4] hover:border-[#49B8FF]/60 hover:text-[#F5F8FC]'
            }`}
          >
            <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Open now</span>
            {isOpenNow && (
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full bg-[#31D6C1] shadow-[0_0_8px_#31D6C1]"
              />
            )}
          </button>

          <div className="flex items-center gap-2">
            <ArrowUpDown className="h-4 w-4 text-[#49B8FF]" aria-hidden="true" />
            <label htmlFor="saved-sort" className="sr-only">
              Sort saved places
            </label>
            <select
              id="saved-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="min-h-[44px] rounded-xl border border-[#3A4653] bg-[#151A21] px-3.5 py-2 text-xs font-medium text-[#F5F8FC] focus:border-[#49B8FF] focus:outline-none"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </header>

      {!isSignedIn && onSignIn && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#3A4653]/80 bg-[#151A21]/85 px-4 py-3 text-xs">
          <span className="text-[#AAB6C4]">
            Sign in with Google to save your focus list and Google Places bookmarks to the cloud.
          </span>
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#49B8FF]/60 bg-[#1683FF]/15 px-3 py-1.5 font-medium text-[#F5F8FC] transition-colors hover:border-[#49B8FF]"
          >
            <LogIn className="h-3.5 w-3.5 text-[#49B8FF]" aria-hidden="true" />
            <span>Sign in</span>
          </button>
        </div>
      )}

      {sortedPlaces.length === 0 ? (
        <div className="chrome-surface mt-7 flex flex-col items-center justify-center rounded-3xl px-6 py-14 text-center">
          <Clock className="mb-3 h-7 w-7 text-[#49B8FF]" aria-hidden="true" />
          <h2 className="font-display text-lg font-semibold text-[#F5F8FC]">
            None of your saved places are open right now.
          </h2>
          <p className="mt-1.5 max-w-sm text-sm text-[#AAB6C4]">
            Turn off the Open now filter to view all {savedPlaces.length} saved focus zones.
          </p>
          <button
            type="button"
            onClick={handleToggleOpen}
            className="electric-cta mt-5 min-h-[44px] rounded-xl px-5 py-2.5 text-xs font-semibold text-[#F5F8FC] transition-transform active:scale-[0.98]"
          >
            Show all saved ({savedPlaces.length})
          </button>
        </div>
      ) : (
        <div className="mt-7 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {sortedPlaces.map((place) => {
            const noiseMeta = getNoiseMeta(place.noiseLevel);
            return (
              <article
                key={place.id}
                className="chrome-surface group flex flex-col overflow-hidden rounded-2xl transition-all duration-200 hover:-translate-y-0.5 hover:border-[#49B8FF]/55"
              >
                <div className="relative h-44 w-full overflow-hidden">
                  <button
                    type="button"
                    onClick={() => onSelectPlace(place.id)}
                    aria-label={`Open ${place.name}`}
                    className="block h-full w-full text-left"
                  >
                    <PlaceImage
                      src={place.imageUrl}
                      alt={`${place.name} — ${place.category}`}
                      className="h-full w-full"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-[#0B0D10]/85 via-transparent to-transparent"
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => onRemoveSaved(place.id)}
                    aria-label={`Remove ${place.name} from saved`}
                    className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-xl border border-[#49B8FF] bg-[#1683FF] text-[#F5F8FC] shadow-[0_0_18px_rgba(22,131,255,0.6)] transition-transform hover:scale-105"
                  >
                    <Bookmark className="h-4 w-4 fill-current" aria-hidden="true" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectPlace(place.id)}
                  className="flex flex-1 flex-col justify-between p-4 text-left"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-display text-lg font-semibold text-[#F5F8FC] group-hover:text-[#49B8FF] transition-colors">
                        {place.name}
                      </h2>
                      <span className="inline-flex shrink-0 items-center gap-1 font-mono text-sm font-medium tabular-nums text-[#F5F8FC]">
                        <Star className="h-3.5 w-3.5 fill-[#49B8FF] text-[#49B8FF]" aria-hidden="true" />
                        {place.rating.toFixed(1)}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#AAB6C4]">
                      <span className={`inline-flex items-center gap-1 font-medium ${noiseMeta.textClass}`}>
                        <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {place.noiseLevel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{place.distanceMiles} mi</span>
                    </div>
                  </div>

                  <div
                    className={`mt-4 border-t border-[#3A4653]/50 pt-3 text-xs font-medium ${
                      place.hoursKnown === false
                        ? 'text-[#FFB547]'
                        : place.isOpen
                        ? 'text-[#31D6C1]'
                        : 'text-[#FF5C64]'
                    }`}
                  >
                    {place.hoursLabel}
                  </div>
                </button>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
