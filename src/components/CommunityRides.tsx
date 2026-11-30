import React, { useEffect, useState } from 'react';
import {
  Car,
  Check,
  Clock,
  Loader2,
  MapPin,
  Plus,
  Users,
} from 'lucide-react';
import { CommunityRideOffer, Place } from '../types';
import {
  fetchRidesForPlace,
  joinRide,
  offerRide,
} from '../services/communityRides';

const RIDER_NAME_KEY = 'quietspace_rider_name_v1';
const JOINED_RIDES_KEY = 'quietspace_joined_rides_v1';

function readStoredName(): string {
  try {
    return window.localStorage.getItem(RIDER_NAME_KEY) || '';
  } catch {
    return '';
  }
}

function readJoinedIds(): string[] {
  try {
    const raw = window.localStorage.getItem(JOINED_RIDES_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === 'string')
      : [];
  } catch {
    return [];
  }
}

function toLocalInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatDeparts(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const now = new Date();
  const startOfDay = (x: Date) =>
    new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const dayDiff = Math.round(
    (startOfDay(d) - startOfDay(now)) / (24 * 60 * 60 * 1000)
  );
  const time = d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  if (dayDiff === 0) return `Today, ${time}`;
  if (dayDiff === 1) return `Tomorrow, ${time}`;
  return `${d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })}, ${time}`;
}

const inputClass =
  'w-full rounded-xl border border-[#3A4653] bg-[#0B0D10] px-3.5 py-2.5 text-sm text-[#F5F8FC] placeholder:text-[#AAB6C4]/60 outline-none transition-colors focus:border-[#49B8FF] [color-scheme:dark]';

/** Community ride board for one place: members post that they are driving
 *  to this place at a time, and anyone nearby who needs a ride joins a seat. */
export const CommunityRides: React.FC<{ place: Place }> = ({ place }) => {
  const [rides, setRides] = useState<CommunityRideOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [driverName, setDriverName] = useState<string>(() => readStoredName());
  const [departsAt, setDepartsAt] = useState<string>(() =>
    toLocalInputValue(new Date(Date.now() + 60 * 60 * 1000))
  );
  const [seats, setSeats] = useState<number>(2);
  const [pickupArea, setPickupArea] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joinedIds, setJoinedIds] = useState<string[]>(() => readJoinedIds());

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    setShowForm(false);
    setFormError(null);
    setFormSuccess(null);
    fetchRidesForPlace(place.id)
      .then((list) => {
        if (active) setRides(list);
      })
      .catch(() => {
        if (active) setLoadError('Could not load ride offers right now.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [place.id]);

  const handleOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);
    const departsMs = Date.parse(departsAt);
    if (!departsAt || Number.isNaN(departsMs)) {
      setFormError('Pick a departure time.');
      return;
    }
    if (departsMs < Date.now()) {
      setFormError('Departure time has to be in the future.');
      return;
    }
    if (!pickupArea.trim()) {
      setFormError('Add a pickup area so riders know where to meet you.');
      return;
    }
    setSubmitting(true);
    try {
      const ride = await offerRide({
        placeId: place.id,
        placeName: place.name,
        driverName: driverName.trim() || undefined,
        departsAt: new Date(departsMs).toISOString(),
        seatsTotal: Math.min(6, Math.max(1, seats)),
        pickupArea: pickupArea.trim(),
        note: note.trim() || undefined,
      });
      try {
        if (driverName.trim()) {
          window.localStorage.setItem(RIDER_NAME_KEY, driverName.trim());
        }
      } catch {
        // Name just won't be remembered; the offer still posted.
      }
      setRides((prev) => [ride, ...prev]);
      setShowForm(false);
      setPickupArea('');
      setNote('');
      setDepartsAt(toLocalInputValue(new Date(Date.now() + 60 * 60 * 1000)));
      setFormSuccess(
        `You're on the board — riders can now join your ride to ${place.name}.`
      );
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to offer a ride.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoin = async (ride: CommunityRideOffer) => {
    setJoinError(null);
    setJoiningId(ride.id);
    try {
      const updated = await joinRide(
        ride.id,
        driverName.trim() || undefined
      );
      setRides((prev) => prev.map((r) => (r.id === ride.id ? updated : r)));
      setJoinedIds((prev) => {
        const next = [...prev, ride.id];
        try {
          window.localStorage.setItem(JOINED_RIDES_KEY, JSON.stringify(next));
        } catch {
          // Joined state just won't survive a refresh.
        }
        return next;
      });
    } catch (err) {
      setJoinError(
        err instanceof Error ? err.message : 'Unable to join this ride.'
      );
    } finally {
      setJoiningId(null);
    }
  };

  return (
    <section aria-labelledby="details-rides-heading" className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2
          id="details-rides-heading"
          className="font-display text-lg font-semibold text-[#F5F8FC]"
        >
          Community rides
        </h2>
        <span className="font-mono text-xs tabular-nums text-[#AAB6C4]">
          {rides.length} {rides.length === 1 ? 'offer' : 'offers'}
        </span>
      </div>

      <p className="text-xs leading-relaxed text-[#AAB6C4]">
        Heading to {place.name}? Catch a ride with someone going the same way
        — or offer a seat if you&apos;re driving. Rides are between members:
        agree on a meetup spot yourselves. No payments in the app.
      </p>

      {formSuccess && (
        <p className="rounded-xl border border-[#31D6C1]/50 bg-[#31D6C1]/10 px-3.5 py-2.5 text-xs text-[#31D6C1]">
          {formSuccess}
        </p>
      )}
      {joinError && (
        <p className="rounded-xl border border-[#FF5C64]/50 bg-[#FF5C64]/10 px-3.5 py-2.5 text-xs text-[#FF5C64]">
          {joinError}
        </p>
      )}

      {loading ? (
        <p className="flex items-center gap-2 text-xs text-[#AAB6C4]">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#49B8FF]" aria-hidden="true" />
          Loading ride offers…
        </p>
      ) : loadError ? (
        <p className="rounded-xl border border-[#FF5C64]/50 bg-[#FF5C64]/10 px-3.5 py-2.5 text-xs text-[#FF5C64]">
          {loadError}
        </p>
      ) : rides.length === 0 ? (
        <div className="chrome-surface-subtle rounded-2xl p-5 text-center">
          <Car className="mx-auto h-5 w-5 text-[#49B8FF]" aria-hidden="true" />
          <p className="mt-2 text-sm text-[#F5F8FC]">
            No rides offered to {place.name} yet.
          </p>
          <p className="mt-1 text-xs text-[#AAB6C4]">
            Be the first to offer a seat.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {rides.map((ride) => {
            const seatsLeft = ride.seatsTotal - ride.seatsTaken;
            const joined = joinedIds.includes(ride.id);
            const full = seatsLeft <= 0;
            return (
              <div
                key={ride.id}
                className="chrome-surface-subtle flex flex-col justify-between gap-3 rounded-2xl p-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-[#F5F8FC]">
                      {ride.driverName}
                    </p>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                        full
                          ? 'border-[#FF5C64]/50 bg-[#FF5C64]/10 text-[#FF5C64]'
                          : 'border-[#31D6C1]/50 bg-[#31D6C1]/10 text-[#31D6C1]'
                      }`}
                    >
                      <Users className="h-3 w-3" aria-hidden="true" />
                      {full
                        ? 'Full'
                        : `${seatsLeft} of ${ride.seatsTotal} ${
                            seatsLeft === 1 ? 'seat' : 'seats'
                          } left`}
                    </span>
                  </div>
                  <p className="flex items-center gap-1.5 text-xs text-[#AAB6C4]">
                    <Clock className="h-3.5 w-3.5 shrink-0 text-[#49B8FF]" aria-hidden="true" />
                    Departs {formatDeparts(ride.departsAt)}
                  </p>
                  <p className="flex items-center gap-1.5 text-xs text-[#AAB6C4]">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-[#49B8FF]" aria-hidden="true" />
                    Pickup: {ride.pickupArea}
                  </p>
                  {ride.note && (
                    <p className="text-xs leading-relaxed text-[#F5F8FC]">
                      “{ride.note}”
                    </p>
                  )}
                  {ride.riders.length > 0 && (
                    <p className="text-[11px] text-[#AAB6C4]">
                      Riding along: {ride.riders.join(', ')}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={full || joined || joiningId === ride.id}
                  onClick={() => void handleJoin(ride)}
                  className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all ${
                    joined
                      ? 'border border-[#31D6C1]/60 bg-[#31D6C1]/15 text-[#31D6C1]'
                      : full
                      ? 'border border-[#3A4653] bg-[#151A21] text-[#AAB6C4] opacity-60'
                      : 'electric-cta text-[#F5F8FC] active:scale-[0.98]'
                  }`}
                >
                  {joiningId === ride.id ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Joining…</span>
                    </>
                  ) : joined ? (
                    <>
                      <Check className="h-4 w-4" aria-hidden="true" />
                      <span>You&apos;re in</span>
                    </>
                  ) : full ? (
                    <span>Full</span>
                  ) : (
                    <>
                      <Car className="h-4 w-4" aria-hidden="true" />
                      <span>Count me in</span>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {showForm ? (
        <form
          onSubmit={handleOffer}
          className="chrome-surface-subtle space-y-3 rounded-2xl p-5"
        >
          <p className="font-display text-base font-semibold text-[#F5F8FC]">
            Offer a ride to {place.name}
          </p>
          {formError && (
            <p className="rounded-xl border border-[#FF5C64]/50 bg-[#FF5C64]/10 px-3.5 py-2.5 text-xs text-[#FF5C64]">
              {formError}
            </p>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#AAB6C4]">
                Your first name
              </span>
              <input
                type="text"
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                placeholder="First name"
                maxLength={48}
                className={inputClass}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#AAB6C4]">
                Departure time
              </span>
              <input
                type="datetime-local"
                value={departsAt}
                onChange={(e) => setDepartsAt(e.target.value)}
                required
                className={inputClass}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#AAB6C4]">
                Seats available
              </span>
              <input
                type="number"
                value={seats}
                onChange={(e) =>
                  setSeats(Math.min(6, Math.max(1, Number(e.target.value) || 1)))
                }
                min={1}
                max={6}
                required
                className={inputClass}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#AAB6C4]">
                Pickup area
              </span>
              <input
                type="text"
                value={pickupArea}
                onChange={(e) => setPickupArea(e.target.value)}
                placeholder="e.g. Near Legacy West"
                maxLength={80}
                required
                className={inputClass}
              />
            </label>
          </div>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#AAB6C4]">
              Note <span className="text-[#AAB6C4]/60">(optional)</span>
            </span>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Leaving after lunch, quiet car, room for a laptop bag"
              maxLength={200}
              className={inputClass}
            />
          </label>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <button
              type="submit"
              disabled={submitting}
              className="electric-cta inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-[#F5F8FC] transition-transform active:scale-[0.98] disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Posting…</span>
                </>
              ) : (
                <>
                  <Car className="h-4 w-4" aria-hidden="true" />
                  <span>Post my ride</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setFormError(null);
              }}
              className="min-h-[46px] rounded-xl border border-[#3A4653] bg-[#151A21] px-5 py-2.5 text-sm font-medium text-[#AAB6C4] transition-colors hover:border-[#49B8FF]/50 hover:text-[#F5F8FC]"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setShowForm(true)}
          className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-[#3A4653] bg-[#151A21] px-4 py-2.5 text-sm font-medium text-[#F5F8FC] transition-colors hover:border-[#49B8FF]/60"
        >
          <Plus className="h-4 w-4 text-[#49B8FF]" aria-hidden="true" />
          <span>Offer a ride to {place.name}</span>
        </button>
      )}
    </section>
  );
};
