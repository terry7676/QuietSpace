import React from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { ONBOARDING_PREFERENCES } from '../data/places';
import { Logo } from './Logo';

interface OnboardingScreenProps {
  selectedPreferences: string[];
  onTogglePreference: (pref: string) => void;
  onContinue: () => void;
  onBack: () => void;
}

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({
  selectedPreferences,
  onTogglePreference,
  onContinue,
  onBack,
}) => {
  return (
    <div className="min-h-screen bg-[#0B0D10] text-[#F5F8FC] flex flex-col">
      <header className="mx-auto flex w-full max-w-4xl items-center justify-between px-6 py-5">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-[#AAB6C4] transition-colors hover:bg-[#151A21] hover:text-[#F5F8FC]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back</span>
        </button>
        <Logo onClick={onBack} compact />
        <button
          type="button"
          onClick={onContinue}
          className="min-h-[44px] rounded-xl px-3 py-2 text-sm font-medium text-[#AAB6C4] transition-colors hover:text-[#F5F8FC]"
        >
          Skip
        </button>
      </header>

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center px-6 pb-16 pt-4">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-8"
        >
          <div className="space-y-3">
            <h1 className="font-display text-3xl font-semibold tracking-tight text-[#F5F8FC] sm:text-4xl [text-wrap:balance]">
              Build your perfect focus setup.
            </h1>
            <p className="max-w-xl text-base text-[#AAB6C4]">
              Tell us what matters most and we’ll personalize your recommendations.
            </p>
          </div>

          <div
            role="group"
            aria-label="Focus setup preferences"
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3"
          >
            {ONBOARDING_PREFERENCES.map((pref) => {
              const isSelected = selectedPreferences.includes(pref);
              return (
                <button
                  key={pref}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onTogglePreference(pref)}
                  className={`flex min-h-[56px] items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 text-left text-sm font-medium transition-all duration-150 ${
                    isSelected
                      ? 'border-[#49B8FF] bg-[#1683FF] text-[#F5F8FC] shadow-[0_0_24px_-4px_rgba(22,131,255,0.65)]'
                      : 'border-[#3A4653] bg-[#151A21] text-[#AAB6C4] hover:border-[#49B8FF]/50 hover:text-[#F5F8FC]'
                  }`}
                >
                  <span>{pref}</span>
                  <span
                    aria-hidden="true"
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors ${
                      isSelected
                        ? 'border-[#F5F8FC]/60 bg-[#F5F8FC]/20 text-[#F5F8FC]'
                        : 'border-[#3A4653] bg-[#0B0D10]/50 text-transparent'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" />
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-[#AAB6C4] tabular-nums">
              {selectedPreferences.length === 0
                ? 'Select any preferences, or continue with all spaces'
                : `${selectedPreferences.length} preference${selectedPreferences.length === 1 ? '' : 's'} selected`}
            </p>

            <button
              type="button"
              onClick={onContinue}
              className="electric-cta inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl px-7 py-3.5 text-sm font-semibold text-[#F5F8FC] transition-transform active:scale-[0.98] sm:w-auto whitespace-nowrap"
            >
              <span>Show my recommendations</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </motion.div>
      </main>
    </div>
  );
};
