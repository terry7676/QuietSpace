import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Car,
  Check,
  Clock,
  Coffee,
  DollarSign,
  ExternalLink,
  Globe,
  Loader2,
  MapPin,
  MessageSquareText,
  Navigation,
  Phone,
  Radio,
  Star,
  Sun,
  Users,
  Wifi,
  Zap,
} from 'lucide-react';
import { GroundingResponse, Place } from '../types';
import { fetchPlaceBriefing } from '../services/geminiApi';
import { getNoiseMeta } from '../utils/noise';
import { CommunityRides } from './CommunityRides';
import { GroundingSources } from './GroundingSources';
import { MarkdownText } from './MarkdownText';
import { PlaceImage } from './PlaceImage';
import { getPlaceMapsUrl } from '../utils/placeLinks';

interface PlaceDetailsProps {
  place: Place;
  isSaved: boolean;
  onBack: () => void;
  onToggleSave: (placeId: string) => void;
  onGetDirections: () => void;
  onGetRide: () => void;
  onOpenCheckIn: () => void;
  onAskConcierge?: (placeName: string) => void;
}

export const PlaceDetails: React.FC<PlaceDetailsProps> = ({
  place,
  isSaved,
  onBack,
  onToggleSave,
  onGetDirections,
  onGetRide,
  onOpenCheckIn,
  onAskConcierge,
}) => {
  const noiseMeta = getNoiseMeta(place.noiseLevel);
  const mapsUrl = getPlaceMapsUrl(place);
  const [liveBriefing, setLiveBriefing] = useState<GroundingResponse | null>(null);
  const [briefingMode, setBriefingMode] = useState<'search' | 'maps' | null>(null);
  const [briefingError, setBriefingError] = useState<string | null>(null);

  useEffect(() => {
    setLiveBriefing(null);
    setBriefingMode(null);
    setBriefingError(null);
  }, [place.id]);

  const handleLoadBriefing = async (mode: 'search' | 'maps') => {
    setBriefingMode(mode);
    setBriefingError(null);
    try {
      const query =
        mode === 'search'
          ? `Current opening hours, study atmosphere, and recent neighborhood updates for ${place.name}`
          : `Find quiet cafés, libraries, or coworking spots similar to ${place.name}`;
      const result = await fetchPlaceBriefing({
        mode,
        query,
        placeName: place.name,
        neighborhood: place.neighborhood,
        location:
          typeof place.lat === 'number' && typeof place.lng === 'number'
            ? { latitude: place.lat, longitude: place.lng }
            : undefined,
      });
      setLiveBriefing(result);
    } catch (err) {
      setBriefingError(
        err instanceof Error ? err.message : 'Unable to load live grounding insights.'
      );
    } finally {
      setBriefingMode(null);
    }
  };

  const detailCards = [
    { label: 'Wi-Fi', value: place.wifiQuality, icon: Wifi },
    { label: 'Outlets', value: place.outlets, icon: Zap },
    { label: 'Seating', value: place.seating, icon: Users },
    { label: 'Light', value: place.light, icon: Sun },
    { label: 'Price', value: place.price, icon: DollarSign },
    { label: 'Hours', value: place.hoursLabel, icon: Clock },
  ];

  return (
    <div className="mx-auto w-full max-w-5xl pb-28 lg:px-8 lg:pb-14 lg:pt-6">
      {/* Hero Image Header */}
      <div className="relative h-64 w-full overflow-hidden sm:h-80 lg:h-96 lg:rounded-3xl border-b lg:border border-[#3A4653]/70">
        <PlaceImage
          src={place.imageUrl}
          alt={place.name}
          eager
          className="h-full w-full"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#0B0D10] via-[#0B0D10]/45 to-[#0B0D10]/40"
        />

        {/* Top Overlay Controls */}
        <div className="absolute left-4 right-4 top-4 flex items-center justify-between sm:left-6 sm:right-6 sm:top-6">
          <button
            type="button"
            onClick={onBack}
            aria-label="Go back"
            className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#3A4653]/90 bg-[#0B0D10]/80 px-3.5 text-sm font-medium text-[#F5F8FC] backdrop-blur-md transition-colors hover:border-[#49B8FF]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleSave(place.id)}
            aria-label={isSaved ? 'Remove from saved places' : 'Save place'}
            aria-pressed={isSaved}
            className={`flex h-11 w-11 items-center justify-center rounded-xl border backdrop-blur-md transition-all ${
              isSaved
                ? 'border-[#49B8FF] bg-[#1683FF] text-[#F5F8FC] shadow-[0_0_20px_rgba(22,131,255,0.65)]'
                : 'border-[#3A4653]/90 bg-[#0B0D10]/80 text-[#F5F8FC] hover:border-[#49B8FF]'
            }`}
          >
            <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} aria-hidden="true" />
          </button>
        </div>

        {/* Bottom Hero Title & Metadata */}
        <div className="absolute bottom-5 left-5 right-5 sm:bottom-6 sm:left-7 sm:right-7">
          <p className="text-xs font-medium tracking-wide text-[#49B8FF]">
            {place.category} · {place.neighborhood}
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-[#F5F8FC] sm:text-4xl">
            {place.name}
          </h1>
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#AAB6C4]">
            <span className="inline-flex items-center gap-1 font-mono font-medium tabular-nums text-[#F5F8FC]">
              <Star className="h-4 w-4 fill-[#49B8FF] text-[#49B8FF]" aria-hidden="true" />
              {place.rating.toFixed(1)}
              {typeof place.userRatingCount === 'number' && (
                <span className="text-xs text-[#AAB6C4]">({place.userRatingCount})</span>
              )}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#F5F8FC]">
              <MapPin className="h-3.5 w-3.5 text-[#49B8FF]" aria-hidden="true" />
              {place.distanceMiles} miles away
            </span>
            <span aria-hidden="true">·</span>
            <span className={`font-medium ${noiseMeta.textClass}`}>{place.noiseLevel}</span>
            <span aria-hidden="true">·</span>
            <span
              className={`font-medium ${
                place.hoursKnown === false
                  ? 'text-[#FFB547]'
                  : place.isOpen
                  ? 'text-[#31D6C1]'
                  : 'text-[#FF5C64]'
              }`}
            >
              {place.hoursLabel}
            </span>
            <span aria-hidden="true">·</span>
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#49B8FF] hover:underline"
            >
              <span>Google Maps</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
          {place.address && (
            <p className="mt-1.5 text-xs text-[#AAB6C4] line-clamp-1">{place.address}</p>
          )}
          {place.phoneNumber && (
            <p className="mt-1.5 text-xs">
              <a
                href={`tel:${place.phoneNumber.replace(/[^+\d]/g, '')}`}
                className="inline-flex items-center gap-1.5 font-medium text-[#49B8FF] hover:underline"
              >
                <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Call {place.phoneNumber}</span>
              </a>
            </p>
          )}
          {place.photoAttributions && place.photoAttributions.length > 0 && (
            <p className="mt-1 text-[10px] text-[#AAB6C4]/80">
              Photo:{' '}
              {place.photoAttributions.map((attr, idx) => (
                <span key={`${attr.displayName}-${idx}`}>
                  {idx > 0 ? ', ' : ''}
                  {attr.uri ? (
                    <a
                      href={attr.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline hover:text-[#F5F8FC]"
                    >
                      {attr.displayName}
                    </a>
                  ) : (
                    attr.displayName
                  )}
                </span>
              ))}
            </p>
          )}
        </div>
      </div>

      {/* Main Content Body */}
      <div className="mt-6 space-y-8 px-4 sm:px-6 lg:px-0">
        {/* Prominent Live Status Panel + Primary Actions */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-stretch">
          <div className="chrome-surface lg:col-span-7 flex items-center justify-between gap-4 rounded-2xl p-5">
            <div className="flex items-start gap-4">
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${noiseMeta.bgTintClass} ${noiseMeta.borderClass} ${noiseMeta.textClass}`}
              >
                <Radio className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className={`font-display text-lg font-semibold ${noiseMeta.textClass}`}>
                  {place.liveStatusHeadline}
                </p>
                <p className="mt-0.5 text-sm text-[#F5F8FC]">{place.liveStatusDetail}</p>
                <p className="mt-1 font-mono text-xs tabular-nums text-[#AAB6C4]">
                  {place.updatedMinutesAgo === 0
                    ? 'Updated just now'
                    : `Updated ${place.updatedMinutesAgo} ${
                        place.updatedMinutesAgo === 1 ? 'minute' : 'minutes'
                      } ago`}
                  {typeof place.reportCount === 'number' && place.reportCount > 0 && (
                    <span> · {place.reportCount} live {place.reportCount === 1 ? 'report' : 'reports'}</span>
                  )}
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col justify-center gap-3">
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={onGetDirections}
                className="electric-cta inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-[#F5F8FC] transition-transform active:scale-[0.98] whitespace-nowrap"
              >
                <Navigation className="h-4 w-4" aria-hidden="true" />
                <span>Get directions</span>
              </button>

              <button
                type="button"
                onClick={() => onToggleSave(place.id)}
                aria-pressed={isSaved}
                className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition-all whitespace-nowrap ${
                  isSaved
                    ? 'border-[#49B8FF] bg-[#1683FF]/20 text-[#49B8FF] shadow-[0_0_20px_-6px_rgba(22,131,255,0.65)]'
                    : 'border-[#3A4653] bg-[#151A21] text-[#F5F8FC] hover:border-[#49B8FF]/60'
                }`}
              >
                {isSaved ? (
                  <>
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>Saved</span>
                  </>
                ) : (
                  <>
                    <Bookmark className="h-4 w-4" aria-hidden="true" />
                    <span>Save place</span>
                  </>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={onGetRide}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-[#3A4653] bg-[#151A21] px-4 py-2.5 text-sm font-medium text-[#F5F8FC] transition-colors hover:border-[#49B8FF]/60"
            >
              <Car className="h-4 w-4 text-[#49B8FF]" aria-hidden="true" />
              <span>Get a ride</span>
            </button>

            <button
              type="button"
              onClick={onOpenCheckIn}
              className="inline-flex min-h-[46px] w-full items-center justify-center rounded-xl border border-[#3A4653] bg-[#151A21] px-4 py-2.5 text-sm font-medium text-[#AAB6C4] transition-colors hover:border-[#49B8FF]/60 hover:text-[#F5F8FC]"
            >
              Check in
            </button>
          </div>
        </div>

        {/* Detail Cards Grid */}
        <section aria-labelledby="details-specs-heading" className="space-y-4">
          <h2 id="details-specs-heading" className="font-display text-lg font-semibold text-[#F5F8FC]">
            Environment & workspace details
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {detailCards.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="chrome-surface-subtle flex flex-col justify-between rounded-2xl p-4"
                >
                  <div className="flex items-center gap-2 text-xs text-[#AAB6C4]">
                    <Icon className="h-3.5 w-3.5 text-[#49B8FF]" aria-hidden="true" />
                    <span>{item.label}</span>
                  </div>
                  <p
                    className={`mt-2.5 text-sm font-medium ${
                      item.label === 'Hours'
                        ? place.hoursKnown === false
                          ? 'text-[#FFB547]'
                          : place.isOpen
                          ? 'text-[#31D6C1]'
                          : 'text-[#FF5C64]'
                        : 'text-[#F5F8FC]'
                    }`}
                  >
                    {item.value}
                  </p>
                  {item.label === 'Hours' && (
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-[#49B8FF] hover:underline"
                    >
                      <span>See hours on Google Maps</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Amenities Section */}
        <section aria-labelledby="details-amenities-heading" className="space-y-3">
          <h2
            id="details-amenities-heading"
            className="font-display text-lg font-semibold text-[#F5F8FC]"
          >
            Amenities
          </h2>
          <div className="chrome-surface-subtle rounded-2xl p-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {place.amenities.map((amenity) => (
                <div key={amenity} className="flex items-center gap-2.5 text-sm text-[#F5F8FC]">
                  {amenity === 'Coffee' ? (
                    <Coffee className="h-4 w-4 shrink-0 text-[#49B8FF]" aria-hidden="true" />
                  ) : (
                    <Check className="h-4 w-4 shrink-0 text-[#31D6C1]" aria-hidden="true" />
                  )}
                  <span>{amenity}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Live Google Search & Google Maps Grounding Section */}
        <section aria-labelledby="details-grounding-heading" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2
              id="details-grounding-heading"
              className="font-display text-lg font-semibold text-[#F5F8FC]"
            >
              Live web &amp; maps insights
            </h2>
            {onAskConcierge && (
              <button
                type="button"
                onClick={() => onAskConcierge(place.name)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#49B8FF]/50 bg-[#1683FF]/12 px-3 py-1.5 text-xs font-medium text-[#49B8FF] transition-colors hover:border-[#49B8FF] hover:text-[#F5F8FC]"
              >
                <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ask Focus Concierge</span>
              </button>
            )}
          </div>

          <div className="chrome-surface-subtle rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => void handleLoadBriefing('search')}
                disabled={briefingMode !== null}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#3A4653] bg-[#0B0D10]/80 px-4 py-2 text-xs font-semibold text-[#F5F8FC] transition-colors hover:border-[#49B8FF] disabled:opacity-60"
              >
                {briefingMode === 'search' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#49B8FF]" aria-hidden="true" />
                ) : (
                  <Globe className="h-3.5 w-3.5 text-[#49B8FF]" aria-hidden="true" />
                )}
                <span>Verify live hours &amp; web updates</span>
              </button>

              <button
                type="button"
                onClick={() => void handleLoadBriefing('maps')}
                disabled={briefingMode !== null}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#3A4653] bg-[#0B0D10]/80 px-4 py-2 text-xs font-semibold text-[#F5F8FC] transition-colors hover:border-[#31D6C1] disabled:opacity-60"
              >
                {briefingMode === 'maps' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#31D6C1]" aria-hidden="true" />
                ) : (
                  <MapPin className="h-3.5 w-3.5 text-[#31D6C1]" aria-hidden="true" />
                )}
                <span>Find nearby alternatives on Google Maps</span>
              </button>
            </div>

            {briefingError && (
              <p className="rounded-xl border border-[#FF5C64]/50 bg-[#FF5C64]/10 px-3.5 py-2.5 text-xs text-[#FF5C64]">
                {briefingError}
              </p>
            )}

            {liveBriefing ? (
              <div className="rounded-xl border border-[#3A4653]/70 bg-[#0B0D10]/60 p-4">
                <MarkdownText content={liveBriefing.text} />
                <GroundingSources
                  mapSources={liveBriefing.mapSources}
                  webSources={liveBriefing.webSources}
                />
              </div>
            ) : (
              <p className="text-xs text-[#AAB6C4]">
                Pull up-to-date Google Search notes or nearby Google Maps recommendations around{' '}
                {place.neighborhood} on demand.
              </p>
            )}
          </div>
        </section>

        {/* Community Reviews */}
        <section aria-labelledby="details-reviews-heading" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2
              id="details-reviews-heading"
              className="font-display text-lg font-semibold text-[#F5F8FC]"
            >
              Community notes
            </h2>
            <span className="font-mono text-xs tabular-nums text-[#AAB6C4]">
              {place.reviews.length} {place.reviews.length === 1 ? 'note' : 'notes'}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {place.reviews.map((review) => (
              <blockquote
                key={review.id}
                className="chrome-surface-subtle flex flex-col justify-between rounded-2xl p-5"
              >
                <p className="text-sm leading-relaxed text-[#F5F8FC]">“{review.quote}”</p>
                <footer className="mt-3 flex items-center justify-between text-xs text-[#AAB6C4]">
                  <span className="font-medium text-[#49B8FF]">— {review.author}</span>
                  <span>{review.timestamp}</span>
                </footer>
              </blockquote>
            ))}
          </div>
        </section>

        {/* Community Rides */}
        <CommunityRides place={place} />
      </div>
    </div>
  );
};
