import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import {
  Car,
  CheckCircle2,
  ExternalLink,
  Footprints,
  Loader2,
  MapPin,
  Navigation,
  X,
} from 'lucide-react';
import { computeLiveRoute } from '../services/routesLive';
import { LiveRouteSummary, Place, UserLocation } from '../types';

interface DirectionsModalProps {
  place: Place;
  userLocation: UserLocation;
  hasMapsProvider: boolean;
  onClose: () => void;
}

function buildGoogleMapsDirectionsUrl(place: Place, origin: UserLocation, mode: 'DRIVING' | 'WALKING'): string {
  const dest =
    typeof place.lat === 'number' && typeof place.lng === 'number'
      ? `${place.lat},${place.lng}`
      : encodeURIComponent(place.address || `${place.name}, ${place.neighborhood}`);
  const travelmode = mode === 'DRIVING' ? 'driving' : 'walking';
  return `https://www.google.com/maps/dir/?api=1&origin=${origin.lat},${origin.lng}&destination=${dest}&travelmode=${travelmode}`;
}

export const DirectionsModal: React.FC<DirectionsModalProps> = ({
  place,
  userLocation,
  hasMapsProvider,
  onClose,
}) => {
  const [opened, setOpened] = useState(false);
  const [travelMode, setTravelMode] = useState<'WALKING' | 'DRIVING'>('WALKING');
  const [routeSummary, setRouteSummary] = useState<LiveRouteSummary | null>(null);
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);

  // Only call useMapsLibrary when wrapped in <APIProvider> (safe conditional subcomponent or guarded hook)
  return hasMapsProvider ? (
    <DirectionsModalWithMaps
      place={place}
      userLocation={userLocation}
      opened={opened}
      setOpened={setOpened}
      travelMode={travelMode}
      setTravelMode={setTravelMode}
      routeSummary={routeSummary}
      setRouteSummary={setRouteSummary}
      loadingRoute={loadingRoute}
      setLoadingRoute={setLoadingRoute}
      routeError={routeError}
      setRouteError={setRouteError}
      onClose={onClose}
    />
  ) : (
    <DirectionsModalBody
      place={place}
      userLocation={userLocation}
      opened={opened}
      setOpened={setOpened}
      travelMode={travelMode}
      setTravelMode={setTravelMode}
      routeSummary={routeSummary}
      loadingRoute={loadingRoute}
      routeError={routeError}
      onClose={onClose}
    />
  );
};

interface InternalProps {
  place: Place;
  userLocation: UserLocation;
  opened: boolean;
  setOpened: (v: boolean) => void;
  travelMode: 'WALKING' | 'DRIVING';
  setTravelMode: (m: 'WALKING' | 'DRIVING') => void;
  routeSummary: LiveRouteSummary | null;
  setRouteSummary?: (s: LiveRouteSummary | null) => void;
  loadingRoute: boolean;
  setLoadingRoute?: (v: boolean) => void;
  routeError: string | null;
  setRouteError?: (v: string | null) => void;
  onClose: () => void;
}

const DirectionsModalWithMaps: React.FC<InternalProps> = (props) => {
  const routesLib = useMapsLibrary('routes');
  const { place, userLocation, opened, travelMode, setRouteSummary, setLoadingRoute, setRouteError } =
    props;

  useEffect(() => {
    if (!opened) return;
    const destLat = place.lat ?? userLocation.lat + (50 - place.mapCoords.y) * 0.00038;
    const destLng = place.lng ?? userLocation.lng + (place.mapCoords.x - 50) * 0.00048;

    let cancelled = false;
    setLoadingRoute?.(true);
    setRouteError?.(null);

    computeLiveRoute({
      routesLib,
      origin: userLocation,
      destination: { lat: destLat, lng: destLng },
      placeId: place.id,
      travelMode,
    })
      .then((res) => {
        if (!cancelled) {
          setRouteSummary?.(res.summary);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setRouteSummary?.(null);
          setRouteError?.(
            err instanceof Error ? err.message : 'Live route details unavailable.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingRoute?.(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    opened,
    travelMode,
    place.id,
    place.lat,
    place.lng,
    place.mapCoords.x,
    place.mapCoords.y,
    userLocation,
    routesLib,
    setRouteSummary,
    setLoadingRoute,
    setRouteError,
  ]);

  return <DirectionsModalBody {...props} />;
};

const DirectionsModalBody: React.FC<InternalProps> = ({
  place,
  userLocation,
  opened,
  setOpened,
  travelMode,
  setTravelMode,
  routeSummary,
  loadingRoute,
  routeError,
  onClose,
}) => {
  const displayMinutes = routeSummary
    ? Math.max(1, Math.round(routeSummary.durationSeconds / 60))
    : travelMode === 'WALKING'
    ? place.walkMinutes
    : Math.max(3, Math.round(place.distanceMiles * 4.5 + 2));

  const displayMiles = routeSummary
    ? (routeSummary.distanceMeters / 1609.34).toFixed(1)
    : place.distanceMiles.toFixed(1);

  const externalMapsUrl = buildGoogleMapsDirectionsUrl(place, userLocation, travelMode);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="directions-modal-title"
    >
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 16, scale: 0.98 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="chrome-surface w-full max-w-md overflow-hidden rounded-t-3xl sm:rounded-3xl"
      >
        <div className="flex items-center justify-between border-b border-[#3A4653]/70 px-6 py-4">
          <h2
            id="directions-modal-title"
            className="font-display text-lg font-semibold text-[#F5F8FC]"
          >
            {opened ? 'Live route' : 'Ready to focus?'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close directions"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#3A4653]/70 bg-[#151A21] text-[#AAB6C4] hover:border-[#49B8FF]/60 hover:text-[#F5F8FC]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {!opened ? (
          <div className="space-y-6 p-6">
            <div className="rounded-2xl border border-[#3A4653]/70 bg-[#0B0D10]/80 p-4">
              <div className="flex items-start gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#49B8FF]/40 bg-[#1683FF]/15 text-[#49B8FF]">
                  <MapPin className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="font-display text-base font-semibold text-[#F5F8FC]">
                    {place.name}
                  </p>
                  {place.address && (
                    <p className="mt-0.5 text-xs text-[#AAB6C4] line-clamp-2">{place.address}</p>
                  )}
                  <p className="mt-1 text-sm text-[#AAB6C4] tabular-nums">
                    {place.distanceMiles} miles from {userLocation.label}
                  </p>
                  <p className="mt-0.5 text-sm text-[#31D6C1] tabular-nums">
                    Approx. {place.walkMinutes}-minute walk
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={() => setOpened(true)}
                className="electric-cta inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-[#F5F8FC] transition-transform active:scale-[0.98]"
              >
                <Navigation className="h-4 w-4" aria-hidden="true" />
                <span>Calculate live route</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="min-h-[48px] rounded-xl border border-[#3A4653] bg-[#151A21] px-5 py-3 text-sm font-medium text-[#AAB6C4] transition-colors hover:border-[#49B8FF]/50 hover:text-[#F5F8FC]"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4 p-6">
            {/* Mode Switcher */}
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#3A4653]/80 bg-[#0B0D10] p-1">
              <button
                type="button"
                onClick={() => setTravelMode('WALKING')}
                className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors ${
                  travelMode === 'WALKING'
                    ? 'bg-[#1683FF] text-[#F5F8FC]'
                    : 'text-[#AAB6C4] hover:text-[#F5F8FC]'
                }`}
              >
                <Footprints className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Walk</span>
              </button>
              <button
                type="button"
                onClick={() => setTravelMode('DRIVING')}
                className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors ${
                  travelMode === 'DRIVING'
                    ? 'bg-[#1683FF] text-[#F5F8FC]'
                    : 'text-[#AAB6C4] hover:text-[#F5F8FC]'
                }`}
              >
                <Car className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Drive (Traffic)</span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-2.5 text-sm font-medium text-[#31D6C1]">
              <div className="flex items-center gap-2">
                {loadingRoute ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#49B8FF]" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {loadingRoute
                    ? 'Computing live route...'
                    : `${displayMinutes} min ${travelMode === 'DRIVING' ? 'drive' : 'walk'} (${displayMiles} mi)`}
                </span>
              </div>
              {routeSummary && travelMode === 'DRIVING' && (
                <span className="text-xs font-medium text-[#49B8FF]">
                  {routeSummary.trafficCondition}
                </span>
              )}
            </div>

            {routeSummary?.steps && routeSummary.steps.length > 0 ? (
              <div className="max-h-56 space-y-2 overflow-y-auto rounded-2xl border border-[#3A4653]/80 bg-[#0B0D10]/90 p-3.5">
                {routeSummary.steps.map((step, idx) => (
                  <div
                    key={`${idx}-${step.instruction}`}
                    className="flex items-start justify-between gap-3 border-b border-[#3A4653]/35 pb-2 last:border-b-0 last:pb-0 text-xs"
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#1683FF]/20 font-mono text-[10px] text-[#49B8FF]">
                        {idx + 1}
                      </span>
                      <span className="text-[#F5F8FC]">{step.instruction}</span>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#AAB6C4]">
                      {step.distanceText}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="relative overflow-hidden rounded-2xl border border-[#3A4653]/80 bg-[#0B0D10]">
                <svg
                  viewBox="0 0 360 160"
                  className="h-40 w-full"
                  aria-label={`Route preview to ${place.name}`}
                >
                  <rect width="360" height="160" fill="#0B0D10" />
                  <g fill="#12171E" stroke="#1E2733" strokeWidth="1">
                    <rect x="20" y="18" width="76" height="46" rx="4" />
                    <rect x="112" y="18" width="90" height="46" rx="4" />
                    <rect x="218" y="18" width="120" height="46" rx="4" />
                    <rect x="20" y="86" width="76" height="56" rx="4" />
                    <rect x="112" y="86" width="90" height="56" rx="4" />
                    <rect x="218" y="86" width="120" height="56" rx="4" />
                  </g>
                  <g stroke="#2C3643" strokeWidth="1.5">
                    <path d="M0 74 H360" />
                    <path d="M104 0 V160" />
                    <path d="M210 0 V160" />
                  </g>
                  <path
                    d="M 58 118 L 58 74 L 210 74 L 210 42 L 278 42"
                    fill="none"
                    stroke="#1683FF"
                    strokeOpacity="0.35"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M 58 118 L 58 74 L 210 74 L 210 42 L 278 42"
                    fill="none"
                    stroke="#49B8FF"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <circle cx="58" cy="118" r="7" fill="#151A21" stroke="#49B8FF" strokeWidth="2.5" />
                  <circle cx="58" cy="118" r="3" fill="#F5F8FC" />
                  <circle cx="278" cy="42" r="9" fill="#1683FF" stroke="#F5F8FC" strokeWidth="2" />
                  <circle cx="278" cy="42" r="3" fill="#F5F8FC" />
                </svg>
                <div className="flex items-center justify-between border-t border-[#3A4653]/60 bg-[#11151B] px-4 py-2 text-xs text-[#AAB6C4]">
                  <span>
                    {routeError
                      ? 'Estimated route · open Google Maps for turn-by-turn'
                      : `${travelMode === 'DRIVING' ? 'Driving' : 'Walking'} · ${place.neighborhood}`}
                  </span>
                  <span className="font-mono tabular-nums text-[#F5F8FC]">
                    {displayMiles} mi · {displayMinutes} min
                  </span>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <a
                href={externalMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="electric-cta inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-[#F5F8FC] transition-transform active:scale-[0.98]"
              >
                <span>Open in Google Maps</span>
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>

              <button
                type="button"
                onClick={onClose}
                className="min-h-[46px] rounded-xl border border-[#3A4653] bg-[#151A21] px-5 py-2.5 text-sm font-medium text-[#AAB6C4] hover:border-[#49B8FF]/60 hover:text-[#F5F8FC]"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
};
