import { FilterState, NoiseStatus, Place, QuickFilterKey } from '../types';

export function getNoiseMeta(noise: NoiseStatus) {
  switch (noise) {
    case 'Very quiet':
      return {
        color: '#31D6C1',
        textClass: 'text-[#31D6C1]',
        bgTintClass: 'bg-[#31D6C1]/12',
        borderClass: 'border-[#31D6C1]/40',
        pinColor: '#31D6C1',
        pinIconColor: '#0B0D10',
        rank: 1,
      };
    case 'Quiet':
      return {
        color: '#31D6C1',
        textClass: 'text-[#31D6C1]',
        bgTintClass: 'bg-[#31D6C1]/12',
        borderClass: 'border-[#31D6C1]/40',
        pinColor: '#31D6C1',
        pinIconColor: '#0B0D10',
        rank: 2,
      };
    case 'Moderate':
      return {
        color: '#FFB547',
        textClass: 'text-[#FFB547]',
        bgTintClass: 'bg-[#FFB547]/12',
        borderClass: 'border-[#FFB547]/40',
        pinColor: '#FFB547',
        pinIconColor: '#0B0D10',
        rank: 3,
      };
    case 'Busy':
      return {
        color: '#FF5C64',
        textClass: 'text-[#FF5C64]',
        bgTintClass: 'bg-[#FF5C64]/12',
        borderClass: 'border-[#FF5C64]/40',
        pinColor: '#FF5C64',
        pinIconColor: '#F5F8FC',
        rank: 4,
      };
  }
}

export function countActiveFilters(filters: FilterState): number {
  let count = 0;
  if (filters.noiseLevel !== 'Any') count += 1;
  count += filters.amenities.length;
  if (filters.distance !== 'any') count += 1;
  if (filters.price !== 'Any price') count += 1;
  count += filters.availability.length;
  return count;
}

/** A place counts as open only when we actually know its hours and it is
 *  currently open. Places with unknown/missing hours (hoursKnown === false)
 *  are never treated as open — previously they defaulted to open, so "Open
 *  now" at midnight wrongly listed venues with no hours data at all. */
export function isKnownOpen(place: Place): boolean {
  return place.isOpen && place.hoursKnown !== false;
}

export function filterPlaces(
  places: Place[],
  searchQuery: string,
  quickFilters: QuickFilterKey[],
  filters: FilterState
): Place[] {
  const query = searchQuery.trim().toLowerCase();

  return places.filter((place) => {
    // Search match
    if (query) {
      const searchable = `${place.name} ${place.category} ${place.neighborhood} ${place.description}`.toLowerCase();
      if (!searchable.includes(query)) return false;
    }

    // Quick filters
    if (quickFilters.includes('quietest')) {
      if (place.noiseLevel !== 'Very quiet' && place.noiseLevel !== 'Quiet') return false;
    }
    if (quickFilters.includes('open_now')) {
      if (!isKnownOpen(place)) return false;
    }
    if (quickFilters.includes('wifi')) {
      if (place.wifiQuality !== 'Excellent') return false;
    }
    if (quickFilters.includes('outlets')) {
      if (!place.hasOutlets) return false;
    }
    if (quickFilters.includes('under_10')) {
      if (!place.underTenDollars) return false;
    }

    // Panel filters: Noise level
    if (filters.noiseLevel !== 'Any') {
      if (filters.noiseLevel === 'Very quiet' && place.noiseLevel !== 'Very quiet') return false;
      if (
        filters.noiseLevel === 'Quiet' &&
        place.noiseLevel !== 'Quiet' &&
        place.noiseLevel !== 'Very quiet'
      ) {
        return false;
      }
      if (filters.noiseLevel === 'Moderate' && place.noiseLevel === 'Busy') return false;
    }

    // Panel filters: Amenities
    for (const amenity of filters.amenities) {
      if (!place.amenities.includes(amenity)) return false;
    }

    // Panel filters: Distance
    if (filters.distance !== 'any') {
      const maxMiles = parseFloat(filters.distance);
      if (place.distanceMiles > maxMiles) return false;
    }

    // Panel filters: Price
    if (filters.price !== 'Any price') {
      if (filters.price === 'Free' && place.price !== 'Free') return false;
      if (filters.price === 'Under $10' && !place.underTenDollars) return false;
      if (filters.price === '$10–$25' && place.priceRangeTag !== '$10–$25') return false;
    }

    // Panel filters: Availability
    if (filters.availability.includes('Open now') && !isKnownOpen(place)) return false;
    if (filters.availability.includes('Open late') && !place.openLate) return false;
    if (filters.availability.includes('24 hours') && !place.is24Hours) return false;

    return true;
  });
}

export function scorePlaceForPreferences(place: Place, preferences: string[]): number {
  let score = 0;
  if (preferences.includes('Very quiet') && place.noiseLevel === 'Very quiet') score += 3;
  if (preferences.includes('Strong Wi-Fi') && place.wifiQuality === 'Excellent') score += 2;
  if (preferences.includes('Available outlets') && place.hasOutlets) score += 2;
  if (preferences.includes('Natural light') && place.hasNaturalLight) score += 2;
  if (preferences.includes('Comfortable seating') && place.hasComfortableSeating) score += 1;
  if (preferences.includes('Affordable') && place.underTenDollars) score += 2;
  if (preferences.includes('Open late') && place.openLate) score += 2;
  if (preferences.includes('Coffee nearby') && place.hasCoffee) score += 1;
  if (preferences.includes('24-hour access') && place.is24Hours) score += 3;
  return score;
}
