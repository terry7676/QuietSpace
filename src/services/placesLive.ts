import type { useMapsLibrary } from '@vis.gl/react-google-maps';
import { PLACE_IMAGES } from '../data/placeImages';
import { NoiseStatus, Place, PlacePhotoAttribution, PlaceReview, PriceTier, UserLocation } from '../types';

export function haversineMiles(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 3958.8; // Earth radius in miles
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.max(0.1, Number((R * c).toFixed(1)));
}

function extractNeighborhood(address: string | undefined, fallback: string): string {
  if (!address) return fallback;
  const parts = address.split(',').map((s) => s.trim()).filter(Boolean);
  if (parts.length >= 2) {
    return parts[1].replace(/\s+[A-Z]{2}\s+\d{5}.*$/, '').trim() || parts[1];
  }
  return parts[0] || fallback;
}

function mapPriceLevel(rawPrice: unknown): {
  price: PriceTier;
  underTenDollars: boolean;
  priceRangeTag: 'Free' | 'Under $10' | '$10–$25';
} {
  const val = String(rawPrice || '').toUpperCase();
  if (val.includes('FREE')) {
    return { price: 'Free', underTenDollars: true, priceRangeTag: 'Free' };
  }
  if (val.includes('INEXPENSIVE') || val === '1') {
    return { price: '$', underTenDollars: true, priceRangeTag: 'Under $10' };
  }
  if (val.includes('EXPENSIVE') && !val.includes('INEXPENSIVE')) {
    return { price: '$$$', underTenDollars: false, priceRangeTag: '$10–$25' };
  }
  return { price: '$$', underTenDollars: true, priceRangeTag: 'Under $10' };
}

function inferFocusProfile(
  primaryType: string,
  name: string,
  isLibrary: boolean,
  rating: number
): {
  category: string;
  noiseLevel: NoiseStatus;
  wifiQuality: 'Excellent' | 'Good' | 'Fair';
  outlets: string;
  seating: string;
  light: string;
  hasCoffee: boolean;
  amenities: string[];
  liveStatusHeadline: string;
  liveStatusDetail: string;
  fallbackImage: string;
} {
  const lower = `${primaryType} ${name}`.toLowerCase();
  if (isLibrary || lower.includes('library') || lower.includes('reading')) {
    return {
      category: 'Public library',
      noiseLevel: 'Very quiet',
      wifiQuality: 'Excellent',
      outlets: 'Many available',
      seating: 'Study desks',
      light: 'Natural light',
      hasCoffee: false,
      amenities: ['Strong Wi-Fi', 'Outlets', 'Natural light', 'Comfortable seating', 'Restrooms'],
      liveStatusHeadline: 'Very quiet baseline',
      liveStatusDetail: 'Library zone · check in to verify live seating',
      fallbackImage: PLACE_IMAGES.library,
    };
  }

  if (lower.includes('book')) {
    return {
      category: 'Bookstore & reading space',
      noiseLevel: 'Quiet',
      wifiQuality: 'Good',
      outlets: 'Limited',
      seating: 'Reading tables',
      light: 'Warm ambient light',
      hasCoffee: lower.includes('cafe') || lower.includes('coffee'),
      amenities: ['Natural light', 'Comfortable seating', 'Restrooms'],
      liveStatusHeadline: 'Calm browsing & reading',
      liveStatusDetail: 'Bookstore atmosphere · check in with live Wi-Fi & outlets',
      fallbackImage: PLACE_IMAGES.atrium,
    };
  }

  if (lower.includes('tea')) {
    return {
      category: 'Tea house',
      noiseLevel: 'Quiet',
      wifiQuality: 'Excellent',
      outlets: 'Available',
      seating: 'Booths & tables',
      light: 'Soft natural light',
      hasCoffee: true,
      amenities: ['Strong Wi-Fi', 'Outlets', 'Natural light', 'Coffee', 'Restrooms'],
      liveStatusHeadline: 'Quiet tea house vibe',
      liveStatusDetail: 'Ideal for reading or laptops · tap Check in to update',
      fallbackImage: PLACE_IMAGES.cafe,
    };
  }

  const isLikelyModerate = lower.includes('roast') || lower.includes('bakery') || rating >= 4.6;
  return {
    category: 'Café',
    noiseLevel: isLikelyModerate ? 'Moderate' : 'Quiet',
    wifiQuality: 'Excellent',
    outlets: 'Available',
    seating: 'Tables & window bar',
    light: 'Natural light',
    hasCoffee: true,
    amenities: [
      'Strong Wi-Fi',
      'Outlets',
      'Natural light',
      'Comfortable seating',
      'Coffee',
      'Restrooms',
    ],
    liveStatusHeadline: isLikelyModerate ? 'Moderate café hum' : 'Quiet right now',
    liveStatusDetail: 'Live Google venue · check in for current seat & noise status',
    fallbackImage: isLikelyModerate ? PLACE_IMAGES.coworking : PLACE_IMAGES.cafe,
  };
}

function getLatLngFromPlaceLocation(
  loc: unknown
): { lat: number; lng: number } | null {
  if (!loc || typeof loc !== 'object') return null;
  const anyLoc = loc as {
    lat?: (() => number) | number;
    lng?: (() => number) | number;
    latitude?: number;
    longitude?: number;
  };
  const lat =
    typeof anyLoc.lat === 'function'
      ? anyLoc.lat()
      : typeof anyLoc.lat === 'number'
      ? anyLoc.lat
      : anyLoc.latitude;
  const lng =
    typeof anyLoc.lng === 'function'
      ? anyLoc.lng()
      : typeof anyLoc.lng === 'number'
      ? anyLoc.lng
      : anyLoc.longitude;

  if (typeof lat === 'number' && typeof lng === 'number') {
    return { lat, lng };
  }
  return null;
}

/** Parse a "9:00 AM – 6:00 PM" style range into minutes since midnight. */
function parseTimeToMinutes(raw: string): number | null {
  const m = raw.trim().match(/^(\d{1,2}):(\d{2})\s*([AP]M)$/i);
  if (!m) return null;
  let hour = Number(m[1]);
  const minute = Number(m[2]);
  if (m[3].toUpperCase() === 'PM' && hour !== 12) hour += 12;
  if (m[3].toUpperCase() === 'AM' && hour === 12) hour = 0;
  if (hour > 23 || minute > 59) return null;
  return hour * 60 + minute;
}

/** Work out open/closed from today's listed hours when Google gives us the
 *  hours text but no explicit openNow flag. Handles "Open 24 hours" and
 *  comma-separated ranges, including overnight ranges like 9 PM – 2 AM. */
function isOpenFromTodayHours(cleanHours: string, now: Date): boolean | null {
  if (/open\s*24\s*hours/i.test(cleanHours)) return true;
  const ranges = cleanHours.split(',').map((s) => s.trim()).filter(Boolean);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  let parsedAny = false;
  for (const range of ranges) {
    const parts = range.split(/–|—|-/).map((s) => s.trim());
    if (parts.length !== 2) continue;
    const start = parseTimeToMinutes(parts[0]);
    const end = parseTimeToMinutes(parts[1]);
    if (start === null || end === null) continue;
    parsedAny = true;
    if (end > start) {
      if (nowMinutes >= start && nowMinutes < end) return true;
    } else {
      // Overnight range, e.g. 9:00 PM – 2:00 AM
      if (nowMinutes >= start || nowMinutes < end) return true;
    }
  }
  return parsedAny ? false : null;
}

/** Open/closed + label for a curated place from its daily hours range,
 *  evaluated against the current time. Curated places used to carry a
 *  hardcoded isOpen, so "Open now" at 3 AM listed cafés that closed at
 *  7 PM — and the Annex showed closed all day. Ranges look like
 *  "7:00 AM - 8:00 PM" or "Open 24 hours". */
export function getCuratedHoursInfo(
  hoursRange: string,
  now: Date
): { isOpen: boolean; hoursLabel: string; hoursKnown: boolean } {
  if (/open\s*24\s*hours/i.test(hoursRange)) {
    return { isOpen: true, hoursLabel: 'Open 24 hours', hoursKnown: true };
  }
  const open = isOpenFromTodayHours(hoursRange, now);
  if (open === null) {
    return { isOpen: false, hoursLabel: 'Hours unknown — check Google Maps', hoursKnown: false };
  }
  const parts = hoursRange.split(/–|—|-/).map((s) => s.trim());
  const openText = parts[0] ?? '';
  const closeText = parts[1] ?? '';
  return {
    isOpen: open,
    hoursLabel: open ? `Open until ${closeText}` : `Closed · Opens at ${openText}`,
    hoursKnown: true,
  };
}

/** A single hours fragment that ends in the small hours (e.g. "12:00–4:30 AM")
 *  reads as if the venue is only open in the middle of the night. Google
 *  returns that as the day's hours for some 24-hour / overnight venues, so
 *  present it as closed with no invented reopen time instead of the
 *  confusing "Closed · 12:00–4:30 AM". */
function normalizeHoursLabel(isOpen: boolean, cleanHours: string): string {
  const earlyAmOnly = /^\d{1,2}:\d{2}\s*[–—-]\s*\d{1,2}:\d{2}\s*AM$/i.test(cleanHours);
  if (!isOpen && earlyAmOnly) {
    return 'Closed · reopens later today — check Google Maps for hours';
  }
  return isOpen ? `Open · ${cleanHours}` : `Closed · ${cleanHours}`;
}

function getTodayHoursInfo(
  currentOpeningHours: unknown,
  regularOpeningHours: unknown
): {
  isOpen: boolean;
  hoursLabel: string;
  openLate: boolean;
  hoursKnown: boolean;
} {
  const currentOh =
    currentOpeningHours && typeof currentOpeningHours === 'object'
      ? (currentOpeningHours as { openNow?: boolean; weekdayDescriptions?: string[] })
      : undefined;
  const regularOh =
    regularOpeningHours && typeof regularOpeningHours === 'object'
      ? (regularOpeningHours as { openNow?: boolean; weekdayDescriptions?: string[] })
      : undefined;

  // No hours data at all: open/closed is UNKNOWN. Never default to open —
  // that was the "Open now at midnight" bug.
  if (!currentOh && !regularOh) {
    return { isOpen: false, hoursLabel: 'Hours unknown — check Google Maps', openLate: false, hoursKnown: false };
  }

  const descriptions =
    Array.isArray(currentOh?.weekdayDescriptions) && currentOh.weekdayDescriptions.length > 0
      ? currentOh.weekdayDescriptions
      : Array.isArray(regularOh?.weekdayDescriptions)
      ? regularOh.weekdayDescriptions
      : [];

  if (descriptions.length > 0) {
    // JS getDay(): 0 = Sun, 1 = Mon ... Google weekdayDescriptions: 0 = Mon ... 6 = Sun
    const jsDay = new Date().getDay();
    const googleIdx = jsDay === 0 ? 6 : jsDay - 1;
    const todayText = descriptions[googleIdx] || descriptions[0];
    const colonIdx = todayText.indexOf(':');
    const cleanHours = colonIdx >= 0 ? todayText.slice(colonIdx + 1).trim() : todayText;
    const openLate = /9:\d{2}\s*PM|10:\d{2}\s*PM|11:\d{2}\s*PM|Open 24 hours/i.test(cleanHours);

    const explicitOpenNow =
      typeof currentOh?.openNow === 'boolean'
        ? currentOh.openNow
        : typeof regularOh?.openNow === 'boolean'
        ? regularOh.openNow
        : undefined;

    // No explicit flag: derive open/closed from today's hours text. If the
    // text can't be parsed, the state is unknown — never guess open.
    const derived = explicitOpenNow ?? isOpenFromTodayHours(cleanHours, new Date());
    if (derived === null || derived === undefined) {
      return { isOpen: false, hoursLabel: 'Hours unknown — check Google Maps', openLate, hoursKnown: false };
    }
    return {
      isOpen: derived,
      hoursLabel: normalizeHoursLabel(derived, cleanHours),
      openLate,
      hoursKnown: true,
    };
  }

  // Hours object exists but no weekday text: trust an explicit flag only.
  const explicitOpenNow =
    typeof currentOh?.openNow === 'boolean'
      ? currentOh.openNow
      : typeof regularOh?.openNow === 'boolean'
      ? regularOh.openNow
      : undefined;
  if (explicitOpenNow === undefined) {
    return { isOpen: false, hoursLabel: 'Hours unknown — check Google Maps', openLate: false, hoursKnown: false };
  }
  return {
    isOpen: explicitOpenNow,
    hoursLabel: explicitOpenNow ? 'Open now' : 'Currently closed',
    openLate: false,
    hoursKnown: true,
  };
}

function mapSdkOrRestPlace(
  raw: Record<string, unknown>,
  userLocation: UserLocation,
  index: number
): Place | null {
  const id = typeof raw.id === 'string' ? raw.id : `live-place-${index}`;
  const rawDisplay = raw.displayName;
  const name =
    typeof rawDisplay === 'string'
      ? rawDisplay
      : rawDisplay && typeof rawDisplay === 'object'
      ? String((rawDisplay as { text?: string }).text || '')
      : '';
  if (!name) return null;

  if (raw.businessStatus === 'CLOSED_PERMANENTLY') return null;

  const editorialSummaryText =
    typeof raw.editorialSummary === 'string'
      ? raw.editorialSummary
      : raw.editorialSummary && typeof raw.editorialSummary === 'object'
      ? String((raw.editorialSummary as { text?: string }).text || '')
      : '';

  if (
    /\b(little\s+free\s+library|free\s+little\s+library|(little|tiny|mini|neighborhood)\s+(book\s+)?library|free\s+book\s+(box|exchange|stand)|book\s*(box|drop|exchange|swap|return)|lfl\s*#|library\s+box|book\s+sharing|vending\s+machine|book\s*kiosk)\b/i.test(
      name
    ) ||
    /\b(little free library|book[\s-]sharing box|outdoor book box|take a book|leave a book)\b/i.test(
      editorialSummaryText
    )
  ) {
    return null;
  }

  const coords = getLatLngFromPlaceLocation(raw.location);
  if (!coords) return null;

  const address =
    (typeof raw.shortFormattedAddress === 'string' && raw.shortFormattedAddress) ||
    (typeof raw.formattedAddress === 'string' && raw.formattedAddress) ||
    undefined;

  const primaryType = String(raw.primaryType || '');
  const primaryTypeDisplay =
    typeof raw.primaryTypeDisplayName === 'string'
      ? raw.primaryTypeDisplayName
      : raw.primaryTypeDisplayName && typeof raw.primaryTypeDisplayName === 'object'
      ? String((raw.primaryTypeDisplayName as { text?: string }).text || '')
      : '';

  const userRatingCountNum =
    typeof raw.userRatingCount === 'number' ? raw.userRatingCount : 0;
  if (
    primaryType === 'library' &&
    !raw.currentOpeningHours &&
    !raw.regularOpeningHours &&
    userRatingCountNum < 5 &&
    !/\b(public|branch|university|college|campus|civic|municipal|county|memorial|reading\s+room|archive|center)\b/i.test(
      name
    )
  ) {
    return null;
  }

  const isLibrary = primaryType === 'library' || /library/i.test(name);
  const rating = typeof raw.rating === 'number' ? raw.rating : 4.5;
  const profile = inferFocusProfile(primaryType, name, isLibrary, rating);

  const priceInfo = isLibrary
    ? { price: 'Free' as PriceTier, underTenDollars: true, priceRangeTag: 'Free' as const }
    : mapPriceLevel(raw.priceLevel);

  const hoursInfo = getTodayHoursInfo(raw.currentOpeningHours, raw.regularOpeningHours);
  const distanceMiles = haversineMiles(userLocation.lat, userLocation.lng, coords.lat, coords.lng);
  const walkMinutes = Math.max(2, Math.round(distanceMiles * 19));

  // Extract photo URI & required author attributions from Maps JS or Places REST photo,
  // falling back to a real Street View photo of the establishment before generic category art.
  const streetViewUrl = `/api/places/streetview?lat=${encodeURIComponent(
    coords.lat.toFixed(6)
  )}&lng=${encodeURIComponent(coords.lng.toFixed(6))}`;
  const photoCandidates: string[] = [];
  const photoAttributions: PlacePhotoAttribution[] = [];
  const photos = Array.isArray(raw.photos) ? raw.photos : [];

  for (let pIdx = 0; pIdx < Math.min(2, photos.length); pIdx++) {
    const candidate = photos[pIdx] as {
      name?: string;
      getURI?: (opts?: { maxWidth?: number; maxHeight?: number }) => string;
      authorAttributions?: Array<{ displayName?: string; uri?: string }>;
    };
    if (typeof candidate.getURI === 'function') {
      try {
        const uri = candidate.getURI({ maxWidth: 900, maxHeight: 600 });
        if (uri) photoCandidates.push(uri);
      } catch {
        // Skip broken SDK photo URI
      }
    } else if (typeof candidate.name === 'string' && candidate.name.trim()) {
      photoCandidates.push(`/api/places/photo?name=${encodeURIComponent(candidate.name.trim())}`);
    }

    if (pIdx === 0 && Array.isArray(candidate.authorAttributions)) {
      for (const attr of candidate.authorAttributions) {
        if (attr.displayName) {
          photoAttributions.push({
            displayName: attr.displayName,
            uri: attr.uri,
          });
        }
      }
    }
  }

  photoCandidates.push(streetViewUrl);
  const imageUrl = photoCandidates[0] || profile.fallbackImage;
  const secondaryImageUrl =
    photoCandidates[1] && photoCandidates[1] !== imageUrl ? photoCandidates[1] : undefined;

  // Extract Google reviews
  const reviews: PlaceReview[] = [];
  const rawReviews = Array.isArray(raw.reviews) ? raw.reviews : [];
  for (let i = 0; i < Math.min(4, rawReviews.length); i++) {
    const rev = rawReviews[i] as {
      text?: string | { text?: string };
      originalText?: { text?: string };
      authorAttribution?: { displayName?: string };
      relativePublishTimeDescription?: string;
    };
    const quote =
      typeof rev.text === 'string'
        ? rev.text
        : rev.text && typeof rev.text === 'object'
        ? rev.text.text || ''
        : rev.originalText?.text || '';
    if (quote.trim()) {
      reviews.push({
        id: `g-rev-${id}-${i}`,
        author: rev.authorAttribution?.displayName || 'Google Reviewer',
        quote: quote.trim(),
        timestamp: rev.relativePublishTimeDescription || 'Google Maps review',
      });
    }
  }

  const editorialSummary =
    typeof raw.editorialSummary === 'string'
      ? raw.editorialSummary
      : raw.editorialSummary && typeof raw.editorialSummary === 'object'
      ? String((raw.editorialSummary as { text?: string }).text || '')
      : '';

  // Map lat/lng delta into 10..90 fallback SVG coordinates around userLocation
  const x = Math.min(90, Math.max(10, 50 + (coords.lng - userLocation.lng) / 0.00048));
  const y = Math.min(90, Math.max(10, 50 - (coords.lat - userLocation.lat) / 0.00038));

  return {
    id,
    name,
    category: primaryTypeDisplay || profile.category,
    neighborhood: extractNeighborhood(address, userLocation.label),
    address,
    description:
      editorialSummary ||
      `${primaryTypeDisplay || profile.category}${address ? ` · ${address}` : ''}`,
    lat: coords.lat,
    lng: coords.lng,
    distanceMiles,
    walkMinutes,
    rating,
    userRatingCount: typeof raw.userRatingCount === 'number' ? raw.userRatingCount : undefined,
    noiseLevel: profile.noiseLevel,
    wifiQuality: profile.wifiQuality,
    outlets: profile.outlets,
    hasOutlets: profile.outlets !== 'Limited',
    seating: profile.seating,
    light: profile.light,
    price: priceInfo.price,
    underTenDollars: priceInfo.underTenDollars,
    priceRangeTag: priceInfo.priceRangeTag,
    hoursLabel: hoursInfo.hoursLabel,
    isOpen: hoursInfo.isOpen,
    hoursKnown: hoursInfo.hoursKnown,
    openLate: hoursInfo.openLate,
    is24Hours: /24 hours/i.test(hoursInfo.hoursLabel),
    hasNaturalLight: true,
    hasComfortableSeating: true,
    hasCoffee: profile.hasCoffee,
    hasRestrooms: true,
    amenities: profile.amenities,
    liveStatusHeadline: profile.liveStatusHeadline,
    liveStatusDetail: profile.liveStatusDetail,
    updatedMinutesAgo: 2,
    isLivePlace: true,
    googleMapsUri:
      typeof raw.googleMapsURI === 'string'
        ? raw.googleMapsURI
        : typeof raw.googleMapsUri === 'string'
        ? raw.googleMapsUri
        : undefined,
    phoneNumber:
      typeof raw.nationalPhoneNumber === 'string' &&
      raw.nationalPhoneNumber.trim()
        ? raw.nationalPhoneNumber.trim()
        : typeof raw.internationalPhoneNumber === 'string' &&
          raw.internationalPhoneNumber.trim()
        ? raw.internationalPhoneNumber.trim()
        : undefined,
    photoAttributions: photoAttributions.length > 0 ? photoAttributions : undefined,
    imageUrl,
    secondaryImageUrl,
    fallbackImageUrl: profile.fallbackImage,
    mapCoords: { x, y },
    reviews,
  };
}

export interface FetchLivePlacesResult {
  places: Place[];
  source: 'server-proxy';
  resolvedLocation?: { lat: number; lng: number; label: string };
}

export async function fetchLiveNearbyPlaces(options: {
  placesLib?: ReturnType<typeof useMapsLibrary<'places'>>;
  userLocation: UserLocation;
  textQuery?: string;
  locationQuery?: string;
}): Promise<FetchLivePlacesResult> {
  const { userLocation, textQuery, locationQuery } = options;

  // Always route Places API searches through the backend /api/places proxy
  // so API keys work reliably without client-side HTTP referrer blocks in preview iframes.
  const res = await fetch('/api/places', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      latitude: userLocation.lat,
      longitude: userLocation.lng,
      radiusMeters: 3500,
      query: textQuery?.trim() || undefined,
      locationQuery: locationQuery?.trim() || undefined,
    }),
  });

  const payload = (await res.json().catch(() => ({}))) as {
    places?: Record<string, unknown>[];
    resolvedLocation?: { lat: number; lng: number; label: string };
    error?: string;
    status?: string;
    quotaExceeded?: boolean;
  };

  if (
    res.status === 429 ||
    payload.quotaExceeded ||
    payload.status === 'RESOURCE_EXHAUSTED' ||
    (payload.error && /quota|resource_exhausted/i.test(payload.error))
  ) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }

  if (!res.ok) {
    const detailedError = payload.error
      ? payload.status && !payload.error.includes(payload.status)
        ? `${payload.status}: ${payload.error}`
        : payload.error
      : `Google Places backend returned HTTP ${res.status}.`;
    throw new Error(detailedError);
  }

  const effectiveCenter: UserLocation = payload.resolvedLocation
    ? {
        lat: payload.resolvedLocation.lat,
        lng: payload.resolvedLocation.lng,
        source: 'manual',
        label: payload.resolvedLocation.label,
      }
    : userLocation;

  const mapped = (payload.places ?? [])
    .map((p, idx) => mapSdkOrRestPlace(p, effectiveCenter, idx))
    .filter((p): p is Place => Boolean(p));

  // Live venues without their own Google photo fall back to the small pool
  // of local images — make sure no two venues in one batch share the same
  // local file, or cards look like the same place twice.
  const LOCAL_IMAGE_POOL = [
    '/src/assets/images/oak_bean_cafe_1794802786857.jpg',
    '/src/assets/images/central_library_1794802787611.jpg',
    '/src/assets/images/the_greenhouse_1794802787714.jpg',
    '/src/assets/images/focus_room_coworking_1794802788423.jpg',
    '/src/assets/images/civic_reading_annex_1794802787611.jpg',
    '/src/assets/images/station_nine_espresso_1794802786857.jpg',
  ];
  const usedLocalImages = new Set<string>();
  for (const place of mapped) {
    if (!place.imageUrl.startsWith('/src/assets/images/')) continue;
    if (!usedLocalImages.has(place.imageUrl)) {
      usedLocalImages.add(place.imageUrl);
      continue;
    }
    const spare = LOCAL_IMAGE_POOL.find((img) => !usedLocalImages.has(img));
    if (spare) {
      place.imageUrl = spare;
      usedLocalImages.add(spare);
    }
    // If the pool is exhausted (more venues than local images) a repeat is
    // unavoidable — the pool covers the usual batch size.
  }

  return {
    places: mapped,
    source: 'server-proxy',
    resolvedLocation: payload.resolvedLocation,
  };
}
