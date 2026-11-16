import { ChatGroundingMode, GroundingResponse } from '../types';

const DEFAULT_COORDS = { latitude: 37.7897, longitude: -122.4014 };

export async function getBrowserCoordinates(): Promise<{ latitude: number; longitude: number }> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return DEFAULT_COORDS;
  }

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
      },
      () => resolve(DEFAULT_COORDS),
      { timeout: 2500, maximumAge: 60000 }
    );
  });
}

export async function sendConciergeChat(params: {
  messages: Array<{ role: 'user' | 'model'; text: string }>;
  groundingMode: ChatGroundingMode;
  preferences?: string[];
  savedPlaceNames?: string[];
  selectedPlaceName?: string;
  location?: { latitude: number; longitude: number };
}): Promise<GroundingResponse> {
  const location =
    params.location ??
    (params.groundingMode === 'maps' || params.groundingMode === 'auto'
      ? await getBrowserCoordinates()
      : undefined);

  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...params,
      location,
    }),
  });

  const payload = (await res.json().catch(() => ({}))) as Partial<GroundingResponse> & {
    error?: string;
  };

  if (!res.ok) {
    throw new Error(payload.error || 'Failed to contact Focus Concierge.');
  }

  return {
    text: payload.text || '',
    modelUsed: payload.modelUsed || 'gemini-4-hydrogen',
    toolUsed: payload.toolUsed || 'none',
    webSources: payload.webSources || [],
    mapSources: payload.mapSources || [],
  };
}

export async function fetchPlaceBriefing(params: {
  mode: 'search' | 'maps';
  query: string;
  placeName?: string;
  neighborhood?: string;
  location?: { latitude: number; longitude: number };
}): Promise<GroundingResponse> {
  const location =
    params.location ?? (params.mode === 'maps' ? await getBrowserCoordinates() : undefined);

  const res = await fetch('/api/place-briefing', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...params,
      location,
    }),
  });

  const payload = (await res.json().catch(() => ({}))) as Partial<GroundingResponse> & {
    error?: string;
  };

  if (!res.ok) {
    throw new Error(payload.error || 'Failed to fetch live briefing.');
  }

  return {
    text: payload.text || '',
    modelUsed: payload.modelUsed || 'gemini-4-hydrogen',
    toolUsed: payload.toolUsed || 'none',
    webSources: payload.webSources || [],
    mapSources: payload.mapSources || [],
  };
}
