import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, CheckCircle2, Flame, Loader2, Volume2, VolumeX } from 'lucide-react';
import { Place } from '../types';

interface CheckInScreenProps {
  place: Place;
  onSubmitReport: (
    placeId: string,
    noiseLevel: 'Very quiet' | 'Moderate' | 'Busy',
    tags: string[],
    note: string
  ) => Promise<void> | void;
  onBack: () => void;
}

const NOISE_CHOICES: {
  value: 'Very quiet' | 'Moderate' | 'Busy';
  description: string;
  color: string;
  selectedStyle: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
}[] = [
  {
    value: 'Very quiet',
    description: 'Ideal for deep study or reading',
    color: '#31D6C1',
    selectedStyle:
      'border-[#31D6C1] bg-[#31D6C1]/15 text-[#F5F8FC] shadow-[0_0_22px_-6px_rgba(49,214,193,0.65)]',
    icon: VolumeX,
  },
  {
    value: 'Moderate',
    description: 'Soft ambient chatter or music',
    color: '#FFB547',
    selectedStyle:
      'border-[#FFB547] bg-[#FFB547]/15 text-[#F5F8FC] shadow-[0_0_22px_-6px_rgba(255,181,71,0.65)]',
    icon: Volume2,
  },
  {
    value: 'Busy',
    description: 'Lively atmosphere, harder to focus',
    color: '#FF5C64',
    selectedStyle:
      'border-[#FF5C64] bg-[#FF5C64]/15 text-[#F5F8FC] shadow-[0_0_22px_-6px_rgba(255,92,100,0.65)]',
    icon: Flame,
  },
];

const FEEDBACK_TAGS = [
  'Plenty of seating',
  'Some seating available',
  'No seating available',
  'Strong Wi-Fi',
  'Weak Wi-Fi',
  'Outlets available',
  'Limited outlets',
];

export const CheckInScreen: React.FC<CheckInScreenProps> = ({
  place,
  onSubmitReport,
  onBack,
}) => {
  const [noiseLevel, setNoiseLevel] = useState<'Very quiet' | 'Moderate' | 'Busy'>('Very quiet');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await onSubmitReport(place.id, noiseLevel, selectedTags, note.trim());
      setSubmitted(true);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to save live check-in right now.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="mx-auto flex min-h-[75vh] w-full max-w-xl flex-col items-center justify-center px-6 py-12 text-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="chrome-surface w-full rounded-3xl p-8 sm:p-10"
        >
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#31D6C1]/40 bg-[#31D6C1]/15 text-[#31D6C1] shadow-[0_0_24px_-4px_rgba(49,214,193,0.45)]">
            <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
          </div>
          <h1 className="font-display text-2xl font-semibold text-[#F5F8FC]">
            Thanks for helping the community.
          </h1>
          <p className="mt-2.5 text-sm text-[#AAB6C4]">
            Your report was added to {place.name}.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="electric-cta mt-7 min-h-[48px] w-full rounded-xl px-6 py-3 text-sm font-semibold text-[#F5F8FC] transition-transform active:scale-[0.98]"
          >
            Back to place
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-28 pt-6 sm:px-6 lg:py-8">
      <button
        type="button"
        onClick={onBack}
        className="mb-6 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#3A4653] bg-[#151A21] px-3.5 py-2 text-sm font-medium text-[#AAB6C4] transition-colors hover:border-[#49B8FF]/60 hover:text-[#F5F8FC]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to {place.name}</span>
      </button>

      <form onSubmit={handleSubmit} className="space-y-8">
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#F5F8FC] sm:text-3xl">
            How is it here right now?
          </h1>
          <p className="text-sm text-[#AAB6C4]">
            Your update helps other people find their focus.
          </p>
        </div>

        {/* Three Large Noise Level Choices */}
        <fieldset className="space-y-3">
          <legend className="text-sm font-medium text-[#F5F8FC]">Current noise level</legend>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {NOISE_CHOICES.map((choice) => {
              const Icon = choice.icon;
              const isSelected = noiseLevel === choice.value;
              return (
                <button
                  key={choice.value}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setNoiseLevel(choice.value)}
                  className={`flex min-h-[92px] flex-col items-start justify-between rounded-2xl border p-4 text-left transition-all ${
                    isSelected
                      ? choice.selectedStyle
                      : 'border-[#3A4653] bg-[#151A21] text-[#AAB6C4] hover:border-[#49B8FF]/50 hover:text-[#F5F8FC]'
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <Icon
                      className="h-5 w-5"
                      style={{ color: choice.color }}
                      aria-hidden="true"
                    />
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: choice.color }}
                      aria-hidden="true"
                    />
                  </div>
                  <div className="mt-3">
                    <p
                      className="font-display text-base font-semibold"
                      style={{ color: isSelected ? choice.color : '#F5F8FC' }}
                    >
                      {choice.value}
                    </p>
                    <p className="mt-0.5 text-xs text-[#AAB6C4]">{choice.description}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* Optional Feedback Choices */}
        <fieldset className="space-y-3">
          <legend className="text-sm font-medium text-[#F5F8FC]">
            Seating, Wi-Fi &amp; outlet conditions (optional)
          </legend>
          <div className="flex flex-wrap gap-2">
            {FEEDBACK_TAGS.map((tag) => {
              const isSelected = selectedTags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => toggleTag(tag)}
                  className={`min-h-[42px] rounded-xl border px-4 py-2 text-xs font-medium transition-all ${
                    isSelected
                      ? 'border-[#49B8FF] bg-[#1683FF] text-[#F5F8FC] shadow-[0_0_16px_-4px_rgba(22,131,255,0.6)]'
                      : 'border-[#3A4653] bg-[#151A21] text-[#AAB6C4] hover:border-[#49B8FF]/50 hover:text-[#F5F8FC]'
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* Optional Note */}
        <div className="space-y-2">
          <label htmlFor="checkin-note" className="block text-sm font-medium text-[#F5F8FC]">
            Add a note
          </label>
          <textarea
            id="checkin-note"
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Share a quick tip about seating, outlets, or atmosphere..."
            className="w-full rounded-2xl border border-[#3A4653] bg-[#151A21] px-4 py-3 text-sm text-[#F5F8FC] placeholder:text-[#AAB6C4]/65 focus:border-[#49B8FF] focus:outline-none"
          />
        </div>

        {submitError && (
          <div className="rounded-2xl border border-[#FF5C64]/50 bg-[#FF5C64]/10 px-4 py-3 text-xs text-[#FF5C64]">
            {submitError}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="electric-cta inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl px-6 py-3.5 text-sm font-semibold text-[#F5F8FC] transition-transform active:scale-[0.98] disabled:opacity-60"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          <span>{submitting ? 'Broadcasting live update...' : 'Submit live update'}</span>
        </button>
      </form>
    </div>
  );
};
