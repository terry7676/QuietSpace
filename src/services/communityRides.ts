import { CommunityRideOffer } from '../types';

export async function fetchRidesForPlace(
  placeId: string
): Promise<CommunityRideOffer[]> {
  const res = await fetch(
    `/api/community/rides?placeId=${encodeURIComponent(placeId)}`
  );
  if (!res.ok) {
    throw new Error('Failed to load ride offers.');
  }
  const data = (await res.json()) as { rides?: CommunityRideOffer[] };
  return Array.isArray(data.rides) ? data.rides : [];
}

export async function offerRide(payload: {
  placeId: string;
  placeName?: string;
  driverName?: string;
  departsAt: string;
  seatsTotal: number;
  pickupArea: string;
  note?: string;
}): Promise<CommunityRideOffer> {
  const res = await fetch('/api/community/rides', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as {
    ride?: CommunityRideOffer;
    error?: string;
  };
  if (!res.ok || !data.ride) {
    throw new Error(data.error || 'Unable to offer a ride.');
  }
  return data.ride;
}

export async function joinRide(
  rideId: string,
  riderName?: string
): Promise<CommunityRideOffer> {
  const res = await fetch(
    `/api/community/rides/${encodeURIComponent(rideId)}/join`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ riderName: riderName || undefined }),
    }
  );
  const data = (await res.json()) as {
    ride?: CommunityRideOffer;
    error?: string;
  };
  if (!res.ok || !data.ride) {
    throw new Error(data.error || 'Unable to join this ride.');
  }
  return data.ride;
}
