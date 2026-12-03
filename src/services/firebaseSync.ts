import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, User } from '../firebase';
import { getFallbackImageForPlace } from '../data/placeImages';
import { CheckInReport, NoiseStatus, Place } from '../types';

export interface CloudUserProfile {
  uid: string;
  displayName: string;
  preferences: string[];
  notificationsEnabled: boolean;
  quietAlertsEnabled: boolean;
  locationEnabled: boolean;
}

export function sanitizeFirestoreId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || 'item';
}

function clampString(value: string | undefined, maxLen: number, fallback = ''): string {
  const trimmed = (value ?? '').trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
}

function formatIsoFromTimestamp(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate?: () => Date }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

export async function ensureAndLoadUserProfile(
  user: User,
  defaults: Omit<CloudUserProfile, 'uid' | 'displayName'>
): Promise<CloudUserProfile> {
  const safeUid = sanitizeFirestoreId(user.uid);
  const path = `users/${safeUid}`;
  const ref = doc(db, 'users', safeUid);

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  if (snap.exists()) {
    const data = snap.data();
    return {
      uid: safeUid,
      displayName: typeof data.displayName === 'string' ? data.displayName : user.displayName || 'Focus seeker',
      preferences: Array.isArray(data.preferences)
        ? data.preferences.filter((p): p is string => typeof p === 'string').slice(0, 12)
        : defaults.preferences.slice(0, 12),
      notificationsEnabled:
        typeof data.notificationsEnabled === 'boolean'
          ? data.notificationsEnabled
          : defaults.notificationsEnabled,
      quietAlertsEnabled:
        typeof data.quietAlertsEnabled === 'boolean'
          ? data.quietAlertsEnabled
          : defaults.quietAlertsEnabled,
      locationEnabled:
        typeof data.locationEnabled === 'boolean' ? data.locationEnabled : defaults.locationEnabled,
    };
  }

  const displayName = clampString(user.displayName || user.email?.split('@')[0], 80, 'Focus seeker');
  const boundedPrefs = defaults.preferences
    .map((p) => clampString(p, 40))
    .filter(Boolean)
    .slice(0, 12);

  const payload = {
    uid: safeUid,
    displayName,
    preferences: boundedPrefs,
    notificationsEnabled: defaults.notificationsEnabled,
    quietAlertsEnabled: defaults.quietAlertsEnabled,
    locationEnabled: defaults.locationEnabled,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }

  return {
    uid: safeUid,
    displayName,
    preferences: boundedPrefs,
    notificationsEnabled: defaults.notificationsEnabled,
    quietAlertsEnabled: defaults.quietAlertsEnabled,
    locationEnabled: defaults.locationEnabled,
  };
}

export function subscribeUserProfile(
  uid: string,
  onProfile: (profile: CloudUserProfile) => void
): () => void {
  const safeUid = sanitizeFirestoreId(uid);
  const path = `users/${safeUid}`;
  const ref = doc(db, 'users', safeUid);

  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data();
      onProfile({
        uid: safeUid,
        displayName: typeof data.displayName === 'string' ? data.displayName : 'Focus seeker',
        preferences: Array.isArray(data.preferences)
          ? data.preferences.filter((p): p is string => typeof p === 'string').slice(0, 12)
          : [],
        notificationsEnabled: Boolean(data.notificationsEnabled),
        quietAlertsEnabled: Boolean(data.quietAlertsEnabled),
        locationEnabled: Boolean(data.locationEnabled),
      });
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, path);
    }
  );
}

export async function updateUserProfileSettings(
  uid: string,
  updates: Partial<Omit<CloudUserProfile, 'uid'>>
): Promise<void> {
  const safeUid = sanitizeFirestoreId(uid);
  const path = `users/${safeUid}`;
  const ref = doc(db, 'users', safeUid);

  const cleanUpdate: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (typeof updates.displayName === 'string') {
    cleanUpdate.displayName = clampString(updates.displayName, 80, 'Focus seeker');
  }
  if (Array.isArray(updates.preferences)) {
    cleanUpdate.preferences = updates.preferences
      .map((p) => clampString(p, 40))
      .filter(Boolean)
      .slice(0, 12);
  }
  if (typeof updates.notificationsEnabled === 'boolean') {
    cleanUpdate.notificationsEnabled = updates.notificationsEnabled;
  }
  if (typeof updates.quietAlertsEnabled === 'boolean') {
    cleanUpdate.quietAlertsEnabled = updates.quietAlertsEnabled;
  }
  if (typeof updates.locationEnabled === 'boolean') {
    cleanUpdate.locationEnabled = updates.locationEnabled;
  }

  try {
    await updateDoc(ref, cleanUpdate);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function subscribeSavedPlaces(
  uid: string,
  onSavedPlaces: (places: Place[]) => void
): () => void {
  const safeUid = sanitizeFirestoreId(uid);
  const path = `users/${safeUid}/savedPlaces`;
  const q = query(collection(db, 'users', safeUid, 'savedPlaces'), where('ownerId', '==', safeUid));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: Array<{ place: Place; createdAtMs: number }> = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        const placeId = typeof d.placeId === 'string' ? d.placeId : docSnap.id;
        const noiseRaw = String(d.noiseLevel || 'Quiet');
        const noiseLevel: NoiseStatus =
          noiseRaw === 'Very quiet' ||
          noiseRaw === 'Quiet' ||
          noiseRaw === 'Moderate' ||
          noiseRaw === 'Busy'
            ? noiseRaw
            : 'Quiet';

        const createdAtIso = formatIsoFromTimestamp(d.createdAt);
        const createdAtMs = Date.parse(createdAtIso) || 0;

        items.push({
          createdAtMs,
          place: {
            id: placeId,
            name: typeof d.name === 'string' ? d.name : 'Saved focus space',
            category: typeof d.category === 'string' ? d.category : 'Quiet workspace',
            neighborhood: typeof d.neighborhood === 'string' ? d.neighborhood : 'Nearby',
            address: typeof d.address === 'string' ? d.address : undefined,
            description: 'Saved to your QuietSpace cloud focus list.',
            distanceMiles: typeof d.distanceMiles === 'number' ? d.distanceMiles : 0.5,
            walkMinutes: Math.max(2, Math.round((typeof d.distanceMiles === 'number' ? d.distanceMiles : 0.5) * 19)),
            rating: typeof d.rating === 'number' ? d.rating : 4.6,
            noiseLevel,
            wifiQuality: 'Excellent',
            outlets: 'Available',
            hasOutlets: true,
            seating: 'Workspace seating',
            light: 'Natural light',
            price: '$',
            underTenDollars: true,
            priceRangeTag: 'Under $10',
            hoursLabel: typeof d.hoursLabel === 'string' ? d.hoursLabel : 'Open now',
            isOpen: typeof d.isOpen === 'boolean' ? d.isOpen : true,
            openLate: false,
            is24Hours: false,
            hasNaturalLight: true,
            hasComfortableSeating: true,
            hasCoffee: true,
            hasRestrooms: true,
            amenities: ['Strong Wi-Fi', 'Outlets', 'Comfortable seating'],
            liveStatusHeadline: `${noiseLevel} right now`,
            liveStatusDetail: 'Synced from your QuietSpace account',
            updatedMinutesAgo: 1,
            imageUrl:
              typeof d.imageUrl === 'string' && d.imageUrl.length > 0
                ? d.imageUrl
                : getFallbackImageForPlace(
                    `${typeof d.category === 'string' ? d.category : ''} ${typeof d.name === 'string' ? d.name : ''}`
                  ),
            fallbackImageUrl: getFallbackImageForPlace(
              `${typeof d.category === 'string' ? d.category : ''} ${typeof d.name === 'string' ? d.name : ''}`
            ),
            mapCoords: { x: 50, y: 50 },
            reviews: [],
          },
        });
      });

      items.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onSavedPlaces(items.map((item) => item.place));
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export async function savePlaceToFirestore(uid: string, place: Place): Promise<void> {
  const safeUid = sanitizeFirestoreId(uid);
  const safePlaceId = sanitizeFirestoreId(place.id);
  const path = `users/${safeUid}/savedPlaces/${safePlaceId}`;
  const ref = doc(db, 'users', safeUid, 'savedPlaces', safePlaceId);

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      return;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  const clampedRating = Math.min(5, Math.max(0, Number(place.rating) || 4.5));
  const clampedDistance = Math.min(500, Math.max(0, Number(place.distanceMiles) || 0.5));
  const safeImage = clampString(place.imageUrl, 1200);

  const payload: Record<string, unknown> = {
    ownerId: safeUid,
    placeId: safePlaceId,
    name: clampString(place.name, 160, 'Quiet Space'),
    category: clampString(place.category, 80, 'Workspace'),
    neighborhood: clampString(place.neighborhood, 120, 'Nearby'),
    noiseLevel: place.noiseLevel,
    rating: clampedRating,
    distanceMiles: clampedDistance,
    hoursLabel: clampString(place.hoursLabel, 160, 'Open now'),
    isOpen: Boolean(place.isOpen),
    createdAt: serverTimestamp(),
  };

  if (place.address?.trim()) {
    payload.address = clampString(place.address, 240);
  }
  if (safeImage) {
    payload.imageUrl = safeImage;
  }

  try {
    await setDoc(ref, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function removeSavedPlaceFromFirestore(uid: string, placeId: string): Promise<void> {
  const safeUid = sanitizeFirestoreId(uid);
  const safePlaceId = sanitizeFirestoreId(placeId);
  const path = `users/${safeUid}/savedPlaces/${safePlaceId}`;
  const ref = doc(db, 'users', safeUid, 'savedPlaces', safePlaceId);

  try {
    await deleteDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeCommunityCheckIns(
  onCheckIns: (reports: CheckInReport[]) => void
): () => void {
  const path = 'checkIns';
  const q = query(collection(db, 'checkIns'), where('visibility', '==', 'public'), limit(100));

  return onSnapshot(
    q,
    (snapshot) => {
      const list: CheckInReport[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        const noise =
          d.noiseLevel === 'Very quiet' || d.noiseLevel === 'Moderate' || d.noiseLevel === 'Busy'
            ? d.noiseLevel
            : 'Moderate';

        list.push({
          id: docSnap.id,
          placeId: typeof d.placeId === 'string' ? d.placeId : '',
          placeName: typeof d.placeName === 'string' ? d.placeName : undefined,
          authorName: typeof d.authorName === 'string' ? d.authorName : 'Community Member',
          noiseLevel: noise,
          tags: Array.isArray(d.tags)
            ? d.tags.filter((t): t is string => typeof t === 'string').slice(0, 10)
            : [],
          note: typeof d.note === 'string' ? d.note : '',
          createdAt: formatIsoFromTimestamp(d.createdAt),
        });
      });

      list.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      onCheckIns(list);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export async function createFirestoreCheckIn(
  user: User,
  input: {
    placeId: string;
    placeName?: string;
    noiseLevel: 'Very quiet' | 'Moderate' | 'Busy';
    tags: string[];
    note: string;
  }
): Promise<void> {
  const safeUid = sanitizeFirestoreId(user.uid);
  const safePlaceId = sanitizeFirestoreId(input.placeId);
  const checkInId = `chk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `checkIns/${checkInId}`;
  const ref = doc(db, 'checkIns', checkInId);

  const boundedTags = input.tags
    .map((t) => clampString(t, 60))
    .filter(Boolean)
    .slice(0, 10);

  const payload = {
    authorId: safeUid,
    authorName: clampString(user.displayName || user.email?.split('@')[0], 80, 'Community Member'),
    placeId: safePlaceId,
    placeName: clampString(input.placeName, 160, 'Quiet Space'),
    noiseLevel: input.noiseLevel,
    tags: boundedTags,
    note: clampString(input.note, 400, ''),
    visibility: 'public',
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}
