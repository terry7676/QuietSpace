import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import { GenerateContentResponse, GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DEFAULT_LOCATION = { latitude: 33.0198, longitude: -96.6989, label: 'Downtown Plano, TX' };
const DATA_DIR = path.resolve(__dirname, '.data');
const COMMUNITY_DB_PATH = path.join(DATA_DIR, 'quietspace-community.json');

type NoiseStatus = 'Very quiet' | 'Quiet' | 'Moderate' | 'Busy';

interface CheckInRecord {
  id: string;
  placeId: string;
  placeName?: string;
  authorName?: string;
  noiseLevel: 'Very quiet' | 'Moderate' | 'Busy';
  tags: string[];
  note: string;
  createdAt: string;
}

interface RideOfferRecord {
  id: string;
  placeId: string;
  placeName?: string;
  driverName: string;
  departsAt: string;
  seatsTotal: number;
  seatsTaken: number;
  riders: string[];
  pickupArea: string;
  note: string;
  createdAt: string;
}

interface CommunityPlaceStatus {
  placeId: string;
  placeName?: string;
  noiseLevel: NoiseStatus;
  previousNoiseLevel?: NoiseStatus;
  liveStatusHeadline: string;
  liveStatusDetail: string;
  updatedAt: string;
  reportCount: number;
  wifiQuality?: 'Excellent' | 'Good' | 'Fair';
  outlets?: string;
}

interface QuietShiftBroadcast {
  placeId: string;
  placeName: string;
  noiseLevel: NoiseStatus;
  detail: string;
  triggeredAt: string;
}

interface CommunityDatabase {
  checkIns: CheckInRecord[];
  placeStatuses: Record<string, CommunityPlaceStatus>;
  rides: RideOfferRecord[];
}

const DEFAULT_BASE_NOISE: Record<string, { name: string; noise: NoiseStatus }> = {
  'oak-bean-cafe': { name: 'Oak & Bean Café', noise: 'Quiet' },
  'central-library': { name: 'Central Library', noise: 'Very quiet' },
  'foundry-study-lounge': { name: 'Foundry Study Lounge', noise: 'Quiet' },
  'the-greenhouse': { name: 'The Greenhouse', noise: 'Busy' },
  'northside-roasters': { name: 'Northside Roasters', noise: 'Moderate' },
  'civic-reading-room': { name: 'Civic Reading Room', noise: 'Very quiet' },
};

function loadCommunityDb(): CommunityDatabase {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(COMMUNITY_DB_PATH)) {
      const raw = fs.readFileSync(COMMUNITY_DB_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<CommunityDatabase>;
      return {
        checkIns: Array.isArray(parsed.checkIns) ? parsed.checkIns : [],
        placeStatuses:
          parsed.placeStatuses && typeof parsed.placeStatuses === 'object'
            ? parsed.placeStatuses
            : {},
        rides: Array.isArray(parsed.rides) ? parsed.rides : [],
      };
    }
  } catch (err) {
    console.warn('Could not load community DB, starting fresh:', err);
  }
  return { checkIns: [], placeStatuses: {}, rides: [] };
}

function saveCommunityDb(db: CommunityDatabase): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = `${COMMUNITY_DB_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf-8');
    fs.renameSync(tmpPath, COMMUNITY_DB_PATH);
  } catch (err) {
    console.warn('Could not persist community DB:', err);
  }
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getServerMapsApiKey(): string {
  return (
    process.env.GOOGLE_MAPS_PLATFORM_KEY ||
    process.env.GOOGLE_MAPS_API_KEY ||
    process.env.VITE_GOOGLE_MAPS_API_KEY ||
    ''
  );
}

interface ExtractedWebSource {
  title: string;
  uri: string;
}

interface ExtractedMapSource {
  title: string;
  uri: string;
  placeId?: string;
  reviewSnippets?: string[];
}

function extractGroundingSources(response: GenerateContentResponse): {
  webSources: ExtractedWebSource[];
  mapSources: ExtractedMapSource[];
} {
  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
  const webMap = new Map<string, ExtractedWebSource>();
  const mapSourcesMap = new Map<string, ExtractedMapSource>();

  if (Array.isArray(chunks)) {
    for (const chunk of chunks) {
      const anyChunk = chunk as {
        web?: { uri?: string; title?: string };
        maps?: {
          uri?: string;
          title?: string;
          placeId?: string;
          placeAnswerSources?: {
            reviewSnippets?: Array<
              | string
              | {
                  reviewId?: string;
                  googleMapsUri?: string;
                  title?: string;
                  text?: string;
                }
            >;
          };
        };
      };

      if (anyChunk.web?.uri) {
        webMap.set(anyChunk.web.uri, {
          uri: anyChunk.web.uri,
          title: anyChunk.web.title || anyChunk.web.uri,
        });
      }

      if (anyChunk.maps?.uri) {
        const rawSnippets = anyChunk.maps.placeAnswerSources?.reviewSnippets;
        const snippets: string[] = [];
        if (Array.isArray(rawSnippets)) {
          for (const item of rawSnippets) {
            if (typeof item === 'string' && item.trim()) {
              snippets.push(item.trim());
            } else if (item && typeof item === 'object') {
              const textVal =
                (item as { text?: string; title?: string }).text ||
                (item as { title?: string }).title;
              if (typeof textVal === 'string' && textVal.trim()) {
                snippets.push(textVal.trim());
              }
            }
          }
        }

        mapSourcesMap.set(anyChunk.maps.uri, {
          uri: anyChunk.maps.uri,
          title: anyChunk.maps.title || 'View on Google Maps',
          placeId: anyChunk.maps.placeId,
          reviewSnippets: snippets.length > 0 ? snippets.slice(0, 3) : undefined,
        });
      }
    }
  }

  return {
    webSources: Array.from(webMap.values()),
    mapSources: Array.from(mapSourcesMap.values()),
  };
}

function shouldUseMapsInAutoMode(message: string): boolean {
  return /\b(near|nearby|around|closest|cafe|cafes|café|coffee|library|libraries|coworking|study spot|study spots|quiet place|quiet places|address|hours|open|directions|seating|downtown|map|where|spot|spots)\b/i.test(
    message
  );
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return {
      status: 500,
      message: 'Gemini API key is missing. Please verify your key in Settings > Secrets.',
    };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message: 'Gemini API access denied. Please check your API key in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Gemini rate limit reached. Please wait a moment and try again.',
    };
  }
  return {
    status: 500,
    message: raw || 'Failed to reach Gemini service.',
  };
}

function computeAggregateStatus(
  placeId: string,
  placeName: string | undefined,
  allCheckIns: CheckInRecord[],
  previousStatus: CommunityPlaceStatus | undefined,
  overrideNoiseLevel?: NoiseStatus
): CommunityPlaceStatus {
  const placeReports = allCheckIns.filter((c) => c.placeId === placeId);
  const latest = placeReports[0];
  const prevNoise =
    previousStatus?.noiseLevel ?? DEFAULT_BASE_NOISE[placeId]?.noise ?? undefined;

  // Weight recent reports within the past 90 minutes, prioritizing the newest live check-in
  const now = Date.now();
  const recent = placeReports.filter((r) => {
    const t = Date.parse(r.createdAt);
    return Number.isFinite(t) && now - t <= 90 * 60 * 1000;
  });

  let aggregatedNoise: NoiseStatus = overrideNoiseLevel ?? (latest?.noiseLevel || 'Quiet');
  if (!overrideNoiseLevel && recent.length >= 2) {
    const scoreMap: Record<string, number> = {
      'Very quiet': 1,
      Quiet: 2,
      Moderate: 3,
      Busy: 4,
    };
    let weightedSum = 0;
    let totalWeight = 0;
    recent.slice(0, 5).forEach((rep, idx) => {
      const weight = idx === 0 ? 2.2 : 1;
      weightedSum += (scoreMap[rep.noiseLevel] ?? 2) * weight;
      totalWeight += weight;
    });
    const avg = weightedSum / totalWeight;
    if (avg <= 1.55) aggregatedNoise = 'Very quiet';
    else if (avg <= 2.35) aggregatedNoise = 'Quiet';
    else if (avg <= 3.2) aggregatedNoise = 'Moderate';
    else aggregatedNoise = 'Busy';
  }

  const headline =
    aggregatedNoise === 'Very quiet'
      ? 'Very quiet right now'
      : aggregatedNoise === 'Quiet'
      ? 'Quiet right now'
      : aggregatedNoise === 'Moderate'
      ? 'Moderate right now'
      : 'Busy right now';

  const latestTags = latest?.tags ?? [];
  const detail =
    latestTags.length > 0
      ? latestTags.slice(0, 2).join(' · ')
      : aggregatedNoise === 'Very quiet' || aggregatedNoise === 'Quiet'
      ? 'Live community check-in confirms calm conditions'
      : aggregatedNoise === 'Moderate'
      ? 'Moderate ambient activity reported'
      : 'Higher crowd levels reported';

  let wifiQuality: 'Excellent' | 'Good' | 'Fair' | undefined = previousStatus?.wifiQuality;
  if (latestTags.includes('Strong Wi-Fi')) wifiQuality = 'Excellent';
  else if (latestTags.includes('Weak Wi-Fi')) wifiQuality = 'Fair';

  let outlets: string | undefined = previousStatus?.outlets;
  if (latestTags.includes('Outlets available')) outlets = 'Available';
  else if (latestTags.includes('Limited outlets')) outlets = 'Limited';

  return {
    placeId,
    placeName: placeName || previousStatus?.placeName || DEFAULT_BASE_NOISE[placeId]?.name,
    noiseLevel: aggregatedNoise,
    previousNoiseLevel: prevNoise,
    liveStatusHeadline: headline,
    liveStatusDetail: detail,
    updatedAt: latest?.createdAt || new Date().toISOString(),
    reportCount: placeReports.length,
    wifiQuality,
    outlets,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const communityDb = loadCommunityDb();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });
  const wsClients = new Set<WebSocket>();

  function broadcastWs(payload: Record<string, unknown>) {
    const encoded = JSON.stringify(payload);
    for (const client of wsClients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(encoded);
      }
    }
  }

  wss.on('connection', (socket) => {
    wsClients.add(socket);

    socket.send(
      JSON.stringify({
        type: 'init',
        checkIns: communityDb.checkIns.slice(0, 120),
        placeStatuses: communityDb.placeStatuses,
        activeClients: wsClients.size,
      })
    );

    broadcastWs({
      type: 'presence',
      activeClients: wsClients.size,
    });

    socket.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw)) as { type?: string };
        if (msg.type === 'ping') {
          socket.send(JSON.stringify({ type: 'pong', activeClients: wsClients.size }));
        }
      } catch {
        // Ignore malformed client frames
      }
    });

    socket.on('close', () => {
      wsClients.delete(socket);
      broadcastWs({
        type: 'presence',
        activeClients: wsClients.size,
      });
    });
  });

  // Live Community State Endpoints
  app.get('/api/community/state', (_req, res) => {
    res.json({
      checkIns: communityDb.checkIns.slice(0, 120),
      placeStatuses: communityDb.placeStatuses,
      activeClients: wsClients.size,
      serverTime: new Date().toISOString(),
    });
  });

  app.post('/api/community/checkins', (req, res) => {
    const body = req.body as {
      placeId?: string;
      placeName?: string;
      authorName?: string;
      noiseLevel?: 'Very quiet' | 'Moderate' | 'Busy';
      tags?: string[];
      note?: string;
    };

    const placeId = (body.placeId || '').trim();
    const noiseLevel = body.noiseLevel;
    if (
      !placeId ||
      (noiseLevel !== 'Very quiet' && noiseLevel !== 'Moderate' && noiseLevel !== 'Busy')
    ) {
      res.status(400).json({ error: 'Valid placeId and noiseLevel are required.' });
      return;
    }

    const tags = Array.isArray(body.tags)
      ? body.tags.filter((t): t is string => typeof t === 'string').slice(0, 10)
      : [];
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 400) : '';
    const authorName =
      typeof body.authorName === 'string' && body.authorName.trim()
        ? body.authorName.trim().slice(0, 48)
        : 'Alex Morgan';

    const checkIn: CheckInRecord = {
      id: `checkin-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      placeId,
      placeName: typeof body.placeName === 'string' ? body.placeName.trim() : undefined,
      authorName,
      noiseLevel,
      tags,
      note,
      createdAt: new Date().toISOString(),
    };

    const prevStatus = communityDb.placeStatuses[placeId];
    const prevNoise: NoiseStatus | undefined =
      prevStatus?.noiseLevel ?? DEFAULT_BASE_NOISE[placeId]?.noise;

    communityDb.checkIns = [checkIn, ...communityDb.checkIns].slice(0, 300);
    const updatedStatus = computeAggregateStatus(
      placeId,
      checkIn.placeName,
      communityDb.checkIns,
      prevStatus
    );
    communityDb.placeStatuses[placeId] = updatedStatus;
    saveCommunityDb(communityDb);

    let quietShiftAlert: QuietShiftBroadcast | undefined;
    if (
      prevNoise === 'Busy' &&
      (updatedStatus.noiseLevel === 'Quiet' || updatedStatus.noiseLevel === 'Very quiet')
    ) {
      quietShiftAlert = {
        placeId,
        placeName:
          updatedStatus.placeName ||
          checkIn.placeName ||
          DEFAULT_BASE_NOISE[placeId]?.name ||
          'Nearby focus spot',
        noiseLevel: updatedStatus.noiseLevel,
        detail: updatedStatus.liveStatusDetail,
        triggeredAt: new Date().toISOString(),
      };
    }

    broadcastWs({
      type: 'checkin:created',
      checkIn,
      placeStatus: updatedStatus,
      quietShiftAlert,
    });

    res.status(201).json({
      checkIn,
      placeStatus: updatedStatus,
      quietShiftAlert,
    });
  });

  // Community ride offers: members heading to a place offer a seat, and
  // others going the same way join by taking one. Stored in the same
  // community DB as check-ins (resets if the service restarts).
  app.get('/api/community/rides', (req, res) => {
    const placeId =
      typeof req.query.placeId === 'string' ? req.query.placeId.trim() : '';
    const cutoff = Date.now() - 30 * 60 * 1000;
    const rides = communityDb.rides
      .filter(
        (r) =>
          (!placeId || r.placeId === placeId) &&
          new Date(r.departsAt).getTime() >= cutoff
      )
      .sort(
        (a, b) =>
          new Date(a.departsAt).getTime() - new Date(b.departsAt).getTime()
      )
      .slice(0, 50);
    res.json({ rides });
  });

  app.post('/api/community/rides', (req, res) => {
    const body = req.body as {
      placeId?: string;
      placeName?: string;
      driverName?: string;
      departsAt?: string;
      seatsTotal?: number;
      pickupArea?: string;
      note?: string;
    };

    const placeId = (body.placeId || '').trim();
    const pickupArea =
      typeof body.pickupArea === 'string'
        ? body.pickupArea.trim().slice(0, 80)
        : '';
    const departsMs =
      typeof body.departsAt === 'string' ? Date.parse(body.departsAt) : NaN;
    const seatsTotal = Math.floor(Number(body.seatsTotal));
    if (
      !placeId ||
      !pickupArea ||
      !Number.isFinite(departsMs) ||
      departsMs < Date.now() - 60 * 1000 ||
      !Number.isInteger(seatsTotal) ||
      seatsTotal < 1 ||
      seatsTotal > 8
    ) {
      res.status(400).json({
        error:
          'Valid place, pickup area, future departure time, and 1–8 seats are required.',
      });
      return;
    }

    const driverName =
      typeof body.driverName === 'string' && body.driverName.trim()
        ? body.driverName.trim().slice(0, 48)
        : 'Alex Morgan';
    const note =
      typeof body.note === 'string' ? body.note.trim().slice(0, 200) : '';

    const ride: RideOfferRecord = {
      id: `ride-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      placeId,
      placeName:
        typeof body.placeName === 'string' ? body.placeName.trim() : undefined,
      driverName,
      departsAt: new Date(departsMs).toISOString(),
      seatsTotal,
      seatsTaken: 0,
      riders: [],
      pickupArea,
      note,
      createdAt: new Date().toISOString(),
    };

    communityDb.rides = [ride, ...communityDb.rides].slice(0, 200);
    saveCommunityDb(communityDb);
    broadcastWs({ type: 'ride:created', ride });
    res.status(201).json({ ride });
  });

  app.post('/api/community/rides/:id/join', (req, res) => {
    const ride = communityDb.rides.find((r) => r.id === req.params.id);
    if (!ride) {
      res.status(404).json({ error: 'Ride not found.' });
      return;
    }
    if (ride.seatsTaken >= ride.seatsTotal) {
      res.status(409).json({ error: 'This ride is full.' });
      return;
    }

    const body = req.body as { riderName?: string };
    const riderName =
      typeof body.riderName === 'string' && body.riderName.trim()
        ? body.riderName.trim().slice(0, 48)
        : 'Alex Morgan';

    ride.seatsTaken += 1;
    ride.riders = [...ride.riders, riderName].slice(0, ride.seatsTotal);
    saveCommunityDb(communityDb);
    broadcastWs({ type: 'ride:joined', ride });
    res.json({ ride });
  });

  app.post('/api/community/broadcast-shift', (req, res) => {
    const body = req.body as {
      placeId?: string;
      placeName?: string;
    };

    const placeId = (body.placeId || 'the-greenhouse').trim();
    const placeName =
      (body.placeName || '').trim() ||
      communityDb.placeStatuses[placeId]?.placeName ||
      DEFAULT_BASE_NOISE[placeId]?.name ||
      'The Greenhouse';

    const checkIn: CheckInRecord = {
      id: `checkin-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      placeId,
      placeName,
      authorName: 'Community Sensor',
      noiseLevel: 'Very quiet',
      tags: ['Plenty of seating', 'Strong Wi-Fi'],
      note: 'Crowd cleared out — plenty of quiet tables open right now.',
      createdAt: new Date().toISOString(),
    };

    const prevStatus = communityDb.placeStatuses[placeId];
    communityDb.checkIns = [checkIn, ...communityDb.checkIns].slice(0, 300);

    const updatedStatus: CommunityPlaceStatus = {
      placeId,
      placeName,
      noiseLevel: 'Quiet',
      previousNoiseLevel: 'Busy',
      liveStatusHeadline: 'Quiet right now',
      liveStatusDetail: 'Crowd just cleared — calm seating available',
      updatedAt: checkIn.createdAt,
      reportCount: (prevStatus?.reportCount ?? 0) + 1,
      wifiQuality: 'Excellent',
      outlets: prevStatus?.outlets || 'Available',
    };
    communityDb.placeStatuses[placeId] = updatedStatus;
    saveCommunityDb(communityDb);

    const quietShiftAlert: QuietShiftBroadcast = {
      placeId,
      placeName,
      noiseLevel: 'Quiet',
      detail: updatedStatus.liveStatusDetail,
      triggeredAt: new Date().toISOString(),
    };

    broadcastWs({
      type: 'checkin:created',
      checkIn,
      placeStatus: updatedStatus,
      quietShiftAlert,
    });

    res.status(201).json({
      checkIn,
      placeStatus: updatedStatus,
      quietShiftAlert,
    });
  });

  const placesSearchCache = new Map<
    string,
    {
      places: unknown[];
      resolvedLocation?: { lat: number; lng: number; label: string };
      cachedAt: number;
    }
  >();

  // Server-side Places API (New) proxy (/api/places & /api/places/nearby) — avoids browser CORS and client-side referrer blocks
  async function handlePlacesSearch(req: express.Request, res: express.Response) {
    const mapsKey = getServerMapsApiKey();
    if (!mapsKey) {
      res.status(503).json({
        error:
          'Google Maps API key is not configured on the server (set GOOGLE_MAPS_PLATFORM_KEY or GOOGLE_MAPS_API_KEY).',
        status: 'API_KEY_MISSING',
      });
      return;
    }

    try {
      const src =
        req.method === 'GET'
          ? (req.query as Record<string, unknown>)
          : (req.body as Record<string, unknown>);

      const rawLat = src.latitude ?? src.lat;
      const rawLng = src.longitude ?? src.lng;
      const parsedLat = typeof rawLat === 'number' ? rawLat : Number(rawLat);
      const parsedLng = typeof rawLng === 'number' ? rawLng : Number(rawLng);
      const hasExplicitCoords =
        Number.isFinite(parsedLat) &&
        Number.isFinite(parsedLng) &&
        !(parsedLat === 0 && parsedLng === 0);

      let lat = hasExplicitCoords ? parsedLat : DEFAULT_LOCATION.latitude;
      let lng = hasExplicitCoords ? parsedLng : DEFAULT_LOCATION.longitude;
      let resolvedLocation: { lat: number; lng: number; label: string } | undefined;

      const radius = Math.min(50000, Math.max(400, Number(src.radiusMeters || 3500)));
      const textQuery = typeof src.query === 'string' ? src.query.trim() : '';
      const locationQuery =
        typeof src.locationQuery === 'string' ? src.locationQuery.trim() : '';

      // If user supplied a city or ZIP code manually, resolve its coordinates first via Places Text Search
      if (locationQuery) {
        const resolveRes = await fetch('https://places.googleapis.com/v1/places:searchText', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': mapsKey,
            'X-Goog-FieldMask':
              'places.displayName,places.formattedAddress,places.shortFormattedAddress,places.location',
          },
          body: JSON.stringify({
            textQuery: locationQuery,
            maxResultCount: 1,
            languageCode: 'en',
          }),
        });

        const resolveJson = (await resolveRes.json()) as {
          places?: Array<{
            displayName?: { text?: string };
            formattedAddress?: string;
            shortFormattedAddress?: string;
            location?: { latitude?: number; longitude?: number };
          }>;
          error?: { message?: string; status?: string };
        };

        if (!resolveRes.ok) {
          const msg =
            resolveJson.error?.message ||
            `Google Places API failed to resolve "${locationQuery}" (${resolveRes.status}).`;
          const isQuota =
            resolveRes.status === 429 || resolveJson.error?.status === 'RESOURCE_EXHAUSTED';
          res.status(resolveRes.status).json({
            error: msg,
            status: resolveJson.error?.status || `HTTP_${resolveRes.status}`,
            quotaExceeded: isQuota,
          });
          return;
        }

        const firstResolved = resolveJson.places?.[0];
        if (
          firstResolved?.location &&
          typeof firstResolved.location.latitude === 'number' &&
          typeof firstResolved.location.longitude === 'number'
        ) {
          lat = firstResolved.location.latitude;
          lng = firstResolved.location.longitude;
          resolvedLocation = {
            lat,
            lng,
            label:
              firstResolved.shortFormattedAddress ||
              firstResolved.displayName?.text ||
              locationQuery,
          };
        } else {
          res.status(404).json({
            error: `Could not locate "${locationQuery}". Try another city name or ZIP code.`,
            status: 'LOCATION_NOT_FOUND',
          });
          return;
        }
      }

      const fieldMask = [
        'places.id',
        'places.displayName',
        'places.formattedAddress',
        'places.shortFormattedAddress',
        'places.location',
        'places.businessStatus',
        'places.rating',
        'places.userRatingCount',
        'places.regularOpeningHours',
        'places.currentOpeningHours',
        'places.priceLevel',
        'places.primaryType',
        'places.primaryTypeDisplayName',
        'places.googleMapsUri',
        'places.nationalPhoneNumber',
        'places.editorialSummary',
        'places.reviews',
        'places.photos',
      ].join(',');

      const effectiveTextQuery = textQuery
        ? locationQuery
          ? `${textQuery} study cafe library coworking in ${locationQuery}`
          : textQuery
        : '';

      const endpoint = effectiveTextQuery
        ? 'https://places.googleapis.com/v1/places:searchText'
        : 'https://places.googleapis.com/v1/places:searchNearby';

      const payload = effectiveTextQuery
        ? {
            textQuery: effectiveTextQuery,
            locationBias: {
              circle: {
                center: { latitude: lat, longitude: lng },
                radius,
              },
            },
            maxResultCount: 20,
            languageCode: 'en',
          }
        : {
            includedPrimaryTypes: ['cafe', 'coffee_shop', 'tea_house', 'library', 'book_store'],
            maxResultCount: 20,
            rankPreference: 'DISTANCE',
            locationRestriction: {
              circle: {
                center: { latitude: lat, longitude: lng },
                radius,
              },
            },
            languageCode: 'en',
          };

      const searchCacheKey = `${endpoint}:${lat.toFixed(3)},${lng.toFixed(3)}:${radius}:${effectiveTextQuery.toLowerCase()}`;
      const cachedSearch = placesSearchCache.get(searchCacheKey);
      if (cachedSearch && Date.now() - cachedSearch.cachedAt < 5 * 60 * 1000) {
        res.json({
          places: cachedSearch.places,
          resolvedLocation: cachedSearch.resolvedLocation ?? resolvedLocation,
        });
        return;
      }

      let upstream = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': mapsKey,
          'X-Goog-FieldMask': fieldMask,
        },
        body: JSON.stringify(payload),
      });

      if (upstream.status === 503) {
        await new Promise((r) => setTimeout(r, 500));
        upstream = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': mapsKey,
            'X-Goog-FieldMask': fieldMask,
          },
          body: JSON.stringify(payload),
        });
      }

      const json = (await upstream.json()) as {
        places?: Array<{
          displayName?: { text?: string };
          primaryType?: string;
          businessStatus?: string;
          userRatingCount?: number;
          regularOpeningHours?: unknown;
          currentOpeningHours?: unknown;
          editorialSummary?: { text?: string };
        }>;
        error?: { message?: string; status?: string };
      };

      if (!upstream.ok) {
        const isQuota =
          upstream.status === 429 || json.error?.status === 'RESOURCE_EXHAUSTED';
        res.status(upstream.status).json({
          error:
            json.error?.message ||
            `Google Places API request failed (${upstream.status}).`,
          status: json.error?.status || `HTTP_${upstream.status}`,
          quotaExceeded: isQuota,
        });
        return;
      }

      const workablePlaces = (json.places ?? []).filter((p) => {
        if (p.businessStatus === 'CLOSED_PERMANENTLY') return false;
        const name = (p.displayName?.text || '').trim();
        const summary = (p.editorialSummary?.text || '').trim();
        if (
          /\b(little\s+free\s+library|free\s+little\s+library|(little|tiny|mini|neighborhood)\s+(book\s+)?library|free\s+book\s+(box|exchange|stand)|book\s*(box|drop|exchange|swap|return)|lfl\s*#|library\s+box|book\s+sharing|vending\s+machine|book\s*kiosk)\b/i.test(
            name
          )
        ) {
          return false;
        }
        if (
          /\b(little free library|book[\s-]sharing box|outdoor book box|take a book|leave a book)\b/i.test(
            summary
          )
        ) {
          return false;
        }
        // Exclude unstaffed outdoor residential book boxes miscategorized as 'library'
        if (
          p.primaryType === 'library' &&
          !p.currentOpeningHours &&
          !p.regularOpeningHours &&
          (p.userRatingCount ?? 0) < 5 &&
          !/\b(public|branch|university|college|campus|civic|municipal|county|memorial|reading\s+room|archive|center)\b/i.test(
            name
          )
        ) {
          return false;
        }
        return true;
      });

      if (placesSearchCache.size >= 40) {
        const oldestKey = placesSearchCache.keys().next().value;
        if (oldestKey) placesSearchCache.delete(oldestKey);
      }
      placesSearchCache.set(searchCacheKey, {
        places: workablePlaces,
        resolvedLocation,
        cachedAt: Date.now(),
      });

      res.json({
        places: workablePlaces,
        resolvedLocation,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to query nearby places.',
        status: 'INTERNAL_ERROR',
      });
    }
  }

  app.get('/api/places', (req, res) => void handlePlacesSearch(req, res));
  app.post('/api/places', (req, res) => void handlePlacesSearch(req, res));
  app.post('/api/places/nearby', (req, res) => void handlePlacesSearch(req, res));

  const placePhotoCache = new Map<
    string,
    { contentType: string; buf: Buffer; cachedAt: number }
  >();
  const placePhotoInFlight = new Map<
    string,
    Promise<{ ok: true; contentType: string; buf: Buffer } | { ok: false; status: number }>
  >();

  // Throttle outbound Google image fetches to prevent burst 429 rate limits
  let activePhotoFetches = 0;
  const photoFetchWaiters: Array<() => void> = [];
  async function withPhotoSlot<T>(task: () => Promise<T>): Promise<T> {
    if (activePhotoFetches >= 4) {
      await new Promise<void>((resolve) => photoFetchWaiters.push(resolve));
    }
    activePhotoFetches += 1;
    try {
      return await task();
    } finally {
      activePhotoFetches -= 1;
      const next = photoFetchWaiters.shift();
      if (next) next();
    }
  }

  async function fetchImageWithRetry(
    url: string,
    headers?: Record<string, string>
  ): Promise<{ ok: true; contentType: string; buf: Buffer } | { ok: false; status: number }> {
    const delays = [0, 450, 1000];
    let lastStatus = 500;
    for (let attempt = 0; attempt < delays.length; attempt++) {
      if (delays[attempt] > 0) {
        await new Promise((r) => setTimeout(r, delays[attempt]));
      }
      const upstream = await withPhotoSlot(() => fetch(url, headers ? { headers } : undefined));
      if (upstream.ok) {
        const contentType = upstream.headers.get('content-type') || 'image/jpeg';
        const buf = Buffer.from(await upstream.arrayBuffer());
        return { ok: true, contentType, buf };
      }
      lastStatus = upstream.status;
      if (upstream.status !== 429 && upstream.status !== 503) {
        return { ok: false, status: upstream.status };
      }
    }
    return { ok: false, status: lastStatus };
  }

  // Server-side Places API (New) Photo Media proxy (avoids exposing API key in image URLs)
  app.get('/api/places/photo', async (req, res) => {
    const mapsKey = getServerMapsApiKey();
    const photoName = typeof req.query.name === 'string' ? req.query.name.trim() : '';
    if (!mapsKey || !/^places\/[^/]+\/photos\/[^/]+$/.test(photoName)) {
      res.status(400).end();
      return;
    }

    const cacheKey = `photo:${photoName}`;
    const cached = placePhotoCache.get(cacheKey);
    if (cached && Date.now() - cached.cachedAt < 6 * 60 * 60 * 1000) {
      res.setHeader('Content-Type', cached.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(cached.buf);
      return;
    }

    try {
      let pending = placePhotoInFlight.get(cacheKey);
      if (!pending) {
        pending = fetchImageWithRetry(
          `https://places.googleapis.com/v1/${photoName}/media?maxWidthPx=900`,
          { 'X-Goog-Api-Key': mapsKey }
        ).finally(() => {
          placePhotoInFlight.delete(cacheKey);
        });
        placePhotoInFlight.set(cacheKey, pending);
      }

      const result = await pending;
      if (!result.ok) {
        res.status(result.status).end();
        return;
      }

      if (placePhotoCache.size >= 200) {
        const oldestKey = placePhotoCache.keys().next().value;
        if (oldestKey) placePhotoCache.delete(oldestKey);
      }
      placePhotoCache.set(cacheKey, {
        contentType: result.contentType,
        buf: result.buf,
        cachedAt: Date.now(),
      });

      res.setHeader('Content-Type', result.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(result.buf);
    } catch {
      res.status(500).end();
    }
  });

  // Server-side Street View Static proxy for establishments without Places photos
  app.get('/api/places/streetview', async (req, res) => {
    const mapsKey = getServerMapsApiKey();
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!mapsKey || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      res.status(400).end();
      return;
    }

    const cacheKey = `sv:${lat.toFixed(5)},${lng.toFixed(5)}`;
    const cached = placePhotoCache.get(cacheKey);
    if (cached && Date.now() - cached.cachedAt < 6 * 60 * 60 * 1000) {
      res.setHeader('Content-Type', cached.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(cached.buf);
      return;
    }

    try {
      let pending = placePhotoInFlight.get(cacheKey);
      if (!pending) {
        const svUrl =
          `https://maps.googleapis.com/maps/api/streetview?size=900x600` +
          `&location=${encodeURIComponent(`${lat},${lng}`)}` +
          `&source=outdoor&return_error_code=true&key=${encodeURIComponent(mapsKey)}`;
        pending = fetchImageWithRetry(svUrl).finally(() => {
          placePhotoInFlight.delete(cacheKey);
        });
        placePhotoInFlight.set(cacheKey, pending);
      }

      const result = await pending;
      if (!result.ok) {
        res.status(result.status).end();
        return;
      }

      if (placePhotoCache.size >= 200) {
        const oldestKey = placePhotoCache.keys().next().value;
        if (oldestKey) placePhotoCache.delete(oldestKey);
      }
      placePhotoCache.set(cacheKey, {
        contentType: result.contentType,
        buf: result.buf,
        cachedAt: Date.now(),
      });

      res.setHeader('Content-Type', result.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(result.buf);
    } catch {
      res.status(500).end();
    }
  });

  // Server-side Routes API v2 proxy (TRAFFIC_AWARE)
  app.post('/api/routes/compute', async (req, res) => {
    const mapsKey = getServerMapsApiKey();
    if (!mapsKey) {
      res.status(501).json({ error: 'Server-side Google Maps API key is not configured.' });
      return;
    }

    try {
      const body = req.body as {
        origin?: { lat: number; lng: number };
        destination?: { lat: number; lng: number };
        travelMode?: 'DRIVE' | 'WALK';
      };

      if (
        !body.origin ||
        !body.destination ||
        typeof body.origin.lat !== 'number' ||
        typeof body.origin.lng !== 'number' ||
        typeof body.destination.lat !== 'number' ||
        typeof body.destination.lng !== 'number'
      ) {
        res.status(400).json({ error: 'Valid origin and destination coordinates are required.' });
        return;
      }

      const travelMode = body.travelMode === 'WALK' ? 'WALK' : 'DRIVE';
      const requestPayload: Record<string, unknown> = {
        origin: {
          location: {
            latLng: { latitude: body.origin.lat, longitude: body.origin.lng },
          },
        },
        destination: {
          location: {
            latLng: { latitude: body.destination.lat, longitude: body.destination.lng },
          },
        },
        travelMode,
        languageCode: 'en-US',
        units: 'IMPERIAL',
      };

      if (travelMode === 'DRIVE') {
        requestPayload.routingPreference = 'TRAFFIC_AWARE';
      }

      const upstream = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': mapsKey,
          'X-Goog-FieldMask':
            'routes.duration,routes.staticDuration,routes.distanceMeters,routes.polyline.encodedPolyline,routes.legs.steps.navigationInstruction,routes.legs.steps.distanceMeters,routes.legs.steps.staticDuration',
        },
        body: JSON.stringify(requestPayload),
      });

      const json = (await upstream.json()) as {
        routes?: unknown[];
        error?: { message?: string; status?: string };
      };

      if (!upstream.ok) {
        res.status(upstream.status).json({
          error: json.error?.message || 'Google Routes API request failed.',
          status: json.error?.status,
        });
        return;
      }

      res.json({ routes: json.routes ?? [] });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to compute route.',
      });
    }
  });

  app.post('/api/chat', async (req, res) => {
    try {
      const body = req.body as {
        messages?: Array<{ role: 'user' | 'model'; text: string }>;
        groundingMode?: 'auto' | 'maps' | 'search' | 'fast';
        location?: { latitude: number; longitude: number };
        preferences?: string[];
        savedPlaceNames?: string[];
        selectedPlaceName?: string;
      };

      const messages = Array.isArray(body.messages) ? body.messages : [];
      const latestMessage = messages[messages.length - 1];
      if (!latestMessage || latestMessage.role !== 'user' || !latestMessage.text.trim()) {
        res.status(400).json({ error: 'A user message is required.' });
        return;
      }

      const groundingMode = body.groundingMode || 'auto';
      const coords =
        body.location &&
        typeof body.location.latitude === 'number' &&
        typeof body.location.longitude === 'number'
          ? body.location
          : DEFAULT_LOCATION;

      let modelUsed = 'gemini-4-hydrogen';
      let toolUsed: 'googleMaps' | 'googleSearch' | 'none' = 'googleSearch';

      if (groundingMode === 'fast') {
        modelUsed = 'gemini-3.1-flash-lite';
        toolUsed = 'none';
      } else if (groundingMode === 'maps') {
        modelUsed = 'gemini-4-hydrogen';
        toolUsed = 'googleMaps';
      } else if (groundingMode === 'search') {
        modelUsed = 'gemini-4-hydrogen';
        toolUsed = 'googleSearch';
      } else {
        modelUsed = 'gemini-4-hydrogen';
        toolUsed = shouldUseMapsInAutoMode(latestMessage.text)
          ? 'googleMaps'
          : 'googleSearch';
      }

      const prefsContext =
        Array.isArray(body.preferences) && body.preferences.length > 0
          ? `User focus preferences: ${body.preferences.join(', ')}.`
          : '';
      const savedContext =
        Array.isArray(body.savedPlaceNames) && body.savedPlaceNames.length > 0
          ? `User saved focus spots: ${body.savedPlaceNames.join(', ')}.`
          : '';
      const selectedContext = body.selectedPlaceName
        ? `Currently selected spot in QuietSpace: ${body.selectedPlaceName}.`
        : '';

      const systemInstruction = [
        'You are the QuietSpace Focus Concierge — a calm, concise, and practical local workspace advisor helping students, remote workers, freelancers, and creatives find quiet places to study, work, read, or think.',
        'Keep answers structured, scannable, and under 220 words unless the user asks for a deeper breakdown. Format lists cleanly in Markdown.',
        'When using Google Maps or Google Search grounding, prioritize verified, up-to-date place details, hours, neighborhoods, and current local conditions.',
        prefsContext,
        savedContext,
        selectedContext,
      ]
        .filter(Boolean)
        .join(' ');

      const history = messages.slice(0, -1).map((m) => ({
        role: m.role,
        parts: [{ text: m.text }],
      }));

      const config: {
        systemInstruction: string;
        tools?: Array<{ googleMaps: Record<string, never> } | { googleSearch: Record<string, never> }>;
        toolConfig?: { retrievalConfig: { latLng: { latitude: number; longitude: number } } };
      } = {
        systemInstruction,
      };

      if (toolUsed === 'googleMaps') {
        config.tools = [{ googleMaps: {} }];
        config.toolConfig = {
          retrievalConfig: {
            latLng: {
              latitude: coords.latitude,
              longitude: coords.longitude,
            },
          },
        };
      } else if (toolUsed === 'googleSearch') {
        config.tools = [{ googleSearch: {} }];
      }

      const ai = getAiClient();
      const chat = ai.chats.create({
        model: modelUsed,
        history,
        config,
      });

      const response = await chat.sendMessage({
        message: latestMessage.text.trim(),
      });

      const { webSources, mapSources } = extractGroundingSources(response);

      res.json({
        text: response.text ?? 'I could not generate a response right now. Please try again.',
        modelUsed,
        toolUsed,
        webSources,
        mapSources,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/place-briefing', async (req, res) => {
    try {
      const body = req.body as {
        mode?: 'search' | 'maps';
        query?: string;
        placeName?: string;
        neighborhood?: string;
        location?: { latitude: number; longitude: number };
      };

      const mode = body.mode === 'maps' ? 'maps' : 'search';
      const query = (body.query || '').trim();
      if (!query) {
        res.status(400).json({ error: 'A query string is required.' });
        return;
      }

      const coords =
        body.location &&
        typeof body.location.latitude === 'number' &&
        typeof body.location.longitude === 'number'
          ? body.location
          : DEFAULT_LOCATION;

      const ai = getAiClient();
      const config: {
        systemInstruction: string;
        tools: Array<{ googleMaps: Record<string, never> } | { googleSearch: Record<string, never> }>;
        toolConfig?: { retrievalConfig: { latLng: { latitude: number; longitude: number } } };
      } = {
        systemInstruction:
          'You are QuietSpace Live Grounding. Provide concise, accurate, current real-world context about study and workspaces, hours, neighborhood activity, or nearby quiet alternatives in clean bullet points under 160 words.',
        tools: mode === 'maps' ? [{ googleMaps: {} }] : [{ googleSearch: {} }],
      };

      if (mode === 'maps') {
        config.toolConfig = {
          retrievalConfig: {
            latLng: {
              latitude: coords.latitude,
              longitude: coords.longitude,
            },
          },
        };
      }

      const prompt =
        mode === 'maps'
          ? `${query}${body.neighborhood ? ` near ${body.neighborhood}` : ''}. Highlight quiet atmosphere, seating, Wi-Fi/outlets if known, and why each spot fits focused work.`
          : `${query}${body.placeName ? ` regarding ${body.placeName}` : ''}${body.neighborhood ? ` (${body.neighborhood})` : ''}. Share current opening hours, recent community/web notes, or local events that could affect noise nearby.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config,
      });

      const { webSources, mapSources } = extractGroundingSources(response);

      res.json({
        text: response.text ?? 'No live updates found for this query.',
        modelUsed: 'gemini-4-hydrogen',
        toolUsed: mode === 'maps' ? 'googleMaps' : 'googleSearch',
        webSources,
        mapSources,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`QuietSpace server + WebSocket listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start QuietSpace server:', err);
  process.exit(1);
});
