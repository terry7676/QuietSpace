import type { useMapsLibrary } from '@vis.gl/react-google-maps';
import { LiveRouteSummary, RouteStepSummary, UserLocation } from '../types';

export interface MapPolylineLike {
  setOptions: (options: {
    strokeColor?: string;
    strokeOpacity?: number;
    strokeWeight?: number;
  }) => void;
  setMap: (map: unknown) => void;
}

function parseDurationSeconds(raw: unknown): number {
  if (typeof raw === 'number') {
    return raw > 10000 ? Math.round(raw / 1000) : Math.round(raw);
  }
  if (typeof raw === 'string') {
    const match = raw.match(/([\d.]+)s/);
    if (match) return Math.round(parseFloat(match[1]));
  }
  return 0;
}

function formatDistanceText(meters: number): string {
  const miles = meters / 1609.34;
  if (miles < 0.2) {
    return `${Math.round(meters * 3.28084)} ft`;
  }
  return `${miles.toFixed(1)} mi`;
}

function formatDurationText(seconds: number): string {
  const mins = Math.max(1, Math.round(seconds / 60));
  return `${mins} min`;
}

function classifyTraffic(
  durationSeconds: number,
  staticDurationSeconds?: number
): 'Light traffic' | 'Moderate traffic' | 'Heavy traffic' {
  if (!staticDurationSeconds || staticDurationSeconds <= 0) {
    return 'Light traffic';
  }
  const ratio = durationSeconds / staticDurationSeconds;
  if (ratio >= 1.32) return 'Heavy traffic';
  if (ratio >= 1.12) return 'Moderate traffic';
  return 'Light traffic';
}

export interface ComputedRouteWithPolyline {
  summary: LiveRouteSummary;
  nativeRoute?: {
    createPolylines?: () => MapPolylineLike[];
    viewport?: unknown;
  };
}

export async function computeLiveRoute(options: {
  routesLib: ReturnType<typeof useMapsLibrary<'routes'>>;
  origin: UserLocation;
  destination: { lat: number; lng: number };
  placeId: string;
  travelMode: 'DRIVING' | 'WALKING';
}): Promise<ComputedRouteWithPolyline> {
  const { routesLib, origin, destination, placeId, travelMode } = options;

  // Primary: Official Maps JS SDK Route.computeRoutes (bypasses browser CORS cleanly)
  if (routesLib?.Route) {
    try {
      const computeFn = (
        routesLib.Route as unknown as {
          computeRoutes?: (req: Record<string, unknown>) => Promise<{ routes?: unknown[] }>;
        }
      ).computeRoutes;

      if (typeof computeFn === 'function') {
        const request: Record<string, unknown> = {
          origin: { lat: origin.lat, lng: origin.lng },
          destination: { lat: destination.lat, lng: destination.lng },
          travelMode,
          fields: [
            'path',
            'distanceMeters',
            'durationMillis',
            'staticDurationMillis',
            'viewport',
            'legs',
          ],
        };

        if (travelMode === 'DRIVING') {
          request.routingPreference =
            routesLib.RoutingPreference?.TRAFFIC_AWARE ?? 'TRAFFIC_AWARE';
        }

        const result = await computeFn(request);
        const primary = result.routes?.[0] as
          | {
              distanceMeters?: number;
              durationMillis?: number;
              staticDurationMillis?: number;
              viewport?: unknown;
              createPolylines?: () => MapPolylineLike[];
              legs?: Array<{
                steps?: Array<{
                  instructions?: string;
                  distanceMeters?: number;
                  staticDurationMillis?: number;
                }>;
              }>;
            }
          | undefined;

        if (primary) {
          const durationSeconds = Math.max(
            60,
            Math.round((primary.durationMillis ?? 0) / 1000)
          );
          const staticDurationSeconds = primary.staticDurationMillis
            ? Math.max(60, Math.round(primary.staticDurationMillis / 1000))
            : undefined;
          const distanceMeters = primary.distanceMeters ?? 800;

          const rawSteps = primary.legs?.[0]?.steps ?? [];
          const steps: RouteStepSummary[] = rawSteps
            .filter((s) => Boolean(s.instructions))
            .slice(0, 8)
            .map((s) => ({
              instruction: String(s.instructions || ''),
              distanceText: formatDistanceText(s.distanceMeters ?? 0),
              durationText: formatDurationText(
                Math.round((s.staticDurationMillis ?? 60000) / 1000)
              ),
            }));

          return {
            summary: {
              placeId,
              travelMode,
              distanceMeters,
              durationSeconds,
              staticDurationSeconds,
              trafficCondition: classifyTraffic(durationSeconds, staticDurationSeconds),
              steps,
              source: 'routes-api',
            },
            nativeRoute: primary,
          };
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('OVER_QUERY_LIMIT') ||
        msg.includes('429')
      ) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
    }
  }

  // Fallback: Server-side Routes API v2 proxy
  const res = await fetch('/api/routes/compute', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      origin: { lat: origin.lat, lng: origin.lng },
      destination,
      travelMode: travelMode === 'WALKING' ? 'WALK' : 'DRIVE',
    }),
  });

  if (res.status === 429) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }

  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || 'Routes API unavailable.');
  }

  const data = (await res.json()) as {
    routes?: Array<{
      duration?: string;
      staticDuration?: string;
      distanceMeters?: number;
      polyline?: { encodedPolyline?: string };
      legs?: Array<{
        steps?: Array<{
          navigationInstruction?: { instructions?: string };
          distanceMeters?: number;
          staticDuration?: string;
        }>;
      }>;
    }>;
  };

  const primary = data.routes?.[0];
  if (!primary) {
    throw new Error('No route returned for this destination.');
  }

  const durationSeconds = Math.max(60, parseDurationSeconds(primary.duration));
  const staticDurationSeconds = primary.staticDuration
    ? Math.max(60, parseDurationSeconds(primary.staticDuration))
    : undefined;
  const distanceMeters = primary.distanceMeters ?? 800;

  const steps: RouteStepSummary[] = (primary.legs?.[0]?.steps ?? [])
    .filter((s) => Boolean(s.navigationInstruction?.instructions))
    .slice(0, 8)
    .map((s) => ({
      instruction: String(s.navigationInstruction?.instructions || ''),
      distanceText: formatDistanceText(s.distanceMeters ?? 0),
      durationText: formatDurationText(parseDurationSeconds(s.staticDuration) || 60),
    }));

  return {
    summary: {
      placeId,
      travelMode,
      distanceMeters,
      durationSeconds,
      staticDurationSeconds,
      trafficCondition: classifyTraffic(durationSeconds, staticDurationSeconds),
      steps,
      encodedPolyline: primary.polyline?.encodedPolyline,
      source: 'routes-api',
    },
  };
}
