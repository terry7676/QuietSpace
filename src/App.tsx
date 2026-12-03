import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { APIProvider, useMapsLibrary } from '@vis.gl/react-google-maps';
import { AnimatePresence, motion } from 'motion/react';
import { CheckInScreen } from './components/CheckInScreen';
import { ConciergeChat } from './components/ConciergeChat';
import { DirectionsModal } from './components/DirectionsModal';
import { ExploreDashboard } from './components/ExploreDashboard';
import { FilterPanel } from './components/FilterPanel';
import { HowItWorksModal } from './components/HowItWorksModal';
import { Logo } from './components/Logo';
import { MapView } from './components/MapView';
import { Navigation } from './components/Navigation';
import { OnboardingScreen } from './components/OnboardingScreen';
import { PlaceDetails } from './components/PlaceDetails';
import { ProfileScreen } from './components/ProfileScreen';
import { RideOptionsModal } from './components/RideOptionsModal';
import {
  QuietAlertNotification,
  QuietAlertPayload,
} from './components/QuietAlertNotification';
import { SavedPlaces } from './components/SavedPlaces';
import { Toast } from './components/Toast';
import { WelcomeScreen } from './components/WelcomeScreen';
import { DEFAULT_FILTERS, INITIAL_PLACES, getSamplePlacesForLocation } from './data/places';
import {
  connectCommunitySocket,
  fetchCommunityState,
  submitCommunityCheckIn,
  triggerServerQuietShift,
} from './services/communityRealtime';
import {
  auth,
  googleProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from './firebase';
import {
  createFirestoreCheckIn,
  ensureAndLoadUserProfile,
  removeSavedPlaceFromFirestore,
  savePlaceToFirestore,
  subscribeCommunityCheckIns,
  subscribeSavedPlaces,
  subscribeUserProfile,
  updateUserProfileSettings,
} from './services/firebaseSync';
import { fetchLiveNearbyPlaces, getCuratedHoursInfo } from './services/placesLive';
import {
  ChatGroundingMode,
  ChatMessage,
  CheckInReport,
  CommunityPlaceStatus,
  FilterState,
  GeolocationStatus,
  NavTab,
  PageView,
  Place,
  QuickFilterKey,
  UserLocation,
} from './types';
import { filterPlaces } from './utils/noise';

const STORAGE_KEYS = {
  saved: 'quietspace_saved_ids_v1',
  prefs: 'quietspace_preferences_v1',
  filters: 'quietspace_filters_v1',
  notifications: 'quietspace_notifications_v1',
  location: 'quietspace_location_v1',
  quietAlerts: 'quietspace_quiet_alerts_v1',
  chatHistory: 'quietspace_chat_history_v1',
  chatMode: 'quietspace_chat_mode_v1',
};

const MAPS_API_KEY =
  (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ||
  (process.env.GOOGLE_MAPS_API_KEY as string | undefined) ||
  '';

const DEFAULT_USER_LOCATION: UserLocation = {
  lat: 33.0198,
  lng: -96.6989,
  source: 'default',
  label: 'Downtown Plano, TX',
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function computeMinutesAgo(isoTimestamp: string | undefined, nowMs: number, fallback: number): number {
  if (!isoTimestamp) return fallback;
  const parsed = Date.parse(isoTimestamp);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(0, Math.floor((nowMs - parsed) / 60000));
}

interface AppContentProps {
  hasMapsProvider: boolean;
  placesLib: ReturnType<typeof useMapsLibrary<'places'>>;
}

function AppContent({ hasMapsProvider, placesLib }: AppContentProps) {
  const [page, setPage] = useState<PageView>('welcome');
  const [returnPage, setReturnPage] = useState<NavTab>('explore');
  const [selectedPlaceId, setSelectedPlaceId] = useState<string>('oak-bean-cafe');

  const [savedIds, setSavedIds] = useState<string[]>(() =>
    readStorage<string[]>(STORAGE_KEYS.saved, ['oak-bean-cafe', 'central-library'])
  );
  const [preferences, setPreferences] = useState<string[]>(() =>
    readStorage<string[]>(STORAGE_KEYS.prefs, [
      'Very quiet',
      'Strong Wi-Fi',
      'Natural light',
      'Available outlets',
    ])
  );
  const [filters, setFilters] = useState<FilterState>(() =>
    readStorage<FilterState>(STORAGE_KEYS.filters, DEFAULT_FILTERS)
  );
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(() =>
    readStorage<boolean>(STORAGE_KEYS.notifications, true)
  );
  const [locationEnabled, setLocationEnabled] = useState<boolean>(() =>
    readStorage<boolean>(STORAGE_KEYS.location, true)
  );
  const [quietAlertsEnabled, setQuietAlertsEnabled] = useState<boolean>(() =>
    readStorage<boolean>(STORAGE_KEYS.quietAlerts, true)
  );
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() =>
    readStorage<ChatMessage[]>(STORAGE_KEYS.chatHistory, [])
  );
  const [chatMode, setChatMode] = useState<ChatGroundingMode>(() =>
    readStorage<ChatGroundingMode>(STORAGE_KEYS.chatMode, 'auto')
  );
  const [pendingChatPrompt, setPendingChatPrompt] = useState<string | null>(null);

  // Real geolocation + Live Google Places state
  const [userLocation, setUserLocation] = useState<UserLocation>(DEFAULT_USER_LOCATION);
  const [geolocationStatus, setGeolocationStatus] = useState<GeolocationStatus>('idle');
  const [livePlaces, setLivePlaces] = useState<Place[]>([]);
  const [isLoadingLivePlaces, setIsLoadingLivePlaces] = useState<boolean>(false);
  const [livePlacesAvailable, setLivePlacesAvailable] = useState<boolean>(false);
  const [placesError, setPlacesError] = useState<string | null>(null);

  // Real-time WebSocket + Server-persisted Community Check-Ins
  const [checkIns, setCheckIns] = useState<CheckInReport[]>([]);
  const [communityStatuses, setCommunityStatuses] = useState<
    Record<string, CommunityPlaceStatus>
  >({});
  const [wsStatus, setWsStatus] = useState<'connecting' | 'connected' | 'reconnecting'>(
    'connecting'
  );
  const [activeClients, setActiveClients] = useState<number>(1);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  const [isBroadcastingShift, setIsBroadcastingShift] = useState<boolean>(false);
  const [quietAlert, setQuietAlert] = useState<QuietAlertPayload | null>(null);
  const [lastQuietAlertPlaceName, setLastQuietAlertPlaceName] = useState<string | null>(null);

  // Firebase Auth & Firestore Cloud Sync state
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [authBusy, setAuthBusy] = useState<boolean>(false);
  const [cloudSyncActive, setCloudSyncActive] = useState<boolean>(false);
  const [firestoreSavedPlaces, setFirestoreSavedPlaces] = useState<Place[]>([]);
  const [firestoreCheckIns, setFirestoreCheckIns] = useState<CheckInReport[]>([]);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [quickFilters, setQuickFilters] = useState<QuickFilterKey[]>([]);
  const [isFilterOpen, setIsFilterOpen] = useState<boolean>(false);
  const [isHowItWorksOpen, setIsHowItWorksOpen] = useState<boolean>(false);
  const [isDirectionsOpen, setIsDirectionsOpen] = useState<boolean>(false);
  const [isRideOpen, setIsRideOpen] = useState<boolean>(false);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const alertTimerRef = useRef<number | null>(null);
  const quietAlertsEnabledRef = useRef<boolean>(quietAlertsEnabled);
  const basePlacesRef = useRef<Place[]>(INITIAL_PLACES);
  const prefsRef = useRef<string[]>(preferences);
  const savedIdsRef = useRef<string[]>(savedIds);
  const togglesRef = useRef({ notificationsEnabled, quietAlertsEnabled, locationEnabled });
  const seededInitialBookmarksRef = useRef<string | null>(null);

  useEffect(() => {
    quietAlertsEnabledRef.current = quietAlertsEnabled;
  }, [quietAlertsEnabled]);

  useEffect(() => {
    prefsRef.current = preferences;
  }, [preferences]);

  useEffect(() => {
    savedIdsRef.current = savedIds;
  }, [savedIds]);

  useEffect(() => {
    togglesRef.current = { notificationsEnabled, quietAlertsEnabled, locationEnabled };
  }, [notificationsEnabled, quietAlertsEnabled, locationEnabled]);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.saved, JSON.stringify(savedIds));
    } catch {
      // Ignore storage quota errors
    }
  }, [savedIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.prefs, JSON.stringify(preferences));
    } catch {
      // Ignore storage quota errors
    }
  }, [preferences]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.filters, JSON.stringify(filters));
    } catch {
      // Ignore storage quota errors
    }
  }, [filters]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.notifications,
        JSON.stringify(notificationsEnabled)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [notificationsEnabled]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.location, JSON.stringify(locationEnabled));
    } catch {
      // Ignore storage quota errors
    }
  }, [locationEnabled]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.quietAlerts, JSON.stringify(quietAlertsEnabled));
    } catch {
      // Ignore storage quota errors
    }
  }, [quietAlertsEnabled]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.chatHistory, JSON.stringify(chatMessages));
    } catch {
      // Ignore storage quota errors
    }
  }, [chatMessages]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.chatMode, JSON.stringify(chatMode));
    } catch {
      // Ignore storage quota errors
    }
  }, [chatMode]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (alertTimerRef.current) window.clearTimeout(alertTimerRef.current);
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2800);
  }, []);

  const handleCloudSyncError = useCallback(
    (err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('Quota exceeded')) {
        showToast('Firestore daily free-tier quota exceeded. It will reset tomorrow.');
      } else {
        showToast('Cloud sync failed. Changes remain saved locally.');
      }
    },
    [showToast]
  );

  // Firebase Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setCloudSyncActive(false);
        setFirestoreSavedPlaces([]);
        setFirestoreCheckIns([]);
        seededInitialBookmarksRef.current = null;
      }
    });
    return () => unsubscribe();
  }, []);

  // Attach Firestore onSnapshot listeners ONLY when authReady && firebaseUser
  useEffect(() => {
    if (!authReady || !firebaseUser) return;

    let cancelled = false;
    let unsubProfile: (() => void) | null = null;
    let unsubSaved: (() => void) | null = null;
    let unsubCheckIns: (() => void) | null = null;

    const initCloudSync = async () => {
      try {
        const profile = await ensureAndLoadUserProfile(firebaseUser, {
          preferences: prefsRef.current,
          notificationsEnabled: togglesRef.current.notificationsEnabled,
          quietAlertsEnabled: togglesRef.current.quietAlertsEnabled,
          locationEnabled: togglesRef.current.locationEnabled,
        });

        if (cancelled) return;

        setPreferences(profile.preferences);
        setNotificationsEnabled(profile.notificationsEnabled);
        setQuietAlertsEnabled(profile.quietAlertsEnabled);
        setLocationEnabled(profile.locationEnabled);
        setCloudSyncActive(true);

        unsubProfile = subscribeUserProfile(firebaseUser.uid, (nextProfile) => {
          setPreferences(nextProfile.preferences);
          setNotificationsEnabled(nextProfile.notificationsEnabled);
          setQuietAlertsEnabled(nextProfile.quietAlertsEnabled);
          setLocationEnabled(nextProfile.locationEnabled);
        });

        unsubSaved = subscribeSavedPlaces(firebaseUser.uid, (cloudPlaces) => {
          if (
            cloudPlaces.length === 0 &&
            seededInitialBookmarksRef.current !== firebaseUser.uid &&
            savedIdsRef.current.length > 0
          ) {
            seededInitialBookmarksRef.current = firebaseUser.uid;
            const candidates = [...basePlacesRef.current, ...INITIAL_PLACES];
            for (const id of savedIdsRef.current) {
              const target = candidates.find((p) => p.id === id);
              if (target) {
                void savePlaceToFirestore(firebaseUser.uid, target).catch(handleCloudSyncError);
              }
            }
            return;
          }

          seededInitialBookmarksRef.current = firebaseUser.uid;
          setFirestoreSavedPlaces(cloudPlaces);
          setSavedIds(cloudPlaces.map((p) => p.id));
        });

        unsubCheckIns = subscribeCommunityCheckIns((cloudReports) => {
          setFirestoreCheckIns(cloudReports);
        });
      } catch (err) {
        if (!cancelled) {
          handleCloudSyncError(err);
        }
      }
    };

    void initCloudSync();

    return () => {
      cancelled = true;
      unsubProfile?.();
      unsubSaved?.();
      unsubCheckIns?.();
    };
  }, [authReady, firebaseUser, handleCloudSyncError]);

  const handleSignInWithGoogle = useCallback(async () => {
    if (authBusy) return;
    setAuthBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in with Google. Cloud sync active.');
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: string }).code)
          : '';
      if (code === 'auth/popup-closed-by-user') {
        // User dismissed sign-in popup intentionally
      } else if (code === 'auth/popup-blocked') {
        showToast('Popup blocked. Please allow popups to sign in with Google.');
      } else {
        showToast(err instanceof Error ? err.message : 'Unable to sign in with Google.');
      }
    } finally {
      setAuthBusy(false);
    }
  }, [authBusy, showToast]);

  const handleSignOut = useCallback(async () => {
    if (authBusy) return;
    setAuthBusy(true);
    try {
      await signOut(auth);
      showToast('Signed out. Local mode active.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to sign out right now.');
    } finally {
      setAuthBusy(false);
    }
  }, [authBusy, showToast]);

  const triggerQuietAlertBanner = useCallback((alertPlace: Place) => {
    setQuietAlert({
      id: `quiet-alert-${alertPlace.id}-${Date.now()}`,
      place: alertPlace,
    });
    setLastQuietAlertPlaceName(alertPlace.name);

    if (alertTimerRef.current) {
      window.clearTimeout(alertTimerRef.current);
    }
    alertTimerRef.current = window.setTimeout(() => {
      setQuietAlert(null);
    }, 9000);

    if (
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted'
    ) {
      try {
        new Notification('Quiet space near you is now free', {
          body: `${alertPlace.name} just shifted to ${alertPlace.noiseLevel}.`,
        });
      } catch {
        // Ignore restricted iframe Notification API errors
      }
    }
  }, []);

  // 1. Live GPS Geolocation tracking with reliable preview-iframe fallback to Downtown Plano, TX
  const requestBrowserLocation = useCallback(() => {
    if (!locationEnabled) {
      setUserLocation(DEFAULT_USER_LOCATION);
      setGeolocationStatus('blocked');
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setUserLocation(DEFAULT_USER_LOCATION);
      setGeolocationStatus('blocked');
      return;
    }

    setGeolocationStatus('locating');
    let settled = false;

    const safetyTimeoutId = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      setUserLocation(DEFAULT_USER_LOCATION);
      setGeolocationStatus('timeout');
    }, 4500);

    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(safetyTimeoutId);
          setUserLocation({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            source: 'gps',
            accuracyMeters: Math.round(pos.coords.accuracy),
            label: 'Your area',
          });
          setGeolocationStatus('granted');
        },
        (err) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(safetyTimeoutId);
          setUserLocation(DEFAULT_USER_LOCATION);
          setGeolocationStatus(err.code === err.TIMEOUT ? 'timeout' : 'blocked');
        },
        { enableHighAccuracy: false, timeout: 4000, maximumAge: 60000 }
      );
    } catch {
      if (!settled) {
        settled = true;
        window.clearTimeout(safetyTimeoutId);
        setUserLocation(DEFAULT_USER_LOCATION);
        setGeolocationStatus('blocked');
      }
    }
  }, [locationEnabled]);

  useEffect(() => {
    requestBrowserLocation();
  }, [requestBrowserLocation]);

  // 2. Real-time Google Places Discovery via backend /api/places (avoids client-side referrer blocks)
  const loadLivePlaces = useCallback(
    async (opts?: { textQuery?: string; locationQuery?: string; targetLocation?: UserLocation }) => {
      const targetLoc = opts?.targetLocation ?? userLocation;
      setIsLoadingLivePlaces(true);
      try {
        const res = await fetchLiveNearbyPlaces({
          placesLib,
          userLocation: targetLoc,
          textQuery: opts?.textQuery,
          locationQuery: opts?.locationQuery,
        });

        if (res.resolvedLocation) {
          setUserLocation({
            lat: res.resolvedLocation.lat,
            lng: res.resolvedLocation.lng,
            source: 'manual',
            label: res.resolvedLocation.label,
          });
          setGeolocationStatus('manual');
        }

        if (res.places.length > 0) {
          setLivePlaces(res.places);
          setLivePlacesAvailable(true);
          setPlacesError(null);
          if (opts?.textQuery) {
            showToast(`Loaded ${res.places.length} live places for "${opts.textQuery}".`);
          } else if (opts?.locationQuery && res.resolvedLocation) {
            showToast(`Showing ${res.places.length} live places in ${res.resolvedLocation.label}.`);
          }
        } else {
          setLivePlaces([]);
          setLivePlacesAvailable(false);
          setPlacesError(
            opts?.textQuery
              ? `No Google Places matched "${opts.textQuery}" near ${res.resolvedLocation?.label || targetLoc.label}.`
              : `No Google Places results returned near ${res.resolvedLocation?.label || targetLoc.label}.`
          );
        }
      } catch (err) {
        const exactError =
          err instanceof Error ? err.message : 'Unable to reach backend /api/places endpoint.';
        setLivePlaces([]);
        setLivePlacesAvailable(false);
        setPlacesError(exactError);

        if (opts?.locationQuery) {
          setUserLocation((prev) => ({
            ...prev,
            source: 'manual',
            label: opts.locationQuery || prev.label,
          }));
          setGeolocationStatus('manual');
        }
      } finally {
        setIsLoadingLivePlaces(false);
      }
    },
    [placesLib, userLocation, showToast]
  );

  useEffect(() => {
    void loadLivePlaces();
  }, [userLocation.lat, userLocation.lng]);

  // 3. Initial Community Fetch + Real-Time WebSocket Sync
  useEffect(() => {
    let active = true;

    fetchCommunityState()
      .then((state) => {
        if (!active) return;
        setCheckIns(state.checkIns);
        setCommunityStatuses(state.placeStatuses);
        setActiveClients(state.activeClients);
      })
      .catch(() => {
        // Initial WebSocket init packet will hydrate state as well
      });

    const disconnect = connectCommunitySocket({
      onStatusChange: (status) => {
        if (active) setWsStatus(status);
      },
      onEvent: (event) => {
        if (!active) return;

        if (event.type === 'init') {
          setCheckIns(event.checkIns);
          setCommunityStatuses(event.placeStatuses);
          setActiveClients(event.activeClients);
          return;
        }

        if (event.type === 'presence') {
          setActiveClients(event.activeClients);
          return;
        }

        if (event.type === 'checkin:created') {
          setCheckIns((prev) => {
            if (prev.some((c) => c.id === event.checkIn.id)) return prev;
            return [event.checkIn, ...prev];
          });
          setCommunityStatuses((prev) => ({
            ...prev,
            [event.placeStatus.placeId]: event.placeStatus,
          }));

          if (event.quietShiftAlert && quietAlertsEnabledRef.current) {
            const matched =
              basePlacesRef.current.find((p) => p.id === event.quietShiftAlert?.placeId) ??
              INITIAL_PLACES.find((p) => p.id === event.quietShiftAlert?.placeId);

            const alertPlace: Place = matched
              ? {
                  ...matched,
                  noiseLevel: event.quietShiftAlert.noiseLevel,
                  liveStatusHeadline: event.placeStatus.liveStatusHeadline,
                  liveStatusDetail: event.placeStatus.liveStatusDetail,
                  updatedMinutesAgo: 0,
                }
              : {
                  ...INITIAL_PLACES[0],
                  id: event.quietShiftAlert.placeId,
                  name: event.quietShiftAlert.placeName,
                  noiseLevel: event.quietShiftAlert.noiseLevel,
                  liveStatusHeadline: event.placeStatus.liveStatusHeadline,
                  liveStatusDetail: event.placeStatus.liveStatusDetail,
                  updatedMinutesAgo: 0,
                };

            triggerQuietAlertBanner(alertPlace);
          }
        }
      },
    });

    return () => {
      active = false;
      disconnect();
    };
  }, [triggerQuietAlertBanner]);

  const sampleFallbackPlaces = useMemo(
    () => getSamplePlacesForLocation(userLocation),
    [userLocation]
  );

  const basePlaces: Place[] = useMemo(() => {
    const active = livePlaces.length > 0 ? livePlaces : sampleFallbackPlaces;
    // Curated places (including the seeded saved spots, Oak & Bean Café and
    // Haggard Central Library) must also appear in Explore. Previously the
    // live list replaced them, so Saved showed places Explore never listed.
    // Merge them in, de-duplicated by id and by name in case Google returns
    // the same venue under a live id.
    const seenIds = new Set(active.map((p) => p.id));
    const seenNames = new Set(active.map((p) => p.name.trim().toLowerCase()));
    const curatedExtras = INITIAL_PLACES.filter(
      (p) => !seenIds.has(p.id) && !seenNames.has(p.name.trim().toLowerCase())
    );
    const merged = [...active, ...curatedExtras];
    basePlacesRef.current = merged;
    return merged;
  }, [livePlaces, sampleFallbackPlaces]);

  const mergedCheckIns = useMemo(() => {
    const seen = new Set<string>();
    const combined: CheckInReport[] = [];
    for (const report of [...checkIns, ...firestoreCheckIns]) {
      if (!seen.has(report.id)) {
        seen.add(report.id);
        combined.push(report);
      }
    }
    combined.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return combined;
  }, [checkIns, firestoreCheckIns]);

  // Curated places carry a daily hours range; evaluate open/closed against
  // the current time (refreshed by the 30s nowTick) instead of trusting the
  // hardcoded isOpen in the data — otherwise "Open now" at 3 AM lists cafés
  // that closed at 7 PM.
  const withCurrentHours = (place: Place): Place => {
    if (!place.hoursRange) return place;
    const info = getCuratedHoursInfo(place.hoursRange, new Date(nowTick));
    return { ...place, isOpen: info.isOpen, hoursLabel: info.hoursLabel, hoursKnown: info.hoursKnown };
  };

  // Merge server community statuses & real-time check-ins into basePlaces
  const places: Place[] = useMemo(() => {
    return basePlaces.map((base) => {
      const placeReports = mergedCheckIns.filter((c) => c.placeId === base.id);
      const status = communityStatuses[base.id];
      const latestReport = placeReports[0];

      const addedReviews = placeReports
        .filter((r) => r.note.length > 0)
        .map((r) => ({
          id: r.id,
          author: r.authorName || 'Community Member',
          quote: r.note,
          timestamp:
            computeMinutesAgo(r.createdAt, nowTick, 0) === 0
              ? 'Just now'
              : `${computeMinutesAgo(r.createdAt, nowTick, 1)}m ago`,
        }));

      if (!status && !latestReport) {
        return base;
      }

      const noiseLevel =
        status?.noiseLevel ??
        (latestReport?.noiseLevel === 'Very quiet'
          ? 'Very quiet'
          : latestReport?.noiseLevel === 'Moderate'
          ? 'Moderate'
          : 'Busy');

      const updatedAtIso = status?.updatedAt ?? latestReport?.createdAt;
      const updatedMinutesAgo = computeMinutesAgo(updatedAtIso, nowTick, 0);

      return {
        ...base,
        noiseLevel,
        wifiQuality: status?.wifiQuality ?? base.wifiQuality,
        outlets: status?.outlets ?? base.outlets,
        hasOutlets:
          status?.outlets === 'Limited' ? false : status?.outlets ? true : base.hasOutlets,
        liveStatusHeadline: status?.liveStatusHeadline ?? `${noiseLevel} right now`,
        liveStatusDetail: status?.liveStatusDetail ?? base.liveStatusDetail,
        updatedMinutesAgo,
        lastUpdatedAt: updatedAtIso,
        reportCount: status?.reportCount ?? placeReports.length,
        reviews: [...addedReviews, ...base.reviews],
      };
    }).map(withCurrentHours);
  }, [basePlaces, mergedCheckIns, communityStatuses, nowTick]);

  // Ensure selectedPlaceId always points to an existing venue when live places replace curated ones
  useEffect(() => {
    if (places.length > 0 && !places.some((p) => p.id === selectedPlaceId)) {
      setSelectedPlaceId(places[0].id);
    }
  }, [places, selectedPlaceId]);

  const handleBroadcastQuietShift = async () => {
    if (isBroadcastingShift) return;
    setIsBroadcastingShift(true);
    try {
      const busyPlace =
        places.find((p) => p.noiseLevel === 'Busy') ??
        places.find((p) => p.id === 'the-greenhouse') ??
        places[0];

      await triggerServerQuietShift(
        busyPlace ? { placeId: busyPlace.id, placeName: busyPlace.name } : undefined
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to broadcast live shift.');
    } finally {
      setIsBroadcastingShift(false);
    }
  };

  const handleToggleNotifications = () => {
    const next = !notificationsEnabled;
    const nextQuiet = !next && quietAlertsEnabled ? false : quietAlertsEnabled;
    setNotificationsEnabled(next);
    if (!next && quietAlertsEnabled) {
      setQuietAlertsEnabled(false);
      setQuietAlert(null);
    }
    if (firebaseUser) {
      void updateUserProfileSettings(firebaseUser.uid, {
        notificationsEnabled: next,
        quietAlertsEnabled: nextQuiet,
      }).catch(handleCloudSyncError);
    }
    showToast(next ? 'Notifications enabled.' : 'Notifications paused.');
  };

  const handleToggleQuietAlerts = () => {
    const next = !quietAlertsEnabled;
    const nextNotifications = next && !notificationsEnabled ? true : notificationsEnabled;
    setQuietAlertsEnabled(next);

    if (next) {
      if (!notificationsEnabled) {
        setNotificationsEnabled(true);
      }
      if (
        typeof Notification !== 'undefined' &&
        Notification.permission === 'default'
      ) {
        Notification.requestPermission().catch(() => {
          // Ignore denied permission
        });
      }
      showToast('Real-time quiet space alerts enabled.');
      void handleBroadcastQuietShift();
    } else {
      setQuietAlert(null);
      showToast('Quiet space alerts paused.');
    }

    if (firebaseUser) {
      void updateUserProfileSettings(firebaseUser.uid, {
        quietAlertsEnabled: next,
        notificationsEnabled: nextNotifications,
      }).catch(handleCloudSyncError);
    }
  };

  const filteredPlaces = useMemo(
    () => filterPlaces(places, searchQuery, quickFilters, filters),
    [places, searchQuery, quickFilters, filters]
  );

  const allKnownPlaces = useMemo(() => {
    const seen = new Set(places.map((p) => p.id));
    const merged = [...places];
    for (const cloudPlace of firestoreSavedPlaces) {
      if (!seen.has(cloudPlace.id)) {
        seen.add(cloudPlace.id);
        merged.push(cloudPlace);
      }
    }
    for (const initialPlace of INITIAL_PLACES) {
      if (!seen.has(initialPlace.id)) {
        seen.add(initialPlace.id);
        merged.push(withCurrentHours(initialPlace));
      }
    }
    return merged;
  }, [places, firestoreSavedPlaces, nowTick]);

  const savedPlaces = useMemo(() => {
    return savedIds
      .map((id) => allKnownPlaces.find((p) => p.id === id))
      .filter((p): p is Place => Boolean(p));
  }, [allKnownPlaces, savedIds]);

  const selectedPlace = useMemo(
    () => allKnownPlaces.find((p) => p.id === selectedPlaceId) ?? places[0],
    [allKnownPlaces, places, selectedPlaceId]
  );

  const handleToggleSave = (placeId: string) => {
    const exists = savedIds.includes(placeId);
    const nextIds = exists
      ? savedIds.filter((id) => id !== placeId)
      : [placeId, ...savedIds];

    setSavedIds(nextIds);
    showToast(exists ? 'Removed from your focus list.' : 'Saved to your focus list.');

    if (firebaseUser) {
      if (exists) {
        void removeSavedPlaceFromFirestore(firebaseUser.uid, placeId).catch(handleCloudSyncError);
      } else {
        const targetPlace = allKnownPlaces.find((p) => p.id === placeId);
        if (targetPlace) {
          void savePlaceToFirestore(firebaseUser.uid, targetPlace).catch(handleCloudSyncError);
        }
      }
    }
  };

  const handleTogglePreference = (pref: string) => {
    const nextPrefs = preferences.includes(pref)
      ? preferences.filter((item) => item !== pref)
      : [...preferences, pref];
    setPreferences(nextPrefs);
    if (firebaseUser) {
      void updateUserProfileSettings(firebaseUser.uid, { preferences: nextPrefs }).catch(
        handleCloudSyncError
      );
    }
  };

  const isOpenNowActive =
    quickFilters.includes('open_now') || filters.availability.includes('Open now');

  const handleToggleOpenNow = useCallback(() => {
    const currentlyOn =
      quickFilters.includes('open_now') || filters.availability.includes('Open now');
    if (currentlyOn) {
      setQuickFilters((prev) => prev.filter((item) => item !== 'open_now'));
      setFilters((prev) =>
        prev.availability.includes('Open now')
          ? { ...prev, availability: prev.availability.filter((item) => item !== 'Open now') }
          : prev
      );
    } else {
      setQuickFilters((prev) => (prev.includes('open_now') ? prev : [...prev, 'open_now']));
    }
  }, [quickFilters, filters.availability]);

  const handleToggleQuickFilter = (key: QuickFilterKey) => {
    if (key === 'open_now') {
      handleToggleOpenNow();
      return;
    }
    setQuickFilters((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const handleResetAllFilters = () => {
    setSearchQuery('');
    setQuickFilters([]);
    setFilters(DEFAULT_FILTERS);
  };

  const handleOpenPlaceDetails = (placeId: string, origin?: NavTab) => {
    setSelectedPlaceId(placeId);
    if (origin) {
      setReturnPage(origin);
    } else if (page === 'explore' || page === 'map' || page === 'saved') {
      setReturnPage(page);
    } else {
      setReturnPage('explore');
    }
    setPage('details');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmitCheckIn = async (
    placeId: string,
    noiseLevel: 'Very quiet' | 'Moderate' | 'Busy',
    tags: string[],
    note: string
  ) => {
    const target = allKnownPlaces.find((p) => p.id === placeId);
    const result = await submitCommunityCheckIn({
      placeId,
      placeName: target?.name,
      authorName: firebaseUser?.displayName || undefined,
      noiseLevel,
      tags,
      note,
    });

    setCheckIns((prev) => {
      if (prev.some((c) => c.id === result.checkIn.id)) return prev;
      return [result.checkIn, ...prev];
    });
    setCommunityStatuses((prev) => ({
      ...prev,
      [result.placeStatus.placeId]: result.placeStatus,
    }));

    if (firebaseUser) {
      await createFirestoreCheckIn(firebaseUser, {
        placeId,
        placeName: target?.name,
        noiseLevel,
        tags,
        note,
      }).catch(handleCloudSyncError);
    }
  };

  const handleOpenConcierge = (prompt?: string, mode?: ChatGroundingMode) => {
    if (mode) {
      setChatMode(mode);
    }
    if (prompt) {
      setPendingChatPrompt(prompt);
    }
    setPage('chat');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const livePlacesStatusLabel = isLoadingLivePlaces
    ? 'Scanning nearby spaces...'
    : livePlacesAvailable
    ? `Live Google Places · ${userLocation.label}`
    : `Sample Quiet Spaces · ${userLocation.label}`;

  const handleExploreNearbyAction = () => {
    setPage('explore');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (geolocationStatus === 'idle' || geolocationStatus === 'blocked' || geolocationStatus === 'timeout') {
      requestBrowserLocation();
    }
    void loadLivePlaces();
  };

  const activeNavTab: NavTab =
    page === 'map'
      ? 'map'
      : page === 'saved'
      ? 'saved'
      : page === 'chat'
      ? 'chat'
      : page === 'profile'
      ? 'profile'
      : page === 'details' || page === 'checkin'
      ? returnPage
      : 'explore';

  if (page === 'welcome') {
    return (
      <>
        <WelcomeScreen
          places={places}
          onExploreNearby={handleExploreNearbyAction}
          onPersonalize={() => setPage('onboarding')}
          onSeeHowItWorks={() => setIsHowItWorksOpen(true)}
          onSelectPlace={(id) => handleOpenPlaceDetails(id, 'explore')}
        />
        {isHowItWorksOpen && (
          <HowItWorksModal
            onClose={() => setIsHowItWorksOpen(false)}
            onExploreNearby={() => {
              setIsHowItWorksOpen(false);
              handleExploreNearbyAction();
            }}
          />
        )}
        <Toast message={toastMessage} />
      </>
    );
  }

  if (page === 'onboarding') {
    return (
      <>
        <OnboardingScreen
          selectedPreferences={preferences}
          onTogglePreference={handleTogglePreference}
          onContinue={() => setPage('explore')}
          onBack={() => setPage('welcome')}
        />
        <Toast message={toastMessage} />
      </>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#0B0D10] text-[#F5F8FC]">
      <Navigation
        activeTab={activeNavTab}
        savedCount={savedIds.length}
        authUser={
          firebaseUser
            ? { displayName: firebaseUser.displayName, email: firebaseUser.email }
            : null
        }
        authBusy={authBusy}
        onSignIn={() => void handleSignInWithGoogle()}
        onSelectTab={(tab) => {
          setPage(tab);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onLogoClick={() => setPage('welcome')}
        onOpenOnboarding={() => setPage('onboarding')}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {mapsQuotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}

        {page !== 'details' && (
          <div className="flex h-14 items-center justify-between border-b border-[#3A4653]/50 bg-[#0E1116]/90 px-4 backdrop-blur-md lg:hidden">
            <Logo onClick={() => setPage('welcome')} />
            <button
              type="button"
              onClick={() => setPage('onboarding')}
              className="text-xs font-medium text-[#49B8FF] hover:underline whitespace-nowrap"
            >
              Setup
            </button>
          </div>
        )}

        <main className="flex-1">
          <AnimatePresence mode="wait">
            <motion.div
              key={page + (page === 'details' ? selectedPlaceId : '')}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {page === 'explore' && (
                <ExploreDashboard
                  places={places}
                  filteredPlaces={filteredPlaces}
                  savedIds={savedIds}
                  preferences={preferences}
                  searchQuery={searchQuery}
                  quickFilters={quickFilters}
                  filters={filters}
                  userLocation={userLocation}
                  geolocationStatus={geolocationStatus}
                  isLoadingLivePlaces={isLoadingLivePlaces}
                  livePlacesStatusLabel={livePlacesStatusLabel}
                  placesError={placesError}
                  wsStatus={wsStatus}
                  activeClients={activeClients}
                  onSearchChange={setSearchQuery}
                  onToggleQuickFilter={handleToggleQuickFilter}
                  onOpenFilterPanel={() => setIsFilterOpen(true)}
                  onResetAllFilters={handleResetAllFilters}
                  onSelectPlace={(id) => handleOpenPlaceDetails(id, 'explore')}
                  onToggleSave={handleToggleSave}
                  onOpenMap={() => setPage('map')}
                  onRefreshLivePlaces={() => void loadLivePlaces()}
                  onSearchLivePlaces={(q) => void loadLivePlaces({ textQuery: q })}
                  onSearchManualLocation={(cityOrZip) =>
                    void loadLivePlaces({
                      locationQuery: cityOrZip,
                      textQuery: searchQuery.trim() || undefined,
                    })
                  }
                  onRetryGeolocation={() => {
                    requestBrowserLocation();
                    void loadLivePlaces();
                  }}
                  onDismissPlacesError={() => setPlacesError(null)}
                  onOpenConcierge={handleOpenConcierge}
                />
              )}

              {page === 'map' && (
                <MapView
                  places={places}
                  selectedPlaceId={selectedPlace?.id ?? selectedPlaceId}
                  userLocation={userLocation}
                  hasMapsProvider={hasMapsProvider}
                  placesError={placesError}
                  openNowOnly={isOpenNowActive}
                  onToggleOpenNow={handleToggleOpenNow}
                  onSelectPin={(id) => setSelectedPlaceId(id)}
                  onViewDetails={(id) => handleOpenPlaceDetails(id, 'map')}
                  onGetRide={(id) => {
                    setSelectedPlaceId(id);
                    setIsRideOpen(true);
                  }}
                />
              )}

              {page === 'details' && selectedPlace && (
                <PlaceDetails
                  place={selectedPlace}
                  isSaved={savedIds.includes(selectedPlace.id)}
                  onBack={() => setPage(returnPage)}
                  onToggleSave={handleToggleSave}
                  onGetDirections={() => setIsDirectionsOpen(true)}
                  onGetRide={() => setIsRideOpen(true)}
                  onOpenCheckIn={() => setPage('checkin')}
                  onAskConcierge={(placeName) =>
                    handleOpenConcierge(
                      `Tell me about ${placeName} — is it good for quiet focus right now, and what are similar quiet spots nearby?`,
                      'auto'
                    )
                  }
                />
              )}

              {page === 'checkin' && selectedPlace && (
                <CheckInScreen
                  place={selectedPlace}
                  onSubmitReport={handleSubmitCheckIn}
                  onBack={() => setPage('details')}
                />
              )}

              {page === 'saved' && (
                <SavedPlaces
                  savedPlaces={savedPlaces}
                  openNowOnly={isOpenNowActive}
                  onToggleOpenNow={handleToggleOpenNow}
                  isSignedIn={Boolean(firebaseUser)}
                  onSignIn={() => void handleSignInWithGoogle()}
                  onSelectPlace={(id) => handleOpenPlaceDetails(id, 'saved')}
                  onRemoveSaved={handleToggleSave}
                  onExplore={() => setPage('explore')}
                />
              )}

              {page === 'chat' && (
                <ConciergeChat
                  messages={chatMessages}
                  onMessagesChange={setChatMessages}
                  groundingMode={chatMode}
                  onGroundingModeChange={setChatMode}
                  preferences={preferences}
                  savedPlaces={savedPlaces}
                  selectedPlace={selectedPlace}
                  userLocation={userLocation}
                  pendingPrompt={pendingChatPrompt}
                  onConsumePendingPrompt={() => setPendingChatPrompt(null)}
                />
              )}

              {page === 'profile' && (
                <ProfileScreen
                  savedCount={savedIds.length}
                  checkInsCount={mergedCheckIns.length}
                  preferences={preferences}
                  notificationsEnabled={notificationsEnabled}
                  onToggleNotifications={handleToggleNotifications}
                  locationEnabled={locationEnabled}
                  userLocation={userLocation}
                  wsStatus={wsStatus}
                  activeClients={activeClients}
                  onToggleLocation={() => {
                    const next = !locationEnabled;
                    setLocationEnabled(next);
                    if (firebaseUser) {
                      void updateUserProfileSettings(firebaseUser.uid, {
                        locationEnabled: next,
                      }).catch(handleCloudSyncError);
                    }
                    showToast(next ? 'Live GPS location active.' : 'Using Downtown Plano, TX default.');
                  }}
                  quietAlertsEnabled={quietAlertsEnabled}
                  onToggleQuietAlerts={handleToggleQuietAlerts}
                  isSimulatingQuietShift={isBroadcastingShift}
                  onSimulateQuietShift={() => void handleBroadcastQuietShift()}
                  lastQuietAlertPlaceName={lastQuietAlertPlaceName}
                  onEditPreferences={() => setPage('onboarding')}
                  onShowToast={showToast}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <AnimatePresence>
        {isFilterOpen && (
          <FilterPanel
            initialFilters={{
              ...filters,
              availability:
                isOpenNowActive && !filters.availability.includes('Open now')
                  ? [...filters.availability, 'Open now']
                  : filters.availability,
            }}
            onApply={(next) => {
              const wantsOpenNow = next.availability.includes('Open now');
              setFilters(next);
              if (!wantsOpenNow) {
                setQuickFilters((prev) => prev.filter((item) => item !== 'open_now'));
              }
              setIsFilterOpen(false);
            }}
            onClose={() => setIsFilterOpen(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isDirectionsOpen && selectedPlace && (
          <DirectionsModal
            place={selectedPlace}
            userLocation={userLocation}
            hasMapsProvider={hasMapsProvider}
            onClose={() => setIsDirectionsOpen(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isRideOpen && selectedPlace && (
          <RideOptionsModal
            place={selectedPlace}
            userLocation={userLocation}
            onClose={() => setIsRideOpen(false)}
          />
        )}
      </AnimatePresence>

      <QuietAlertNotification
        alert={quietAlert}
        onViewPlace={(placeId) => {
          setQuietAlert(null);
          handleOpenPlaceDetails(placeId, 'explore');
        }}
        onDismiss={() => setQuietAlert(null)}
      />

      <Toast message={toastMessage} />
    </div>
  );
}

function MapsContextWrapper() {
  const placesLib = useMapsLibrary('places');
  return <AppContent hasMapsProvider={true} placesLib={placesLib} />;
}

export default function App() {
  if (MAPS_API_KEY) {
    return (
      <APIProvider
        apiKey={MAPS_API_KEY}
        libraries={['places', 'routes', 'marker', 'maps']}
        language="en"
        region="US"
      >
        <MapsContextWrapper />
      </APIProvider>
    );
  }

  return <AppContent hasMapsProvider={false} placesLib={null} />;
}
