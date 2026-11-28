import React from 'react';
import {
  Bell,
  BellRing,
  ChevronRight,
  HelpCircle,
  MapPin,
  Moon,
  Play,
  SlidersHorizontal,
} from 'lucide-react';
import { USER_PROFILE } from '../data/places';
import { UserLocation } from '../types';
import { PlaceImage } from './PlaceImage';

interface ProfileScreenProps {
  savedCount: number;
  checkInsCount: number;
  preferences: string[];
  notificationsEnabled: boolean;
  onToggleNotifications: () => void;
  locationEnabled: boolean;
  userLocation: UserLocation;
  wsStatus: 'connecting' | 'connected' | 'reconnecting';
  activeClients: number;
  onToggleLocation: () => void;
  quietAlertsEnabled: boolean;
  onToggleQuietAlerts: () => void;
  isSimulatingQuietShift: boolean;
  onSimulateQuietShift: () => void;
  lastQuietAlertPlaceName: string | null;
  onEditPreferences: () => void;
  onShowToast: (message: string) => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  savedCount,
  checkInsCount,
  preferences,
  notificationsEnabled,
  onToggleNotifications,
  locationEnabled,
  userLocation,
  wsStatus,
  activeClients,
  onToggleLocation,
  quietAlertsEnabled,
  onToggleQuietAlerts,
  isSimulatingQuietShift,
  onSimulateQuietShift,
  lastQuietAlertPlaceName,
  onEditPreferences,
  onShowToast,
}) => {
  const displayedPreferences =
    preferences.length > 0
      ? preferences
      : ['Very quiet', 'Strong Wi-Fi', 'Natural light', 'Outlets'];

  return (
    <div className="mx-auto w-full max-w-4xl px-4 pb-24 pt-6 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">
      <header className="mb-6">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-[#F5F8FC] sm:text-3xl">
          Your profile
        </h1>
      </header>

      <div className="space-y-6">
        {/* Profile Identity Card */}
        <section className="chrome-surface rounded-3xl p-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-[#49B8FF]/50 shadow-[0_0_20px_-6px_rgba(22,131,255,0.6)]">
                <PlaceImage
                  src={USER_PROFILE.avatarUrl}
                  alt={USER_PROFILE.name}
                  eager
                  className="h-full w-full"
                />
              </div>
              <div>
                <h2 className="font-display text-xl font-semibold text-[#F5F8FC]">
                  {USER_PROFILE.name}
                </h2>
                <p className="text-sm text-[#AAB6C4]">{USER_PROFILE.subtitle}</p>
              </div>
            </div>

            <div className="inline-flex items-center gap-2 self-start rounded-xl border border-[#3A4653] bg-[#0B0D10]/80 px-3.5 py-2 text-xs font-medium text-[#49B8FF] sm:self-auto">
              <Moon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Black chrome theme active</span>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-3 gap-3 border-t border-[#3A4653]/60 pt-5">
            <div>
              <p className="font-mono text-2xl font-semibold tabular-nums text-[#F5F8FC]">
                {USER_PROFILE.placesVisited}
              </p>
              <p className="mt-0.5 text-xs text-[#AAB6C4]">Places visited</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold tabular-nums text-[#F5F8FC]">
                {USER_PROFILE.baseReviewsShared + checkInsCount}
              </p>
              <p className="mt-0.5 text-xs text-[#AAB6C4]">Reviews shared</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold tabular-nums text-[#49B8FF]">
                {savedCount}
              </p>
              <p className="mt-0.5 text-xs text-[#AAB6C4]">Saved places</p>
            </div>
          </div>
        </section>

        {/* Focus Preferences */}
        <section className="chrome-surface-subtle rounded-3xl p-6">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-lg font-semibold text-[#F5F8FC]">
              Focus preferences
            </h2>
            <button
              type="button"
              onClick={onEditPreferences}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#3A4653] bg-[#151A21] px-3.5 py-1.5 text-xs font-medium text-[#49B8FF] transition-colors hover:border-[#49B8FF]/70"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Edit</span>
            </button>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {displayedPreferences.map((pref) => (
              <span
                key={pref}
                className="rounded-xl border border-[#1683FF]/40 bg-[#1683FF]/12 px-3.5 py-2 text-xs font-medium text-[#F5F8FC]"
              >
                {pref}
              </span>
            ))}
          </div>
        </section>

        {/* App Settings */}
        <section className="chrome-surface-subtle overflow-hidden rounded-3xl">
          <div className="border-b border-[#3A4653]/60 px-6 py-4">
            <h2 className="font-display text-lg font-semibold text-[#F5F8FC]">App settings</h2>
          </div>

          <div className="divide-y divide-[#3A4653]/50">
            <div className="flex min-h-[60px] items-center justify-between gap-4 px-6 py-3">
              <div className="flex items-center gap-3">
                <Bell className="h-4 w-4 shrink-0 text-[#49B8FF]" aria-hidden="true" />
                <div>
                  <p className="text-sm font-medium text-[#F5F8FC]">Notifications</p>
                  <p className="text-xs text-[#AAB6C4]">Quiet hour alerts for saved places</p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={notificationsEnabled}
                aria-label="Toggle notifications"
                onClick={onToggleNotifications}
                className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors ${
                  notificationsEnabled
                    ? 'border-[#49B8FF] bg-[#1683FF]'
                    : 'border-[#3A4653] bg-[#0B0D10]'
                }`}
              >
                <span
                  className={`block h-5 w-5 rounded-full bg-[#F5F8FC] transition-transform ${
                    notificationsEnabled ? 'translate-x-6' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>

            <div className="px-6 py-3.5">
              <div className="flex min-h-[52px] items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <BellRing className="h-4 w-4 shrink-0 text-[#31D6C1]" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-medium text-[#F5F8FC]">Quiet space alerts</p>
                    <p className="text-xs text-[#AAB6C4]">
                      Notify when a nearby Busy place shifts to Quiet
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={quietAlertsEnabled}
                  aria-label="Toggle quiet space alerts"
                  onClick={onToggleQuietAlerts}
                  className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors ${
                    quietAlertsEnabled
                      ? 'border-[#31D6C1] bg-[#1683FF] shadow-[0_0_16px_-4px_rgba(49,214,193,0.6)]'
                      : 'border-[#3A4653] bg-[#0B0D10]'
                  }`}
                >
                  <span
                    className={`block h-5 w-5 rounded-full bg-[#F5F8FC] transition-transform ${
                      quietAlertsEnabled ? 'translate-x-6' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              {quietAlertsEnabled && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#3A4653]/80 bg-[#0B0D10]/75 px-3.5 py-2.5">
                  <div className="flex items-center gap-2 text-xs text-[#AAB6C4]">
                    <span
                      aria-hidden="true"
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        isSimulatingQuietShift
                          ? 'animate-pulse bg-[#FFB547] shadow-[0_0_8px_#FFB547]'
                          : 'bg-[#31D6C1] shadow-[0_0_8px_#31D6C1]'
                      }`}
                    />
                    <span>
                      {isSimulatingQuietShift
                        ? 'Broadcasting Busy → Quiet shift to all clients...'
                        : lastQuietAlertPlaceName
                        ? `Last alert: ${lastQuietAlertPlaceName} shifted to Quiet`
                        : wsStatus === 'connected'
                        ? `Live WebSocket connected (${activeClients} active)`
                        : 'Reconnecting to live alert stream...'}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={onSimulateQuietShift}
                    disabled={isSimulatingQuietShift}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-[#49B8FF]/50 bg-[#151A21] px-3 py-1.5 text-xs font-medium text-[#49B8FF] transition-colors hover:border-[#49B8FF] hover:text-[#F5F8FC] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <Play className="h-3 w-3" aria-hidden="true" />
                    <span>{isSimulatingQuietShift ? 'Broadcasting...' : 'Broadcast test alert'}</span>
                  </button>
                </div>
              )}
            </div>

            <div className="flex min-h-[60px] items-center justify-between gap-4 px-6 py-3">
              <div className="flex items-center gap-3">
                <MapPin className="h-4 w-4 shrink-0 text-[#49B8FF]" aria-hidden="true" />
                <div>
                  <p className="text-sm font-medium text-[#F5F8FC]">Location permissions</p>
                  <p className="text-xs text-[#AAB6C4]">
                    {userLocation.source === 'gps'
                      ? `Live GPS active (${userLocation.lat.toFixed(3)}, ${userLocation.lng.toFixed(3)})`
                      : `Using ${userLocation.label} fallback`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={locationEnabled}
                aria-label="Toggle location permissions"
                onClick={onToggleLocation}
                className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors ${
                  locationEnabled
                    ? 'border-[#49B8FF] bg-[#1683FF]'
                    : 'border-[#3A4653] bg-[#0B0D10]'
                }`}
              >
                <span
                  className={`block h-5 w-5 rounded-full bg-[#F5F8FC] transition-transform ${
                    locationEnabled ? 'translate-x-6' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>

            <div className="flex min-h-[60px] items-center justify-between gap-4 px-6 py-3">
              <div className="flex items-center gap-3">
                <Moon className="h-4 w-4 text-[#49B8FF]" aria-hidden="true" />
                <div>
                  <p className="text-sm font-medium text-[#F5F8FC]">Appearance</p>
                  <p className="text-xs text-[#AAB6C4]">Black chrome theme active</p>
                </div>
              </div>
              <span className="text-xs font-medium text-[#31D6C1]">Active</span>
            </div>

            <button
              type="button"
              onClick={() =>
                onShowToast('QuietSpace prototype ready for review. Feedback noted.')
              }
              className="flex min-h-[60px] w-full items-center justify-between gap-4 px-6 py-3 text-left transition-colors hover:bg-[#151A21]/60"
            >
              <div className="flex items-center gap-3">
                <HelpCircle className="h-4 w-4 text-[#49B8FF]" aria-hidden="true" />
                <div>
                  <p className="text-sm font-medium text-[#F5F8FC]">Help and feedback</p>
                  <p className="text-xs text-[#AAB6C4]">Share notes or report a venue update</p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-[#AAB6C4]" aria-hidden="true" />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
