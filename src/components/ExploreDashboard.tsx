import React, { useState } from 'react';
import {
  AlertTriangle,
  Crosshair,
  Globe,
  Loader2,
  MapPin,
  MessageSquareText,
  Radio,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  ChatGroundingMode,
  FilterState,
  GeolocationStatus,
  GroundingResponse,
  Place,
  QuickFilterKey,
  UserLocation,
} from '../types';
import { fetchPlaceBriefing } from '../services/geminiApi';
import { countActiveFilters, getNoiseMeta, scorePlaceForPreferences } from '../utils/noise';
import { GroundingSources } from './GroundingSources';
import { MarkdownText } from './MarkdownText';
import { PlaceCard } from './PlaceCard';

interface ExploreDashboardProps {
  places: Place[];
  filteredPlaces: Place[];
  savedIds: string[];
  preferences: string[];
  searchQuery: string;
  quickFilters: QuickFilterKey[];
  filters: FilterState;
  userLocation: UserLocation;
  geolocationStatus: GeolocationStatus;
  isLoadingLivePlaces: boolean;
  livePlacesStatusLabel: string;
  placesError: string | null;
  wsStatus: 'connecting' | 'connected' | 'reconnecting';
  activeClients: number;
  onSearchChange: (q: string) => void;
  onToggleQuickFilter: (key: QuickFilterKey) => void;
  onOpenFilterPanel: () => void;
  onResetAllFilters: () => void;
  onSelectPlace: (placeId: string) => void;
  onToggleSave: (placeId: string) => void;
  onOpenMap: () => void;
  onRefreshLivePlaces: () => void;
  onSearchLivePlaces: (query: string) => void;
  onSearchManualLocation: (cityOrZip: string) => void;
  onRetryGeolocation: () => void;
  onDismissPlacesError: () => void;
  onOpenConcierge?: (prompt?: string, mode?: ChatGroundingMode) => void;
}

const QUICK_FILTER_CHIPS: { key: QuickFilterKey; label: string }[] = [
  { key: 'quietest', label: 'Quietest' },
  { key: 'open_now', label: 'Open now' },
  { key: 'wifi', label: 'Wi-Fi' },
  { key: 'outlets', label: 'Outlets' },
  { key: 'under_10', label: 'Under $10' },
];

export const ExploreDashboard: React.FC<ExploreDashboardProps> = ({
  places,
  filteredPlaces,
  savedIds,
  preferences,
  searchQuery,
  quickFilters,
  filters,
  userLocation,
  geolocationStatus,
  isLoadingLivePlaces,
  livePlacesStatusLabel,
  placesError,
  wsStatus,
  activeClients,
  onSearchChange,
  onToggleQuickFilter,
  onOpenFilterPanel,
  onResetAllFilters,
  onSelectPlace,
  onToggleSave,
  onOpenMap,
  onRefreshLivePlaces,
  onSearchLivePlaces,
  onSearchManualLocation,
  onRetryGeolocation,
  onDismissPlacesError,
  onOpenConcierge,
}) => {
  const [liveResult, setLiveResult] = useState<GroundingResponse | null>(null);
  const [liveLoadingMode, setLiveLoadingMode] = useState<'maps' | 'search' | null>(null);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [manualLocationInput, setManualLocationInput] = useState<string>('');
  const [showLocationEditor, setShowLocationEditor] = useState<boolean>(false);

  const activeFilterCount = countActiveFilters(filters);
  const isFiltering =
    searchQuery.trim().length > 0 || quickFilters.length > 0 || activeFilterCount > 0;

  // Sort recommended places by preference match when user has selected preferences
  const orderedPlaces = [...filteredPlaces].sort((a, b) => {
    if (preferences.length === 0) return a.distanceMiles - b.distanceMiles;
    const scoreDiff =
      scorePlaceForPreferences(b, preferences) - scorePlaceForPreferences(a, preferences);
    return scoreDiff !== 0 ? scoreDiff : a.distanceMiles - b.distanceMiles;
  });

  const handleRunLiveGrounding = async (mode: 'maps' | 'search') => {
    setLiveLoadingMode(mode);
    setLiveError(null);
    const trimmedQuery = searchQuery.trim();
    const query =
      mode === 'maps'
        ? trimmedQuery
          ? `Quiet study spots or cafés matching "${trimmedQuery}"`
          : 'Quiet cafés, libraries, and coworking spaces for focused work nearby'
        : trimmedQuery
        ? `Up-to-date study spot info, hours, and local reviews for "${trimmedQuery}"`
        : 'Current café hours, quiet library recommendations, and local events today';

    try {
      const result = await fetchPlaceBriefing({
        mode,
        query,
        neighborhood: userLocation.label,
        location: { latitude: userLocation.lat, longitude: userLocation.lng },
      });
      setLiveResult(result);
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : 'Unable to fetch live grounding data.');
    } finally {
      setLiveLoadingMode(null);
    }
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-4 pb-24 pt-6 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">
      {/* Greeting & Location Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#49B8FF]">
            <span>{livePlacesStatusLabel}</span>
            <span aria-hidden="true" className="text-[#3A4653]">
              ·
            </span>
            <span className="inline-flex items-center gap-1 text-[#31D6C1]">
              <Radio className="h-3 w-3" aria-hidden="true" />
              <span>
                {wsStatus === 'connected'
                  ? `Live sync (${activeClients} online)`
                  : 'Syncing...'}
              </span>
            </span>
          </div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#F5F8FC] sm:text-3xl">
            Where will you focus today?
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={onRefreshLivePlaces}
            disabled={isLoadingLivePlaces}
            title="Refresh live nearby places"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#3A4653] bg-[#151A21] px-3.5 py-2 text-xs font-medium text-[#AAB6C4] transition-colors hover:border-[#31D6C1]/70 hover:text-[#F5F8FC] disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[#31D6C1] ${isLoadingLivePlaces ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{isLoadingLivePlaces ? 'Scanning...' : 'Refresh live'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowLocationEditor((v) => !v)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#3A4653] bg-[#151A21] px-3.5 py-2 text-xs font-medium text-[#F5F8FC] transition-colors hover:border-[#49B8FF]/60 whitespace-nowrap shrink-0"
          >
            <MapPin className="h-3.5 w-3.5 text-[#49B8FF]" aria-hidden="true" />
            <span>{userLocation.label}</span>
          </button>

          <button
            type="button"
            onClick={onOpenMap}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#3A4653] bg-[#151A21] px-3.5 py-2 text-xs font-medium text-[#AAB6C4] transition-colors hover:border-[#49B8FF]/60 hover:text-[#F5F8FC] whitespace-nowrap shrink-0"
          >
            <span>Map view</span>
          </button>
        </div>
      </header>

      {/* Manual City / ZIP Area Search & Geolocation Fallback Bar */}
      {(showLocationEditor ||
        geolocationStatus === 'blocked' ||
        geolocationStatus === 'timeout' ||
        geolocationStatus === 'locating') && (
        <div className="mt-4 rounded-2xl border border-[#3A4653]/80 bg-[#151A21]/90 p-3.5 sm:p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-2.5 text-xs text-[#AAB6C4]">
              <Crosshair
                className={`mt-0.5 h-4 w-4 shrink-0 ${
                  geolocationStatus === 'locating'
                    ? 'animate-pulse text-[#49B8FF]'
                    : 'text-[#49B8FF]'
                }`}
                aria-hidden="true"
              />
              <div>
                <p className="font-medium text-[#F5F8FC]">
                  {geolocationStatus === 'locating'
                    ? 'Detecting your browser location...'
                    : geolocationStatus === 'blocked' || geolocationStatus === 'timeout'
                    ? `Browser location unavailable in preview — showing ${userLocation.label} (${userLocation.lat.toFixed(4)}, ${userLocation.lng.toFixed(4)})`
                    : `Area: ${userLocation.label} (${userLocation.lat.toFixed(4)}, ${userLocation.lng.toFixed(4)})`}
                </p>
                <p className="mt-0.5 text-[11px] text-[#AAB6C4]">
                  Enter any city or ZIP code to search focus zones nearby.
                </p>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = manualLocationInput.trim();
                if (!trimmed) return;
                onSearchManualLocation(trimmed);
              }}
              className="flex flex-wrap items-center gap-2"
            >
              <input
                type="text"
                value={manualLocationInput}
                onChange={(e) => setManualLocationInput(e.target.value)}
                placeholder="City or ZIP (e.g. Plano, TX or 75074)"
                aria-label="Enter city or ZIP code"
                className="h-10 min-w-[210px] flex-1 rounded-xl border border-[#3A4653] bg-[#0B0D10] px-3 text-xs text-[#F5F8FC] placeholder:text-[#AAB6C4]/70 focus:border-[#49B8FF] focus:outline-none sm:w-64 sm:flex-none"
              />
              <button
                type="submit"
                disabled={isLoadingLivePlaces || !manualLocationInput.trim()}
                className="electric-cta inline-flex h-10 items-center justify-center rounded-xl px-4 text-xs font-semibold text-[#F5F8FC] disabled:opacity-50 whitespace-nowrap"
              >
                Search area
              </button>
              <button
                type="button"
                onClick={onRetryGeolocation}
                disabled={isLoadingLivePlaces}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#3A4653] bg-[#0B0D10] px-3 text-xs font-medium text-[#AAB6C4] transition-colors hover:border-[#49B8FF]/60 hover:text-[#F5F8FC] whitespace-nowrap"
              >
                <Crosshair className="h-3.5 w-3.5 text-[#49B8FF]" aria-hidden="true" />
                <span>Use GPS</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Exact Places API Error Banner (with Sample Quiet Spaces Fallback Notice) */}
      {placesError && (
        <div
          role="alert"
          className="mt-4 flex flex-col gap-3 rounded-2xl border border-[#FFB547]/50 bg-[#FFB547]/10 px-4 py-3.5 text-xs sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-[#FFB547]"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="font-semibold text-[#F5F8FC]">
                Live Places API unavailable — showing sample quiet spaces near {userLocation.label}
              </p>
              <p className="font-mono text-[11px] leading-relaxed text-[#FFD79A]">
                {placesError}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
            <button
              type="button"
              onClick={onRefreshLivePlaces}
              disabled={isLoadingLivePlaces}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-[#FFB547]/60 bg-[#0B0D10]/80 px-3 py-1.5 text-xs font-medium text-[#F5F8FC] hover:border-[#FFB547] disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3 w-3 text-[#FFB547] ${isLoadingLivePlaces ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Retry</span>
            </button>
            <button
              type="button"
              onClick={onDismissPlacesError}
              aria-label="Dismiss Places API error"
              className="flex h-8 w-8 items-center justify-center rounded-xl text-[#FFD79A] hover:bg-[#FFB547]/20"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="mt-6 space-y-3.5">
        <div className="flex items-center gap-3">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#AAB6C4]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Find a quiet place"
              aria-label="Find a quiet place"
              className="h-12 w-full rounded-2xl border border-[#3A4653] bg-[#151A21] pl-11 pr-11 text-sm text-[#F5F8FC] placeholder:text-[#AAB6C4]/70 transition-colors focus:border-[#49B8FF] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl text-[#AAB6C4] hover:bg-[#252C35] hover:text-[#F5F8FC]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenFilterPanel}
            aria-label={
              activeFilterCount > 0
                ? `Open filters (${activeFilterCount} active)`
                : 'Open filters'
            }
            className={`inline-flex h-12 min-w-[48px] items-center justify-center gap-2 rounded-2xl border px-4 text-sm font-medium transition-all whitespace-nowrap shrink-0 ${
              activeFilterCount > 0
                ? 'border-[#49B8FF] bg-[#1683FF]/15 text-[#F5F8FC] shadow-[0_0_16px_-4px_rgba(22,131,255,0.55)]'
                : 'border-[#3A4653] bg-[#151A21] text-[#AAB6C4] hover:border-[#49B8FF]/60 hover:text-[#F5F8FC]'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4 text-[#49B8FF]" aria-hidden="true" />
            <span className="hidden sm:inline">Filters</span>
            {activeFilterCount > 0 && (
              <span className="font-mono text-xs tabular-nums text-[#49B8FF]">
                ({activeFilterCount})
              </span>
            )}
          </button>
        </div>

        {/* Horizontal Filter Chips */}
        <div
          role="group"
          aria-label="Quick filters"
          className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1"
        >
          {QUICK_FILTER_CHIPS.map((chip) => {
            const active =
              chip.key === 'open_now'
                ? quickFilters.includes('open_now') || filters.availability.includes('Open now')
                : quickFilters.includes(chip.key);
            return (
              <button
                key={chip.key}
                type="button"
                aria-pressed={active}
                onClick={() => onToggleQuickFilter(chip.key)}
                className={`min-h-[40px] rounded-xl border px-4 py-2 text-xs font-medium transition-all whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-[#49B8FF] bg-[#1683FF] text-[#F5F8FC] shadow-[0_0_16px_-4px_rgba(22,131,255,0.6)]'
                    : 'border-[#3A4653] bg-[#151A21] text-[#AAB6C4] hover:border-[#49B8FF]/50 hover:text-[#F5F8FC]'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {/* Live Google Maps & Google Search Grounding Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#3A4653]/75 bg-[#151A21]/80 px-3.5 py-2.5">
          <span className="text-xs font-medium text-[#AAB6C4]">
            Need real-time places or web updates
            {searchQuery.trim() ? ` for “${searchQuery.trim()}”` : ''}?
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {searchQuery.trim() && (
              <button
                type="button"
                onClick={() => onSearchLivePlaces(searchQuery.trim())}
                disabled={isLoadingLivePlaces}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#1683FF]/60 bg-[#1683FF]/15 px-3 py-1.5 text-xs font-medium text-[#F5F8FC] transition-colors hover:border-[#49B8FF] disabled:opacity-60"
              >
                {isLoadingLivePlaces ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#49B8FF]" aria-hidden="true" />
                ) : (
                  <Search className="h-3.5 w-3.5 text-[#49B8FF]" aria-hidden="true" />
                )}
                <span>Search live Places</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleRunLiveGrounding('maps')}
              disabled={liveLoadingMode !== null}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#31D6C1]/45 bg-[#0B0D10]/80 px-3 py-1.5 text-xs font-medium text-[#31D6C1] transition-colors hover:border-[#31D6C1] disabled:opacity-60"
            >
              {liveLoadingMode === 'maps' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Live Maps lookup</span>
            </button>

            <button
              type="button"
              onClick={() => void handleRunLiveGrounding('search')}
              disabled={liveLoadingMode !== null}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#49B8FF]/45 bg-[#0B0D10]/80 px-3 py-1.5 text-xs font-medium text-[#49B8FF] transition-colors hover:border-[#49B8FF] disabled:opacity-60"
            >
              {liveLoadingMode === 'search' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Live Search lookup</span>
            </button>

            {onOpenConcierge && (
              <button
                type="button"
                onClick={() =>
                  onOpenConcierge(
                    searchQuery.trim()
                      ? `Find quiet study spaces matching "${searchQuery.trim()}" nearby`
                      : undefined,
                    searchQuery.trim() ? 'maps' : 'auto'
                  )
                }
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#3A4653] bg-[#151A21] px-3 py-1.5 text-xs font-medium text-[#F5F8FC] transition-colors hover:border-[#49B8FF]"
              >
                <MessageSquareText className="h-3.5 w-3.5 text-[#49B8FF]" aria-hidden="true" />
                <span>Ask Concierge</span>
              </button>
            )}
          </div>
        </div>

        {liveError && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#FF5C64]/50 bg-[#FF5C64]/10 px-4 py-3 text-xs text-[#FF5C64]">
            <span>{liveError}</span>
            <button
              type="button"
              onClick={() => setLiveError(null)}
              aria-label="Dismiss error"
              className="rounded-lg p-1 hover:bg-[#FF5C64]/20"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {liveResult && (
          <div className="chrome-surface rounded-2xl p-4 sm:p-5">
            <div className="mb-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {liveResult.toolUsed === 'googleMaps' ? (
                  <MapPin className="h-4 w-4 text-[#31D6C1]" aria-hidden="true" />
                ) : (
                  <Globe className="h-4 w-4 text-[#49B8FF]" aria-hidden="true" />
                )}
                <h2 className="font-display text-sm font-semibold text-[#F5F8FC]">
                  {liveResult.toolUsed === 'googleMaps'
                    ? 'Google Maps Grounded Results'
                    : 'Google Search Grounded Results'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setLiveResult(null)}
                aria-label="Close live results"
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#3A4653] bg-[#0B0D10] text-[#AAB6C4] hover:text-[#F5F8FC]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            <MarkdownText content={liveResult.text} />
            <GroundingSources
              mapSources={liveResult.mapSources}
              webSources={liveResult.webSources}
            />
          </div>
        )}
      </div>

      {/* Main Content Layout: Two-column on wide desktop (Cards + Live Map Snapshot) */}
      <div className="mt-7 grid grid-cols-1 gap-8 xl:grid-cols-12">
        {/* Left/Primary Location Results Column */}
        <section aria-labelledby="explore-section-heading" className="xl:col-span-8 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <h2
              id="explore-section-heading"
              className="font-display text-lg font-semibold text-[#F5F8FC] sm:text-xl"
            >
              {searchQuery.trim() ? 'Search results' : 'Recommended for you'}
            </h2>
            <span className="font-mono text-xs tabular-nums text-[#AAB6C4]">
              {orderedPlaces.length} {orderedPlaces.length === 1 ? 'space' : 'spaces'}
            </span>
          </div>

          {orderedPlaces.length === 0 ? (
            /* Empty Search State (Page 13) */
            <div className="chrome-surface flex flex-col items-center justify-center rounded-3xl px-6 py-16 text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#3A4653] bg-[#0B0D10] text-[#49B8FF]">
                <Search className="h-6 w-6" aria-hidden="true" />
              </div>
              <h3 className="font-display text-xl font-semibold text-[#F5F8FC]">
                No focus zones found.
              </h3>
              <p className="mt-2 max-w-sm text-sm text-[#AAB6C4]">
                Try adjusting your search or filters.
              </p>
              {isFiltering && (
                <button
                  type="button"
                  onClick={onResetAllFilters}
                  className="electric-cta mt-6 min-h-[44px] rounded-xl px-6 py-2.5 text-sm font-semibold text-[#F5F8FC] transition-transform active:scale-[0.98]"
                >
                  Clear search
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {orderedPlaces.map((place) => (
                <PlaceCard
                  key={place.id}
                  place={place}
                  isSaved={savedIds.includes(place.id)}
                  onSelect={onSelectPlace}
                  onToggleSave={onToggleSave}
                />
              ))}
            </div>
          )}
        </section>

        {/* Right Column on Desktop: Compact Interactive Map Preview & Live Noise Summary */}
        <aside className="hidden xl:block xl:col-span-4 space-y-5">
          <div className="sticky top-6 space-y-5">
            <div className="chrome-surface overflow-hidden rounded-3xl p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-[#F5F8FC]">
                  {userLocation.label} radar
                </h2>
                <button
                  type="button"
                  onClick={onOpenMap}
                  className="text-xs font-medium text-[#49B8FF] hover:underline"
                >
                  Full map
                </button>
              </div>

              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[#3A4653]/70 bg-[#0B0D10]">
                <svg viewBox="0 0 320 240" className="h-full w-full" aria-hidden="true">
                  <rect width="320" height="240" fill="#0B0D10" />
                  <g stroke="#252C35" strokeWidth="1.25">
                    <path d="M0 64 H320 M0 128 H320 M0 188 H320" />
                    <path d="M78 0 V240 M164 0 V240 M242 0 V240" />
                  </g>
                  <circle
                    cx="160"
                    cy="120"
                    r="86"
                    fill="none"
                    stroke="#1683FF"
                    strokeOpacity="0.22"
                    strokeDasharray="4 4"
                  />
                </svg>

                {orderedPlaces.map((p) => {
                  const noiseMeta = getNoiseMeta(p.noiseLevel);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onSelectPlace(p.id)}
                      aria-label={`Open ${p.name}`}
                      style={{ left: `${p.mapCoords.x}%`, top: `${p.mapCoords.y}%` }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full transition-transform hover:scale-110"
                    >
                      <span
                        className="h-3.5 w-3.5 rounded-full border-2 border-[#F5F8FC]"
                        style={{
                          backgroundColor: noiseMeta.pinColor,
                          boxShadow: `0 0 14px ${noiseMeta.pinColor}`,
                        }}
                      />
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 divide-y divide-[#3A4653]/50">
                {orderedPlaces.length === 0 ? (
                  <p className="py-3 text-xs text-[#AAB6C4]">
                    No matching spaces in this view.
                  </p>
                ) : (
                  orderedPlaces.slice(0, 4).map((p) => {
                    const noiseMeta = getNoiseMeta(p.noiseLevel);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => onSelectPlace(p.id)}
                        className="flex w-full items-center justify-between gap-3 py-2.5 text-left transition-colors hover:text-[#49B8FF]"
                      >
                        <span className="truncate text-sm font-medium text-[#F5F8FC]">{p.name}</span>
                        <span
                          className={`shrink-0 text-xs font-medium ${noiseMeta.textClass}`}
                        >
                          {p.noiseLevel}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
