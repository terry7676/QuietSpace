import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APILoadingStatus,
  AdvancedMarker,
  Map as GoogleMap,
  MapCameraChangedEvent,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  ArrowRight,
  Car,
  Clock,
  Crosshair,
  Footprints,
  Globe,
  Map as MapIcon,
  MapPin,
  Minus,
  Mountain,
  Plus,
  Route as RouteIcon,
  Wifi,
  Zap,
} from 'lucide-react';
import { AMBIENT_MAP_PINS } from '../data/places';
import { computeLiveRoute, MapPolylineLike } from '../services/routesLive';
import { LiveRouteSummary, Place, UserLocation } from '../types';
import { getNoiseMeta, isKnownOpen } from '../utils/noise';

type MapStyleId = 'roadmap' | 'satellite' | 'terrain';

const MAP_STYLE_OPTIONS: {
  id: MapStyleId;
  label: 'Standard' | 'Satellite' | 'Terrain';
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'roadmap', label: 'Standard', icon: MapIcon },
  { id: 'satellite', label: 'Satellite', icon: Globe },
  { id: 'terrain', label: 'Terrain', icon: Mountain },
];

interface MapViewProps {
  places: Place[];
  selectedPlaceId: string;
  userLocation: UserLocation;
  hasMapsProvider: boolean;
  placesError?: string | null;
  openNowOnly: boolean;
  onToggleOpenNow: () => void;
  onSelectPin: (placeId: string) => void;
  onViewDetails: (placeId: string) => void;
  onGetRide: (placeId: string) => void;
}

type LatLngLiteral = {
  lat: number;
  lng: number;
};

const DEFAULT_ZOOM = 14.5;
const SELECTED_PIN_ZOOM = 15.8;
const MIN_ZOOM = 12;
const MAX_ZOOM = 19;

function coordsToLatLng(
  coords: { x: number; y: number },
  origin: LatLngLiteral
): LatLngLiteral {
  const latOffset = (50 - coords.y) * 0.00038;
  const lngOffset = (coords.x - 50) * 0.00048;
  return {
    lat: origin.lat + latOffset,
    lng: origin.lng + lngOffset,
  };
}

function getPlaceLatLng(place: Place, origin: LatLngLiteral): LatLngLiteral {
  if (typeof place.lat === 'number' && typeof place.lng === 'number') {
    return { lat: place.lat, lng: place.lng };
  }
  return coordsToLatLng(place.mapCoords, origin);
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function getFallbackTrafficEstimate(place: Place): {
  driveMinutes: number;
  conditionLabel: 'Light traffic' | 'Moderate traffic' | 'Heavy traffic';
  badgeTextClass: string;
} {
  const hour = new Date().getHours();
  const isPeakHour = (hour >= 7 && hour <= 9) || (hour >= 16 && hour <= 19);
  const baseMinutes = Math.max(3, Math.round(place.distanceMiles * 4.5 + 2));

  const congestionFactor =
    place.noiseLevel === 'Busy'
      ? isPeakHour
        ? 1.75
        : 1.4
      : place.noiseLevel === 'Moderate'
      ? isPeakHour
        ? 1.45
        : 1.2
      : isPeakHour
      ? 1.25
      : 1.0;

  const driveMinutes = Math.max(3, Math.round(baseMinutes * congestionFactor));

  if (congestionFactor >= 1.5) {
    return {
      driveMinutes,
      conditionLabel: 'Heavy traffic',
      badgeTextClass: 'text-[#FF5C64]',
    };
  }
  if (congestionFactor >= 1.25) {
    return {
      driveMinutes,
      conditionLabel: 'Moderate traffic',
      badgeTextClass: 'text-[#FFB547]',
    };
  }
  return {
    driveMinutes,
    conditionLabel: 'Light traffic',
    badgeTextClass: 'text-[#31D6C1]',
  };
}

interface GoogleMapCanvasProps {
  places: Place[];
  selectedPlace?: Place;
  userLocation: UserLocation;
  mapTypeId: MapStyleId;
  showTraffic: boolean;
  showRouteLine: boolean;
  openNowOnly: boolean;
  onRouteComputed: (summary: LiveRouteSummary | null) => void;
  onZoomDisplayChange: (zoom: number) => void;
  onSelectPin: (placeId: string) => void;
  onFallbackRequired: () => void;
  controlsRef: React.MutableRefObject<{
    zoomIn: () => void;
    zoomOut: () => void;
    recenter: () => void;
  } | null>;
}

const GoogleMapCanvas: React.FC<GoogleMapCanvasProps> = ({
  places,
  selectedPlace,
  userLocation,
  mapTypeId,
  showTraffic,
  showRouteLine,
  openNowOnly,
  onRouteComputed,
  onZoomDisplayChange,
  onSelectPin,
  onFallbackRequired,
  controlsRef,
}) => {
  const map = useMap();
  const mapsLibrary = useMapsLibrary('maps');
  const routesLibrary = useMapsLibrary('routes');
  const loadingStatus = useApiLoadingStatus();
  const animFrameRef = useRef<number | null>(null);
  const lastFocusedPlaceIdRef = useRef<string | null>(null);
  const trafficLayerRef = useRef<{ setMap: (targetMap: typeof map) => void } | null>(null);
  const routePolylinesRef = useRef<MapPolylineLike[]>([]);

  const baseCenter = useMemo(
    () => ({ lat: userLocation.lat, lng: userLocation.lng }),
    [userLocation.lat, userLocation.lng]
  );

  useEffect(() => {
    if (map) {
      map.setMapTypeId(mapTypeId);
    }
  }, [map, mapTypeId]);

  useEffect(() => {
    if (!map || !mapsLibrary) return;
    const layer = trafficLayerRef.current ?? new mapsLibrary.TrafficLayer();
    trafficLayerRef.current = layer;
    layer.setMap(showTraffic ? map : null);
  }, [map, mapsLibrary, showTraffic]);

  useEffect(() => {
    return () => {
      trafficLayerRef.current?.setMap(null);
      routePolylinesRef.current.forEach((p) => p.setMap(null));
      routePolylinesRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (
      loadingStatus === APILoadingStatus.FAILED ||
      loadingStatus === APILoadingStatus.AUTH_FAILURE
    ) {
      onFallbackRequired();
    }
  }, [loadingStatus, onFallbackRequired]);

  const cancelAnimation = useCallback(() => {
    if (animFrameRef.current !== null) {
      window.cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
  }, []);

  useEffect(() => cancelAnimation, [cancelAnimation]);

  const animateCameraTo = useCallback(
    (targetCenter: LatLngLiteral, targetZoom: number, durationMs = 560) => {
      if (!map) return;
      cancelAnimation();

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      const currentCenterObj = map.getCenter();
      const startLat = currentCenterObj ? currentCenterObj.lat() : baseCenter.lat;
      const startLng = currentCenterObj ? currentCenterObj.lng() : baseCenter.lng;
      const startZoom = map.getZoom() ?? DEFAULT_ZOOM;

      if (prefersReducedMotion || durationMs <= 0) {
        map.moveCamera({ center: targetCenter, zoom: targetZoom });
        onZoomDisplayChange(targetZoom);
        return;
      }

      const startTime = performance.now();

      const step = (now: number) => {
        const elapsed = now - startTime;
        const progress = Math.min(1, elapsed / durationMs);
        const eased = easeOutCubic(progress);

        const nextLat = startLat + (targetCenter.lat - startLat) * eased;
        const nextLng = startLng + (targetCenter.lng - startLng) * eased;
        const nextZoom = startZoom + (targetZoom - startZoom) * eased;

        map.moveCamera({
          center: { lat: nextLat, lng: nextLng },
          zoom: nextZoom,
        });
        onZoomDisplayChange(nextZoom);

        if (progress < 1) {
          animFrameRef.current = window.requestAnimationFrame(step);
        } else {
          animFrameRef.current = null;
        }
      };

      animFrameRef.current = window.requestAnimationFrame(step);
    },
    [map, baseCenter, cancelAnimation, onZoomDisplayChange]
  );

  // Recenter smoothly when GPS location updates
  useEffect(() => {
    if (!map) return;
    animateCameraTo(baseCenter, DEFAULT_ZOOM, 450);
  }, [map, baseCenter, animateCameraTo]);

  // Compute live Routes API traffic-aware route & optional polyline whenever selectedPlace changes
  useEffect(() => {
    let cancelled = false;
    routePolylinesRef.current.forEach((p) => p.setMap(null));
    routePolylinesRef.current = [];

    if (!selectedPlace || (!routesLibrary && !showRouteLine)) {
      onRouteComputed(null);
      return;
    }

    const dest = getPlaceLatLng(selectedPlace, baseCenter);

    computeLiveRoute({
      routesLib: routesLibrary,
      origin: userLocation,
      destination: dest,
      placeId: selectedPlace.id,
      travelMode: 'DRIVING',
    })
      .then((res) => {
        if (cancelled) return;
        onRouteComputed(res.summary);

        if (showRouteLine && map && res.nativeRoute?.createPolylines) {
          const lines = res.nativeRoute.createPolylines();
          lines.forEach((poly) => {
            poly.setOptions({
              strokeColor: '#49B8FF',
              strokeOpacity: 0.92,
              strokeWeight: 5,
            });
            poly.setMap(map);
          });
          routePolylinesRef.current = lines;

          if (res.nativeRoute.viewport) {
            map.fitBounds(res.nativeRoute.viewport as Parameters<typeof map.fitBounds>[0], 80);
          }
        }
      })
      .catch(() => {
        if (!cancelled) {
          onRouteComputed(null);
        }
      });

    return () => {
      cancelled = true;
      routePolylinesRef.current.forEach((p) => p.setMap(null));
      routePolylinesRef.current = [];
    };
  }, [selectedPlace, userLocation, baseCenter, routesLibrary, showRouteLine, map, onRouteComputed]);

  const focusPlaceSmoothly = useCallback(
    (place: Place) => {
      if (!map) return;
      const targetPos = getPlaceLatLng(place, baseCenter);
      const currentZoom = map.getZoom() ?? DEFAULT_ZOOM;
      const targetZoom = Math.max(currentZoom, SELECTED_PIN_ZOOM);
      lastFocusedPlaceIdRef.current = place.id;
      animateCameraTo(targetPos, targetZoom, 580);
    },
    [map, baseCenter, animateCameraTo]
  );

  useEffect(() => {
    if (!map || !selectedPlace) return;
    if (
      lastFocusedPlaceIdRef.current !== null &&
      lastFocusedPlaceIdRef.current !== selectedPlace.id
    ) {
      focusPlaceSmoothly(selectedPlace);
    }
  }, [map, selectedPlace, focusPlaceSmoothly]);

  useEffect(() => {
    controlsRef.current = {
      zoomIn: () => {
        if (!map) return;
        const currentZoom = map.getZoom() ?? DEFAULT_ZOOM;
        const currentCenter = map.getCenter()?.toJSON() ?? baseCenter;
        animateCameraTo(currentCenter, Math.min(MAX_ZOOM, currentZoom + 0.85), 320);
      },
      zoomOut: () => {
        if (!map) return;
        const currentZoom = map.getZoom() ?? DEFAULT_ZOOM;
        const currentCenter = map.getCenter()?.toJSON() ?? baseCenter;
        animateCameraTo(currentCenter, Math.max(MIN_ZOOM, currentZoom - 0.85), 320);
      },
      recenter: () => {
        lastFocusedPlaceIdRef.current = places[0]?.id ?? null;
        if (places[0]) onSelectPin(places[0].id);
        animateCameraTo(baseCenter, DEFAULT_ZOOM, 520);
      },
    };
  }, [map, baseCenter, places, animateCameraTo, onSelectPin, controlsRef]);

  const handleCameraChanged = useCallback(
    (ev: MapCameraChangedEvent) => {
      if (animFrameRef.current === null) {
        onZoomDisplayChange(ev.detail.zoom);
      }
    },
    [onZoomDisplayChange]
  );

  const hasLivePlaces = places.some((p) => p.isLivePlace);

  return (
    // No mapId: the previous mapId="DEMO_MAP_ID" is a Google demo cloud style
    // that, combined with a dark color scheme, rendered the Standard roadmap
    // as a blank dark void with no streets or base tiles (Satellite imagery
    // still worked, which is why only Standard looked broken). Without a
    // mapId, Maps JS renders its default roadmap tiles. The dark chrome
    // around the map is unchanged.
    <GoogleMap
      mapTypeId={mapTypeId}
      defaultCenter={baseCenter}
      defaultZoom={DEFAULT_ZOOM}
      gestureHandling="greedy"
      disableDefaultUI={true}
      internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
      onCameraChanged={handleCameraChanged}
      onDragstart={cancelAnimation}
      style={{ width: '100%', height: '100%' }}
    >
      {/* Live User GPS Marker */}
      <AdvancedMarker
        position={baseCenter}
        title={`Your location (${userLocation.label})`}
        zIndex={40}
      >
        <div className="relative flex items-center justify-center">
          <span className="animate-radar-pulse absolute h-9 w-9 rounded-full border border-[#49B8FF]/70 bg-[#1683FF]/20" />
          <span className="relative block h-4 w-4 rounded-full border-2 border-[#F5F8FC] bg-[#1683FF] shadow-[0_0_14px_#49B8FF]" />
        </div>
      </AdvancedMarker>

      {/* Ambient secondary markers only when showing curated fallback spots without Open now filter */}
      {!hasLivePlaces &&
        !openNowOnly &&
        AMBIENT_MAP_PINS.map((pin) => {
          const meta = getNoiseMeta(pin.noiseLevel);
          const pos = coordsToLatLng({ x: pin.x, y: pin.y }, baseCenter);
          return (
            <AdvancedMarker
              key={pin.id}
              position={pos}
              title={`${pin.label} — ${pin.noiseLevel}`}
              onClick={() => {
                const linked = places.find((p) => p.id === pin.linkedPlaceId);
                onSelectPin(pin.linkedPlaceId);
                if (linked) focusPlaceSmoothly(linked);
              }}
            >
              <span
                className="block h-3.5 w-3.5 cursor-pointer rounded-full border border-[#0B0D10] transition-transform hover:scale-125"
                style={{
                  backgroundColor: meta.pinColor,
                  boxShadow: `0 0 10px ${meta.pinColor}`,
                }}
              />
            </AdvancedMarker>
          );
        })}

      {/* Individual color-coded pins for each place */}
      {places.map((place) => {
        const isSelected = selectedPlace ? place.id === selectedPlace.id : false;
        const meta = getNoiseMeta(place.noiseLevel);
        const pos = getPlaceLatLng(place, baseCenter);

        return (
          <AdvancedMarker
            key={place.id}
            position={pos}
            title={`${place.name} — ${place.noiseLevel}`}
            zIndex={isSelected ? 30 : 10}
            onClick={() => {
              onSelectPin(place.id);
              focusPlaceSmoothly(place);
            }}
          >
            <div
              className={`group flex flex-col items-center cursor-pointer transition-transform duration-200 ${
                isSelected ? 'scale-110' : 'hover:scale-105'
              }`}
            >
              {/* Name label only on the selected pin. Every pin carried a
                  truncated label before, so labels overlapped each other
                  across the downtown cluster. Unselected pins show just
                  the dot; tap one to see its name. */}
              {isSelected && (
                <span
                  className={`mb-1.5 inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11px] font-medium backdrop-blur-md transition-colors border-[#49B8FF] bg-[#151A21]/95 text-[#F5F8FC] shadow-[0_4px_16px_rgba(22,131,255,0.45)]`}
                >
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: meta.pinColor }}
                  />
                  <span className="max-w-[220px] truncate">{place.name}</span>
                  <span className={`text-[10px] font-semibold ${meta.textClass}`}>
                    · {place.noiseLevel}
                  </span>
                </span>
              )}

              <span className="relative flex items-center justify-center">
                {isSelected && (
                  <span
                    aria-hidden="true"
                    className="animate-radar-pulse absolute h-11 w-11 rounded-full border-2"
                    style={{ borderColor: meta.pinColor }}
                  />
                )}
                <span
                  className={`relative flex h-10 w-10 items-center justify-center rounded-full border-2 transition-shadow ${
                    isSelected
                      ? 'border-[#F5F8FC] ring-2 ring-[#49B8FF]/75'
                      : 'border-[#F5F8FC]/85'
                  }`}
                  style={{
                    backgroundColor: meta.pinColor,
                    color: meta.pinIconColor,
                    boxShadow: isSelected
                      ? `0 0 24px ${meta.pinColor}`
                      : `0 0 14px ${meta.pinColor}80`,
                  }}
                >
                  <MapPin className="h-4 w-4" aria-hidden="true" />
                </span>
              </span>
            </div>
          </AdvancedMarker>
        );
      })}
    </GoogleMap>
  );
};

export const MapView: React.FC<MapViewProps> = ({
  places,
  selectedPlaceId,
  userLocation,
  hasMapsProvider,
  placesError,
  openNowOnly,
  onToggleOpenNow,
  onSelectPin,
  onViewDetails,
  onGetRide,
}) => {
  const [mapTypeId, setMapTypeId] = useState<MapStyleId>('roadmap');
  const [showTraffic, setShowTraffic] = useState<boolean>(false);
  const [showRouteLine, setShowRouteLine] = useState<boolean>(false);
  const [liveRoute, setLiveRoute] = useState<LiveRouteSummary | null>(null);
  const [googleMapFailed, setGoogleMapFailed] = useState<boolean>(false);
  const [zoomDisplay, setZoomDisplay] = useState<number>(DEFAULT_ZOOM);

  const [fallbackZoom, setFallbackZoom] = useState<number>(1);
  const [fallbackOffset, setFallbackOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const googleControlsRef = useRef<{
    zoomIn: () => void;
    zoomOut: () => void;
    recenter: () => void;
  } | null>(null);

  const openPlacesCount = useMemo(() => places.filter(isKnownOpen).length, [places]);
  const displayedPlaces = useMemo(
    () => (openNowOnly ? places.filter(isKnownOpen) : places),
    [places, openNowOnly]
  );

  const selectedPlace = useMemo(
    () => displayedPlaces.find((p) => p.id === selectedPlaceId) ?? displayedPlaces[0],
    [displayedPlaces, selectedPlaceId]
  );
  const selectedNoiseMeta = selectedPlace ? getNoiseMeta(selectedPlace.noiseLevel) : null;
  const fallbackTrafficEstimate = useMemo(
    () => (selectedPlace ? getFallbackTrafficEstimate(selectedPlace) : null),
    [selectedPlace]
  );

  const useLiveGoogleMap = hasMapsProvider && !googleMapFailed;
  const hasLivePlaces = places.some((p) => p.isLivePlace);

  const activeDriveMinutes = liveRoute
    ? Math.max(1, Math.round(liveRoute.durationSeconds / 60))
    : fallbackTrafficEstimate?.driveMinutes ?? 0;
  const activeTrafficLabel = liveRoute
    ? liveRoute.trafficCondition
    : fallbackTrafficEstimate?.conditionLabel ?? 'Light traffic';
  const activeTrafficClass =
    activeTrafficLabel === 'Heavy traffic'
      ? 'text-[#FF5C64]'
      : activeTrafficLabel === 'Moderate traffic'
      ? 'text-[#FFB547]'
      : 'text-[#31D6C1]';
  const activeDistanceMiles = liveRoute
    ? (liveRoute.distanceMeters / 1609.34).toFixed(1)
    : selectedPlace?.distanceMiles ?? 0;

  const focusFallbackPin = useCallback(
    (place: Place) => {
      const nextZoom = Math.max(fallbackZoom, 1.24);
      const offsetX = (50 - place.mapCoords.x) * 3.2;
      const offsetY = (50 - place.mapCoords.y) * 2.4;
      setFallbackZoom(nextZoom);
      setFallbackOffset({ x: offsetX, y: offsetY });
    },
    [fallbackZoom]
  );

  const handleZoomIn = () => {
    if (useLiveGoogleMap && googleControlsRef.current) {
      googleControlsRef.current.zoomIn();
    } else {
      setFallbackZoom((z) => Math.min(1.6, Number((z + 0.16).toFixed(2))));
    }
  };

  const handleZoomOut = () => {
    if (useLiveGoogleMap && googleControlsRef.current) {
      googleControlsRef.current.zoomOut();
    } else {
      setFallbackZoom((z) => Math.max(0.85, Number((z - 0.16).toFixed(2))));
    }
  };

  const handleRecenter = () => {
    if (useLiveGoogleMap && googleControlsRef.current) {
      googleControlsRef.current.recenter();
    } else {
      setFallbackZoom(1);
      setFallbackOffset({ x: 0, y: 0 });
      if (displayedPlaces[0]) onSelectPin(displayedPlaces[0].id);
    }
  };

  const zoomPercentLabel = useLiveGoogleMap
    ? `${Math.round((zoomDisplay / DEFAULT_ZOOM) * 100)}%`
    : `${Math.round(fallbackZoom * 100)}%`;

  return (
    <div className="mx-auto flex h-[calc(100vh-4rem)] lg:h-screen w-full max-w-7xl flex-col px-4 pb-4 pt-5 sm:px-6 lg:px-8 lg:py-7">
      {/* Header */}
      <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#F5F8FC] sm:text-3xl">
            Quiet places nearby
          </h1>
          <p className="mt-1 text-sm text-[#AAB6C4]">
            {openNowOnly ? (
              <>
                {displayedPlaces.length} open now (of {places.length}{' '}
                {hasLivePlaces ? 'live Google Places' : 'spaces'}) near{' '}
                <span className="text-[#F5F8FC]">{userLocation.label}</span>
              </>
            ) : (
              <>
                {places.length} {hasLivePlaces ? 'live Google Places' : 'spaces'} ({openPlacesCount}{' '}
                open now) near <span className="text-[#F5F8FC]">{userLocation.label}</span>
              </>
            )}
          </p>
        </div>

        {/* Accessible Status Legend */}
        <div className="flex flex-wrap items-center gap-4 text-xs text-[#AAB6C4]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#31D6C1] shadow-[0_0_8px_#31D6C1]" />
            <span>Quiet</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#FFB547] shadow-[0_0_8px_#FFB547]" />
            <span>Moderate</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#FF5C64] shadow-[0_0_8px_#FF5C64]" />
            <span>Busy</span>
          </span>
        </div>
      </header>

      {placesError && (
        <div
          role="alert"
          className="mb-3 flex items-center gap-2 rounded-2xl border border-[#FFB547]/50 bg-[#FFB547]/10 px-3.5 py-2 text-xs text-[#FFD79A]"
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#FFB547]" aria-hidden="true" />
          <span className="truncate">
            Sample spaces shown ({placesError})
          </span>
        </div>
      )}

      {/* Map Canvas Container */}
      <div className="chrome-surface relative flex-1 min-h-[420px] overflow-hidden rounded-3xl">
        {useLiveGoogleMap ? (
          <GoogleMapCanvas
            places={displayedPlaces}
            selectedPlace={selectedPlace}
            userLocation={userLocation}
            mapTypeId={mapTypeId}
            showTraffic={showTraffic}
            showRouteLine={showRouteLine}
            openNowOnly={openNowOnly}
            onRouteComputed={setLiveRoute}
            onZoomDisplayChange={setZoomDisplay}
            onSelectPin={onSelectPin}
            onFallbackRequired={() => setGoogleMapFailed(true)}
            controlsRef={googleControlsRef}
          />
        ) : (
          /* Fallback Dark Vector Map with Smooth Center & Zoom Transitions */
          <div
            className="relative h-full w-full transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
            style={{
              transform: `translate(${fallbackOffset.x}px, ${fallbackOffset.y}px) scale(${fallbackZoom})`,
            }}
          >
            <svg
              viewBox="0 0 800 560"
              preserveAspectRatio="xMidYMid slice"
              className="h-full w-full"
              aria-label="Dark interactive map of quiet workspaces"
            >
              <defs>
                <radialGradient id="mapFocusGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#1683FF" stopOpacity="0.16" />
                  <stop offset="100%" stopColor="#0B0D10" stopOpacity="0" />
                </radialGradient>
                <pattern id="satelliteGrid" width="24" height="24" patternUnits="userSpaceOnUse">
                  <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#1E3142" strokeWidth="0.6" />
                </pattern>
              </defs>

              <rect
                width="800"
                height="560"
                fill={
                  mapTypeId === 'satellite'
                    ? '#091219'
                    : mapTypeId === 'terrain'
                    ? '#0D1116'
                    : '#0B0D10'
                }
              />

              {mapTypeId === 'satellite' && (
                <rect width="800" height="560" fill="url(#satelliteGrid)" opacity="0.65" />
              )}

              <path
                d="M -20 495 Q 230 450 480 485 T 820 430 L 820 560 L -20 560 Z"
                fill={mapTypeId === 'satellite' ? '#071D2E' : '#0E141D'}
              />
              <path
                d="M -20 495 Q 230 450 480 485 T 820 430"
                fill="none"
                stroke="#1E2D3E"
                strokeWidth="2"
              />

              {mapTypeId === 'terrain' && (
                <g fill="none" stroke="#2D4357" strokeOpacity="0.48" strokeWidth="1.25">
                  <path d="M -20 110 Q 190 60 390 120 T 820 90" />
                  <path d="M -20 165 Q 210 115 410 185 T 820 150" />
                  <path d="M -20 225 Q 220 175 430 245 T 820 215" />
                  <path d="M -20 345 Q 240 295 470 360 T 820 330" />
                  <circle cx="240" cy="190" r="56" strokeDasharray="4 4" />
                  <circle cx="620" cy="150" r="74" strokeDasharray="4 4" />
                </g>
              )}

              <g
                fill={
                  mapTypeId === 'satellite'
                    ? '#142432'
                    : mapTypeId === 'terrain'
                    ? '#131A22'
                    : '#12171E'
                }
                stroke={mapTypeId === 'satellite' ? '#243C50' : '#1C242F'}
                strokeWidth="1"
              >
                <rect x="40" y="34" width="128" height="86" rx="6" />
                <rect x="190" y="34" width="166" height="86" rx="6" />
                <rect x="382" y="34" width="160" height="86" rx="6" />
                <rect x="568" y="34" width="186" height="86" rx="6" />

                <rect x="40" y="144" width="128" height="114" rx="6" />
                <rect x="190" y="144" width="166" height="114" rx="6" />
                <rect x="382" y="144" width="160" height="114" rx="6" />
                <rect x="568" y="144" width="186" height="114" rx="6" />

                <rect x="40" y="284" width="128" height="116" rx="6" />
                <rect x="190" y="284" width="166" height="116" rx="6" />
                <rect x="382" y="284" width="160" height="116" rx="6" />
                <rect x="568" y="284" width="186" height="116" rx="6" />
              </g>

              <g stroke="#3A4653" strokeOpacity="0.65" strokeWidth="2" fill="none">
                <path d="M 0 132 H 800" />
                <path d="M 0 271 H 800" />
                <path d="M 0 412 H 800" />
                <path d="M 179 0 V 500" />
                <path d="M 369 0 V 500" />
                <path d="M 555 0 V 500" />
              </g>

              <path
                d="M 40 460 L 760 72"
                stroke="#3A4653"
                strokeOpacity="0.45"
                strokeWidth="2.5"
                strokeDasharray="6 6"
              />

              {showTraffic && (
                <g fill="none" strokeLinecap="round" strokeWidth="3.5" opacity="0.88">
                  <path d="M 15 132 H 355" stroke="#31D6C1" />
                  <path d="M 380 132 H 550" stroke="#FFB547" />
                  <path d="M 565 132 H 785" stroke="#31D6C1" />
                  <path d="M 15 271 H 170" stroke="#31D6C1" />
                  <path d="M 190 271 H 360" stroke="#FFB547" />
                  <path d="M 378 271 H 548" stroke="#FF5C64" />
                  <path d="M 566 271 H 785" stroke="#FFB547" />
                  <path d="M 20 412 H 360" stroke="#31D6C1" />
                  <path d="M 380 412 H 780" stroke="#31D6C1" />
                  <path d="M 179 20 V 260" stroke="#31D6C1" />
                  <path d="M 179 282 V 485" stroke="#FFB547" />
                  <path d="M 369 20 V 130" stroke="#FFB547" />
                  <path d="M 369 145 V 265" stroke="#FF5C64" />
                  <path d="M 369 282 V 485" stroke="#31D6C1" />
                  <path d="M 555 20 V 265" stroke="#31D6C1" />
                  <path d="M 555 280 V 485" stroke="#FFB547" />
                  <path d="M 48 455 L 340 298" stroke="#31D6C1" />
                  <path d="M 340 298 L 535 193" stroke="#FFB547" />
                  <path d="M 535 193 L 752 76" stroke="#31D6C1" />
                </g>
              )}

              <circle cx="385" cy="272" r="190" fill="url(#mapFocusGlow)" />
              <circle
                cx="385"
                cy="272"
                r="115"
                fill="none"
                stroke="#1683FF"
                strokeOpacity="0.22"
                strokeDasharray="5 5"
              />

              <g fill="#6B7888" fontSize="11" fontFamily="Plus Jakarta Sans, sans-serif" letterSpacing="1.5">
                <text x="208" y="64">CIVIC CENTER</text>
                <text x="398" y="175">{userLocation.label.toUpperCase()}</text>
                <text x="56" y="315">ARTS DISTRICT</text>
                <text x="585" y="315">MIDTOWN</text>
              </g>
            </svg>

            <div
              className="pointer-events-none absolute left-[50%] top-[50%] -translate-x-1/2 -translate-y-1/2"
              aria-hidden="true"
            >
              <span className="animate-radar-pulse absolute inset-0 h-12 w-12 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#49B8FF]/60" />
              <span className="relative block h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#F5F8FC] bg-[#1683FF] shadow-[0_0_16px_#49B8FF]" />
            </div>

            {!hasLivePlaces &&
              !openNowOnly &&
              AMBIENT_MAP_PINS.map((pin) => {
                const meta = getNoiseMeta(pin.noiseLevel);
                return (
                  <button
                    key={pin.id}
                    type="button"
                    onClick={() => {
                      onSelectPin(pin.linkedPlaceId);
                      const linked = displayedPlaces.find((p) => p.id === pin.linkedPlaceId);
                      if (linked) focusFallbackPin(linked);
                    }}
                    aria-label={`${pin.label} — ${pin.noiseLevel}`}
                    style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
                    className="group absolute -translate-x-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full"
                  >
                    <span
                      className="h-3 w-3 rounded-full border border-[#0B0D10] opacity-85 transition-transform group-hover:scale-125"
                      style={{
                        backgroundColor: meta.pinColor,
                        boxShadow: `0 0 10px ${meta.pinColor}`,
                      }}
                    />
                  </button>
                );
              })}

            {displayedPlaces.map((place) => {
              const isSelected = selectedPlace ? place.id === selectedPlace.id : false;
              const meta = getNoiseMeta(place.noiseLevel);
              return (
                <button
                  key={place.id}
                  type="button"
                  onClick={() => {
                    onSelectPin(place.id);
                    focusFallbackPin(place);
                  }}
                  aria-label={`${place.name} — ${place.noiseLevel}, ${place.distanceMiles} miles away`}
                  aria-pressed={isSelected}
                  style={{ left: `${place.mapCoords.x}%`, top: `${place.mapCoords.y}%` }}
                  className={`group absolute -translate-x-1/2 -translate-y-1/2 flex min-h-[44px] min-w-[44px] flex-col items-center justify-center transition-transform duration-200 ${
                    isSelected ? 'z-30 scale-110' : 'z-20 hover:scale-105'
                  }`}
                >
                  <span
                    className={`mb-1.5 inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11px] font-medium backdrop-blur-md transition-colors ${
                      isSelected
                        ? 'border-[#49B8FF] bg-[#151A21]/95 text-[#F5F8FC] shadow-[0_4px_16px_rgba(22,131,255,0.45)]'
                        : 'border-[#3A4653] bg-[#151A21]/90 text-[#F5F8FC] group-hover:border-[#49B8FF]/60'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: meta.pinColor }}
                    />
                    <span className="max-w-[140px] truncate">{place.name}</span>
                    {isSelected && (
                      <span className={`text-[10px] font-semibold ${meta.textClass}`}>
                        · {place.noiseLevel}
                      </span>
                    )}
                  </span>

                  <span className="relative flex items-center justify-center">
                    {isSelected && (
                      <span
                        aria-hidden="true"
                        className="animate-radar-pulse absolute h-11 w-11 rounded-full border-2"
                        style={{ borderColor: meta.pinColor }}
                      />
                    )}
                    <span
                      className={`relative flex h-10 w-10 items-center justify-center rounded-full border-2 transition-shadow ${
                        isSelected ? 'border-[#F5F8FC] ring-2 ring-[#49B8FF]/70' : 'border-[#F5F8FC]/85'
                      }`}
                      style={{
                        backgroundColor: meta.pinColor,
                        color: meta.pinIconColor,
                        boxShadow: isSelected
                          ? `0 0 24px ${meta.pinColor}`
                          : `0 0 14px ${meta.pinColor}80`,
                      }}
                    >
                      <MapPin className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Custom Floating Map Style & Traffic Control Menu (Top-Left) */}
        <div className="absolute left-4 top-4 z-30 flex max-w-[calc(100%-5.25rem)] flex-col items-start gap-2">
          <div
            role="group"
            aria-label="Map display controls"
            className="inline-flex flex-wrap items-center gap-1 rounded-2xl border border-[#3A4653] bg-[#151A21]/92 p-1 shadow-[0_12px_28px_rgba(0,0,0,0.55)] backdrop-blur-md"
          >
            {MAP_STYLE_OPTIONS.map((option) => {
              const Icon = option.icon;
              const isActive = mapTypeId === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setMapTypeId(option.id)}
                  aria-pressed={isActive}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-2.5 sm:px-3.5 py-2 text-xs font-medium transition-all duration-150 whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-[#1683FF] text-[#F5F8FC] shadow-[0_0_16px_-4px_rgba(22,131,255,0.7)]'
                      : 'text-[#AAB6C4] hover:bg-[#252C35]/70 hover:text-[#F5F8FC]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{option.label}</span>
                </button>
              );
            })}

            <span
              aria-hidden="true"
              className="mx-0.5 hidden h-5 w-px bg-[#3A4653]/80 sm:inline-block"
            />

            <button
              type="button"
              onClick={onToggleOpenNow}
              aria-pressed={openNowOnly}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-2.5 sm:px-3.5 py-2 text-xs font-medium transition-all duration-150 whitespace-nowrap shrink-0 ${
                openNowOnly
                  ? 'bg-[#1683FF] text-[#F5F8FC] shadow-[0_0_16px_-4px_rgba(22,131,255,0.7)]'
                  : 'text-[#AAB6C4] hover:bg-[#252C35]/70 hover:text-[#F5F8FC]'
              }`}
            >
              <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Open now</span>
              {openNowOnly && (
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-[#31D6C1] shadow-[0_0_8px_#31D6C1]"
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowTraffic((prev) => !prev)}
              aria-pressed={showTraffic}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-2.5 sm:px-3.5 py-2 text-xs font-medium transition-all duration-150 whitespace-nowrap shrink-0 ${
                showTraffic
                  ? 'bg-[#1683FF] text-[#F5F8FC] shadow-[0_0_16px_-4px_rgba(22,131,255,0.7)]'
                  : 'text-[#AAB6C4] hover:bg-[#252C35]/70 hover:text-[#F5F8FC]'
              }`}
            >
              <Car className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Traffic</span>
              {showTraffic && (
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-[#31D6C1] shadow-[0_0_8px_#31D6C1]"
                />
              )}
            </button>

            {useLiveGoogleMap && (
              <button
                type="button"
                onClick={() => setShowRouteLine((prev) => !prev)}
                aria-pressed={showRouteLine}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-2.5 sm:px-3.5 py-2 text-xs font-medium transition-all duration-150 whitespace-nowrap shrink-0 ${
                  showRouteLine
                    ? 'bg-[#1683FF] text-[#F5F8FC] shadow-[0_0_16px_-4px_rgba(22,131,255,0.7)]'
                    : 'text-[#AAB6C4] hover:bg-[#252C35]/70 hover:text-[#F5F8FC]'
                }`}
              >
                <RouteIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Route</span>
              </button>
            )}
          </div>

          {showTraffic && (
            <div
              role="status"
              aria-live="polite"
              className="inline-flex flex-wrap items-center gap-3 rounded-xl border border-[#3A4653]/90 bg-[#151A21]/92 px-3 py-1.5 text-[11px] text-[#AAB6C4] shadow-[0_8px_20px_rgba(0,0,0,0.45)] backdrop-blur-md"
            >
              <span className="font-medium text-[#F5F8FC]">Live traffic</span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#31D6C1]" aria-hidden="true" />
                <span>Fast</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#FFB547]" aria-hidden="true" />
                <span>Moderate</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#FF5C64]" aria-hidden="true" />
                <span>Slow</span>
              </span>
            </div>
          )}
        </div>

        {/* Map Controls (Top-Right) */}
        <div className="absolute right-4 top-4 z-30 flex flex-col gap-2">
          <button
            type="button"
            onClick={handleRecenter}
            aria-label="Recenter map on your location"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#3A4653] bg-[#151A21]/92 text-[#F5F8FC] backdrop-blur-md transition-colors hover:border-[#49B8FF] hover:text-[#49B8FF]"
          >
            <Crosshair className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleZoomIn}
            aria-label="Zoom in"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#3A4653] bg-[#151A21]/92 text-[#F5F8FC] backdrop-blur-md transition-colors hover:border-[#49B8FF] hover:text-[#49B8FF]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleZoomOut}
            aria-label="Zoom out"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#3A4653] bg-[#151A21]/92 text-[#F5F8FC] backdrop-blur-md transition-colors hover:border-[#49B8FF] hover:text-[#49B8FF]"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <div className="rounded-lg border border-[#3A4653]/70 bg-[#0B0D10]/85 px-2 py-1 text-center font-mono text-[10px] tabular-nums text-[#AAB6C4]">
            {zoomPercentLabel}
          </div>
        </div>

        {/* Empty Open Now Overlay or Selected Location Preview Card at Bottom */}
        {openNowOnly && displayedPlaces.length === 0 ? (
          <div className="absolute bottom-4 left-4 right-4 z-30 mx-auto max-w-md">
            <div className="chrome-surface flex flex-col items-center gap-3 rounded-2xl p-5 text-center sm:flex-row sm:justify-between sm:text-left">
              <div className="space-y-1">
                <h2 className="font-display text-base font-semibold text-[#F5F8FC]">
                  No nearby spaces are open right now.
                </h2>
                <p className="text-xs text-[#AAB6C4]">
                  Showing 0 of {places.length} spaces near {userLocation.label}.
                </p>
              </div>
              <button
                type="button"
                onClick={onToggleOpenNow}
                className="electric-cta inline-flex min-h-[42px] items-center justify-center rounded-xl px-4 py-2 text-xs font-semibold text-[#F5F8FC] transition-transform active:scale-[0.98] whitespace-nowrap shrink-0"
              >
                Show all places
              </button>
            </div>
          </div>
        ) : (
          selectedPlace &&
          selectedNoiseMeta && (
            <div className="absolute bottom-4 left-4 right-4 z-30 mx-auto max-w-xl">
              <div className="chrome-surface flex flex-col gap-4 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <h2 className="truncate font-display text-lg font-semibold text-[#F5F8FC]">
                    {selectedPlace.name}
                  </h2>
                  <p className="text-xs text-[#AAB6C4] tabular-nums">
                    <span>{activeDistanceMiles} miles away</span>
                    <span aria-hidden="true"> · </span>
                    <span className="inline-flex items-center gap-1">
                      <Footprints className="h-3 w-3 text-[#49B8FF]" aria-hidden="true" />
                      {selectedPlace.walkMinutes} min walk
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span className={`font-medium ${selectedNoiseMeta.textClass}`}>
                      {selectedPlace.noiseLevel}
                    </span>
                  </p>
                  {(showTraffic || liveRoute) && (
                    <p className="flex flex-wrap items-center gap-1.5 text-xs tabular-nums">
                      <Clock className="h-3.5 w-3.5 shrink-0 text-[#49B8FF]" aria-hidden="true" />
                      <span className="font-medium text-[#F5F8FC]">
                        {liveRoute ? `${activeDriveMinutes} min drive` : `Est. ~${activeDriveMinutes} min drive`}
                      </span>
                      <span aria-hidden="true" className="text-[#AAB6C4]">
                        ·
                      </span>
                      <span className={`font-medium ${activeTrafficClass}`}>
                        {activeTrafficLabel}
                      </span>
                      {liveRoute?.source === 'routes-api' && (
                        <span className="text-[10px] text-[#AAB6C4]">(Routes API)</span>
                      )}
                    </p>
                  )}
                  <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#AAB6C4]">
                    <span className="inline-flex items-center gap-1 text-[#F5F8FC]">
                      <Wifi className="h-3.5 w-3.5 text-[#49B8FF]" aria-hidden="true" />
                      {selectedPlace.wifiQuality} Wi-Fi
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Zap className="h-3.5 w-3.5 text-[#49B8FF]" aria-hidden="true" />
                      Outlets {selectedPlace.outlets.toLowerCase()}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`font-medium ${
                        selectedPlace.hoursKnown === false
                          ? 'text-[#FFB547]'
                          : selectedPlace.isOpen
                          ? 'text-[#31D6C1]'
                          : 'text-[#FF5C64]'
                      }`}
                    >
                      {selectedPlace.hoursLabel}
                    </span>
                  </p>
                </div>

                <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center">
                  <button
                    type="button"
                    onClick={() => onViewDetails(selectedPlace.id)}
                    className="electric-cta inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-[#F5F8FC] transition-transform active:scale-[0.98] whitespace-nowrap shrink-0"
                  >
                    <span>View details</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onGetRide(selectedPlace.id)}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#3A4653] bg-[#151A21] px-4 py-2.5 text-sm font-medium text-[#F5F8FC] transition-colors hover:border-[#49B8FF]/60 whitespace-nowrap shrink-0"
                  >
                    <Car className="h-4 w-4 text-[#49B8FF]" aria-hidden="true" />
                    <span>Get a ride</span>
                  </button>
                </div>
              </div>
            </div>
          )
        )}
      </div>
    </div>
  );
};
