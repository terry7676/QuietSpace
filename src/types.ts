export type PageView =
  | 'welcome'
  | 'onboarding'
  | 'explore'
  | 'map'
  | 'details'
  | 'saved'
  | 'checkin'
  | 'chat'
  | 'profile';

export type NavTab = 'explore' | 'map' | 'saved' | 'chat' | 'profile';

export type NoiseStatus = 'Very quiet' | 'Quiet' | 'Moderate' | 'Busy';

export type PriceTier = 'Free' | '$' | '$$' | '$$$';

export type SortOption = 'recent' | 'closest' | 'highest' | 'quietest';

export interface PlaceReview {
  id: string;
  author: string;
  quote: string;
  timestamp: string;
}

export interface PlacePhotoAttribution {
  displayName: string;
  uri?: string;
}

export interface Place {
  id: string;
  name: string;
  category: string;
  neighborhood: string;
  address?: string;
  description: string;
  lat?: number;
  lng?: number;
  distanceMiles: number;
  walkMinutes: number;
  rating: number;
  userRatingCount?: number;
  noiseLevel: NoiseStatus;
  wifiQuality: 'Excellent' | 'Good' | 'Fair';
  outlets: string;
  hasOutlets: boolean;
  seating: string;
  light: string;
  price: PriceTier;
  underTenDollars: boolean;
  priceRangeTag: 'Free' | 'Under $10' | '$10–$25';
  hoursLabel: string;
  isOpen: boolean;
  /** Daily hours range for curated places, e.g. "7:00 AM - 8:00 PM" or
   *  "Open 24 hours". Open/closed is computed from this against the current
   *  time — a hardcoded isOpen would freeze "Open now" wrong all day. */
  hoursRange?: string;
  /** False when Google returned no opening-hours data at all — open/closed is
   *  unknown, so the place must never count as "open now". */
  hoursKnown?: boolean;
  openLate: boolean;
  is24Hours: boolean;
  hasNaturalLight: boolean;
  hasComfortableSeating: boolean;
  hasCoffee: boolean;
  hasRestrooms: boolean;
  amenities: string[];
  liveStatusHeadline: string;
  liveStatusDetail: string;
  updatedMinutesAgo: number;
  lastUpdatedAt?: string;
  reportCount?: number;
  isLivePlace?: boolean;
  googleMapsUri?: string;
  phoneNumber?: string;
  photoAttributions?: PlacePhotoAttribution[];
  imageUrl: string;
  secondaryImageUrl?: string;
  fallbackImageUrl?: string;
  mapCoords: { x: number; y: number };
  reviews: PlaceReview[];
}

export interface AmbientMapPin {
  id: string;
  label: string;
  noiseLevel: NoiseStatus;
  x: number;
  y: number;
  linkedPlaceId: string;
}

export interface FilterState {
  noiseLevel: 'Very quiet' | 'Quiet' | 'Moderate' | 'Any';
  amenities: string[];
  distance: '0.5' | '1' | '2' | 'any';
  price: 'Free' | 'Under $10' | '$10–$25' | 'Any price';
  availability: string[];
}

export interface CheckInReport {
  id: string;
  placeId: string;
  placeName?: string;
  authorName?: string;
  noiseLevel: 'Very quiet' | 'Moderate' | 'Busy';
  tags: string[];
  note: string;
  createdAt: string;
}

/** A community member offering a seat in their car to a place. Riders join
 *  by taking a seat; the driver and riders sort out the meetup themselves. */
export interface CommunityRideOffer {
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

export interface CommunityPlaceStatus {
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

export interface QuietShiftBroadcast {
  placeId: string;
  placeName: string;
  noiseLevel: NoiseStatus;
  detail: string;
  triggeredAt: string;
}

export type WsCommunityEvent =
  | {
      type: 'init';
      checkIns: CheckInReport[];
      placeStatuses: Record<string, CommunityPlaceStatus>;
      activeClients: number;
    }
  | {
      type: 'presence';
      activeClients: number;
    }
  | {
      type: 'checkin:created';
      checkIn: CheckInReport;
      placeStatus: CommunityPlaceStatus;
      quietShiftAlert?: QuietShiftBroadcast;
    }
  | {
      type: 'ride:created';
      ride: CommunityRideOffer;
    }
  | {
      type: 'ride:joined';
      ride: CommunityRideOffer;
    };

export type GeolocationStatus =
  | 'idle'
  | 'locating'
  | 'granted'
  | 'blocked'
  | 'timeout'
  | 'manual';

export interface UserLocation {
  lat: number;
  lng: number;
  source: 'gps' | 'manual' | 'default';
  accuracyMeters?: number;
  label: string;
}

export interface RouteStepSummary {
  instruction: string;
  distanceText: string;
  durationText: string;
}

export interface LiveRouteSummary {
  placeId: string;
  travelMode: 'DRIVING' | 'WALKING';
  distanceMeters: number;
  durationSeconds: number;
  staticDurationSeconds?: number;
  trafficCondition: 'Light traffic' | 'Moderate traffic' | 'Heavy traffic';
  steps?: RouteStepSummary[];
  encodedPolyline?: string;
  source: 'routes-api' | 'estimate';
}

export type QuickFilterKey = 'quietest' | 'open_now' | 'wifi' | 'outlets' | 'under_10';

export type ChatGroundingMode = 'auto' | 'maps' | 'search' | 'fast';

export interface WebSource {
  title: string;
  uri: string;
}

export interface MapSource {
  title: string;
  uri: string;
  placeId?: string;
  reviewSnippets?: string[];
}

export interface GroundingResponse {
  text: string;
  modelUsed: string;
  toolUsed: 'googleMaps' | 'googleSearch' | 'none';
  webSources: WebSource[];
  mapSources: MapSource[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  createdAt: string;
  modelUsed?: string;
  toolUsed?: 'googleMaps' | 'googleSearch' | 'none';
  webSources?: WebSource[];
  mapSources?: MapSource[];
  error?: boolean;
}
