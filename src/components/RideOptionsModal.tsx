import React from 'react';
import { motion } from 'motion/react';
import { Car, Clock, ExternalLink, MapPin, Navigation, X } from 'lucide-react';
import { Place, UserLocation } from '../types';
import { getPlaceMapsUrl } from '../utils/placeLinks';

interface RideOptionsModalProps {
  place: Place;
  userLocation: UserLocation;
  onClose: () => void;
}

/** Destination coordinates. Falls back to the same mapCoords-derived estimate
 *  DirectionsModal uses when a place has no real lat/lng. */
function resolveDestination(place: Place, userLocation: UserLocation): { lat: number; lng: number } {
  return {
    lat: place.lat ?? userLocation.lat + (50 - place.mapCoords.y) * 0.00038,
    lng: place.lng ?? userLocation.lng + (place.mapCoords.x - 50) * 0.00048,
  };
}

function buildUberUrl(place: Place, userLocation: UserLocation): string {
  const dest = resolveDestination(place, userLocation);
  const params = new URLSearchParams();
  params.set('action', 'setPickup');
  if (userLocation.source === 'gps' || userLocation.source === 'manual') {
    params.set('pickup[latitude]', String(userLocation.lat));
    params.set('pickup[longitude]', String(userLocation.lng));
  } else {
    params.set('pickup', 'my_location');
  }
  params.set('dropoff[latitude]', String(dest.lat));
  params.set('dropoff[longitude]', String(dest.lng));
  params.set('dropoff[nickname]', place.name);
  if (place.address) params.set('dropoff[formatted_address]', place.address);
  return `https://m.uber.com/ul/?${params.toString()}`;
}

function buildLyftUrl(place: Place, userLocation: UserLocation): string {
  const dest = resolveDestination(place, userLocation);
  const params = new URLSearchParams();
  params.set('id', 'lyft');
  if (userLocation.source === 'gps' || userLocation.source === 'manual') {
    params.set('pickup[latitude]', String(userLocation.lat));
    params.set('pickup[longitude]', String(userLocation.lng));
  }
  params.set('destination[latitude]', String(dest.lat));
  params.set('destination[longitude]', String(dest.lng));
  return `https://lyft.com/ride?${params.toString()}`;
}

function buildDriveUrl(place: Place, userLocation: UserLocation): string {
  const dest =
    typeof place.lat === 'number' && typeof place.lng === 'number'
      ? `${place.lat},${place.lng}`
      : encodeURIComponent(place.address || `${place.name}, ${place.neighborhood}`);
  return `https://www.google.com/maps/dir/?api=1&origin=${userLocation.lat},${userLocation.lng}&destination=${dest}&travelmode=driving`;
}

export const RideOptionsModal: React.FC<RideOptionsModalProps> = ({
  place,
  userLocation,
  onClose,
}) => {
  const mapsUrl = getPlaceMapsUrl(place);
  const options = [
    {
      name: 'Uber',
      tagline: `Opens Uber with ${place.name} as your destination`,
      url: buildUberUrl(place, userLocation),
      tile: 'U',
      tileClass: 'bg-[#F5F8FC] text-[#0B0D10]',
    },
    {
      name: 'Lyft',
      tagline: `Opens Lyft with ${place.name} as your destination`,
      url: buildLyftUrl(place, userLocation),
      tile: 'L',
      tileClass: 'bg-[#FF00BF]/15 text-[#FF00BF] border border-[#FF00BF]/40',
    },
    {
      name: 'Drive yourself',
      tagline: `Driving directions from ${userLocation.label} in Google Maps`,
      url: buildDriveUrl(place, userLocation),
      tile: '',
      tileClass: 'bg-[#1683FF]/15 text-[#49B8FF] border border-[#49B8FF]/40',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ride-options-modal-title"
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
            id="ride-options-modal-title"
            className="font-display text-lg font-semibold text-[#F5F8FC]"
          >
            Get a ride
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close ride options"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#3A4653]/70 bg-[#151A21] text-[#AAB6C4] hover:border-[#49B8FF]/60 hover:text-[#F5F8FC]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 p-6">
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
              </div>
            </div>
          </div>

          {/* Open status first — nobody without a car should ride out to a
              place only to find it closed. */}
          {place.hoursKnown === false ? (
            <p className="flex items-start gap-2 rounded-xl border border-[#FFB547]/50 bg-[#FFB547]/10 px-3.5 py-2.5 text-xs leading-relaxed text-[#FFB547]">
              <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                Hours unknown —{' '}
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold underline"
                >
                  check Google Maps
                </a>{' '}
                before you go.
              </span>
            </p>
          ) : !place.isOpen ? (
            <p className="flex items-start gap-2 rounded-xl border border-[#FF5C64]/50 bg-[#FF5C64]/10 px-3.5 py-2.5 text-xs leading-relaxed text-[#FF5C64]">
              <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                Closed right now —{' '}
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold underline"
                >
                  check hours on Google Maps
                </a>{' '}
                before you ride.
              </span>
            </p>
          ) : (
            <p className="flex items-start gap-2 rounded-xl border border-[#31D6C1]/50 bg-[#31D6C1]/10 px-3.5 py-2.5 text-xs leading-relaxed text-[#31D6C1]">
              <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{place.hoursLabel}</span>
            </p>
          )}

          <div className="space-y-2.5">
            {options.map((option) => (
              <a
                key={option.name}
                href={option.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3.5 rounded-2xl border border-[#3A4653]/70 bg-[#151A21] px-4 py-3.5 transition-colors hover:border-[#49B8FF]/60"
              >
                <span
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-lg font-bold ${option.tileClass}`}
                  aria-hidden="true"
                >
                  {option.tile ? (
                    option.tile
                  ) : (
                    <Navigation className="h-5 w-5" aria-hidden="true" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-[#F5F8FC]">
                    {option.name}
                  </span>
                  <span className="mt-0.5 block text-xs leading-snug text-[#AAB6C4]">
                    {option.tagline}
                  </span>
                </span>
                <ExternalLink
                  className="h-4 w-4 shrink-0 text-[#AAB6C4]"
                  aria-hidden="true"
                />
              </a>
            ))}
          </div>

          <p className="flex items-start gap-2 text-xs leading-relaxed text-[#AAB6C4]">
            <Car className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#49B8FF]" aria-hidden="true" />
            <span>
              Prices, ETAs, and pickup times come from the ride app — QuietSpace
              doesn&apos;t book rides or take payments.
            </span>
          </p>
        </div>
      </motion.div>
    </div>
  );
};
