import { Place } from '../types';

/** Link to the place on Google Maps for hours, open status and more info.
 *  Live places carry their own link; anything without one (e.g. the built-in
 *  places) falls back to a Google Maps search for the name + address. */
export function getPlaceMapsUrl(place: Place): string {
  if (place.googleMapsUri) return place.googleMapsUri;
  const query = [place.name, place.address].filter(Boolean).join(', ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    query
  )}`;
}
