import React from 'react';
import {
  Bookmark,
  Cloud,
  Compass,
  LogIn,
  Map as MapIcon,
  MessageSquareText,
  SlidersHorizontal,
  User,
} from 'lucide-react';
import { NavTab } from '../types';
import { Logo } from './Logo';

interface NavigationProps {
  activeTab: NavTab;
  savedCount: number;
  authUser?: {
    displayName: string | null;
    email: string | null;
  } | null;
  authBusy?: boolean;
  onSignIn?: () => void;
  onSelectTab: (tab: NavTab) => void;
  onLogoClick: () => void;
  onOpenOnboarding: () => void;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'explore', label: 'Explore', icon: Compass },
  { id: 'map', label: 'Map', icon: MapIcon },
  { id: 'saved', label: 'Saved', icon: Bookmark },
  { id: 'chat', label: 'Concierge', icon: MessageSquareText },
  { id: 'profile', label: 'Profile', icon: User },
];

export const Navigation: React.FC<NavigationProps> = ({
  activeTab,
  savedCount,
  authUser,
  authBusy = false,
  onSignIn,
  onSelectTab,
  onLogoClick,
  onOpenOnboarding,
}) => {
  return (
    <>
      {/* Desktop Left Sidebar */}
      <aside
        aria-label="Primary navigation"
        className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:justify-between border-r border-[#3A4653]/60 bg-[#0E1116] px-5 py-6"
      >
        <div className="space-y-8">
          <div className="px-1">
            <Logo onClick={onLogoClick} />
          </div>

          <nav className="space-y-1.5" aria-label="Main sections">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`group flex w-full min-h-[44px] items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-150 whitespace-nowrap ${
                    isActive
                      ? 'bg-[#1683FF]/15 text-[#F5F8FC] border border-[#1683FF]/50 shadow-[0_0_20px_-6px_rgba(22,131,255,0.65)]'
                      : 'text-[#AAB6C4] border border-transparent hover:bg-[#151A21] hover:text-[#F5F8FC]'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon
                      className={`h-4 w-4 shrink-0 transition-colors ${
                        isActive ? 'text-[#49B8FF]' : 'text-[#AAB6C4] group-hover:text-[#F5F8FC]'
                      }`}
                    />
                    <span>{item.label}</span>
                  </span>
                  {item.id === 'saved' && (
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        isActive ? 'text-[#49B8FF]' : 'text-[#AAB6C4]'
                      }`}
                    >
                      {savedCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2.5 border-t border-[#3A4653]/50 pt-5">
          {authUser ? (
            <button
              type="button"
              onClick={() => onSelectTab('profile')}
              className="flex w-full min-h-[44px] items-center justify-between gap-2 rounded-xl border border-[#31D6C1]/40 bg-[#151A21] px-3.5 py-2 text-left text-xs transition-colors hover:border-[#31D6C1]"
            >
              <span className="min-w-0">
                <span className="block truncate font-medium text-[#F5F8FC]">
                  {authUser.displayName || authUser.email || 'Signed in'}
                </span>
                <span className="block text-[10px] text-[#31D6C1]">Firebase sync active</span>
              </span>
              <Cloud className="h-4 w-4 shrink-0 text-[#31D6C1]" aria-hidden="true" />
            </button>
          ) : (
            onSignIn && (
              <button
                type="button"
                onClick={onSignIn}
                disabled={authBusy}
                className="flex w-full min-h-[44px] items-center gap-3 rounded-xl border border-[#49B8FF]/50 bg-[#1683FF]/12 px-3.5 py-2.5 text-xs font-medium text-[#F5F8FC] transition-colors hover:border-[#49B8FF] hover:bg-[#1683FF]/20 disabled:opacity-60"
              >
                <LogIn className="h-4 w-4 shrink-0 text-[#49B8FF]" aria-hidden="true" />
                <span className="whitespace-nowrap">
                  {authBusy ? 'Signing in...' : 'Sign in with Google'}
                </span>
              </button>
            )
          )}

          <button
            type="button"
            onClick={onOpenOnboarding}
            className="flex w-full min-h-[44px] items-center gap-3 rounded-xl border border-[#3A4653]/70 bg-[#151A21] px-3.5 py-2.5 text-xs font-medium text-[#AAB6C4] transition-colors hover:border-[#49B8FF]/50 hover:text-[#F5F8FC]"
          >
            <SlidersHorizontal className="h-4 w-4 shrink-0 text-[#49B8FF]" aria-hidden="true" />
            <span className="whitespace-nowrap">Edit focus setup</span>
          </button>
        </div>
      </aside>

      {/* Mobile & Tablet Bottom Navigation (compact <= 64px to respect 15% cap) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#3A4653]/80 bg-[#0E1218]/92 backdrop-blur-md lg:hidden"
      >
        <div className="mx-auto grid h-16 max-w-lg grid-cols-5 items-center px-1 sm:px-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                aria-label={item.id === 'saved' ? `Saved (${savedCount})` : item.label}
                className={`relative flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl px-2 py-1.5 transition-colors duration-150 ${
                  isActive ? 'text-[#49B8FF]' : 'text-[#AAB6C4] hover:text-[#F5F8FC]'
                }`}
              >
                <span className="relative">
                  <Icon className="h-5 w-5" />
                  {item.id === 'saved' && savedCount > 0 && (
                    <span className="absolute -right-2.5 -top-1.5 font-mono text-[10px] font-medium tabular-nums text-[#49B8FF]">
                      {savedCount}
                    </span>
                  )}
                </span>
                <span className="text-[11px] font-medium tracking-tight whitespace-nowrap">
                  {item.label}
                </span>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0.5 h-0.5 w-6 rounded-full bg-[#1683FF] shadow-[0_0_10px_#49B8FF]"
                  />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
