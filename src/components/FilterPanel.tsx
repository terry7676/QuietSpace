import React, { useState } from 'react';
import { motion } from 'motion/react';
import { X } from 'lucide-react';
import { DEFAULT_FILTERS } from '../data/places';
import { FilterState } from '../types';
import { countActiveFilters } from '../utils/noise';

interface FilterPanelProps {
  initialFilters: FilterState;
  onApply: (filters: FilterState) => void;
  onClose: () => void;
}

const NOISE_OPTIONS: FilterState['noiseLevel'][] = ['Very quiet', 'Quiet', 'Moderate', 'Any'];
const AMENITY_OPTIONS = [
  'Strong Wi-Fi',
  'Outlets',
  'Natural light',
  'Comfortable seating',
  'Coffee',
  'Restrooms',
];
const DISTANCE_OPTIONS: { value: FilterState['distance']; label: string }[] = [
  { value: '0.5', label: 'Within 0.5 miles' },
  { value: '1', label: 'Within 1 mile' },
  { value: '2', label: 'Within 2 miles' },
  { value: 'any', label: 'Any distance' },
];
const PRICE_OPTIONS: FilterState['price'][] = ['Free', 'Under $10', '$10–$25', 'Any price'];
const AVAILABILITY_OPTIONS = ['Open now', 'Open late', '24 hours'];

export const FilterPanel: React.FC<FilterPanelProps> = ({
  initialFilters,
  onApply,
  onClose,
}) => {
  const [draft, setDraft] = useState<FilterState>(initialFilters);
  const activeCount = countActiveFilters(draft);

  const toggleArrayItem = (list: string[], value: string) =>
    list.includes(value) ? list.filter((item) => item !== value) : [...list, value];

  const handleReset = () => {
    setDraft(DEFAULT_FILTERS);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="filter-panel-title"
    >
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 20 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="chrome-surface flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#3A4653]/70 px-6 py-4">
          <div className="flex items-center gap-3">
            <h2
              id="filter-panel-title"
              className="font-display text-lg font-semibold text-[#F5F8FC]"
            >
              Customize your focus
            </h2>
            {activeCount > 0 && (
              <span className="font-mono text-xs font-medium tabular-nums text-[#49B8FF]">
                {activeCount} active
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close filter panel"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#3A4653]/70 bg-[#151A21] text-[#AAB6C4] transition-colors hover:border-[#49B8FF]/60 hover:text-[#F5F8FC]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Filter Sections */}
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-6">
          {/* Noise level */}
          <section aria-labelledby="filter-noise-heading" className="space-y-3">
            <h3 id="filter-noise-heading" className="text-sm font-medium text-[#F5F8FC]">
              Noise level
            </h3>
            <div className="flex flex-wrap gap-2">
              {NOISE_OPTIONS.map((option) => {
                const selected = draft.noiseLevel === option;
                return (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setDraft({ ...draft, noiseLevel: option })}
                    className={`min-h-[44px] rounded-xl border px-4 py-2 text-sm font-medium transition-all whitespace-nowrap ${
                      selected
                        ? 'border-[#49B8FF] bg-[#1683FF] text-[#F5F8FC] shadow-[0_0_16px_-4px_rgba(22,131,255,0.65)]'
                        : 'border-[#3A4653] bg-[#0B0D10]/70 text-[#AAB6C4] hover:border-[#49B8FF]/50 hover:text-[#F5F8FC]'
                    }`}
                  >
                    {option}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Amenities */}
          <section aria-labelledby="filter-amenities-heading" className="space-y-3">
            <h3 id="filter-amenities-heading" className="text-sm font-medium text-[#F5F8FC]">
              Amenities
            </h3>
            <div className="flex flex-wrap gap-2">
              {AMENITY_OPTIONS.map((amenity) => {
                const selected = draft.amenities.includes(amenity);
                return (
                  <button
                    key={amenity}
                    type="button"
                    aria-pressed={selected}
                    onClick={() =>
                      setDraft({
                        ...draft,
                        amenities: toggleArrayItem(draft.amenities, amenity),
                      })
                    }
                    className={`min-h-[44px] rounded-xl border px-4 py-2 text-sm font-medium transition-all whitespace-nowrap ${
                      selected
                        ? 'border-[#49B8FF] bg-[#1683FF] text-[#F5F8FC] shadow-[0_0_16px_-4px_rgba(22,131,255,0.65)]'
                        : 'border-[#3A4653] bg-[#0B0D10]/70 text-[#AAB6C4] hover:border-[#49B8FF]/50 hover:text-[#F5F8FC]'
                    }`}
                  >
                    {amenity}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Distance */}
          <section aria-labelledby="filter-distance-heading" className="space-y-3">
            <h3 id="filter-distance-heading" className="text-sm font-medium text-[#F5F8FC]">
              Distance
            </h3>
            <div className="flex flex-wrap gap-2">
              {DISTANCE_OPTIONS.map((opt) => {
                const selected = draft.distance === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setDraft({ ...draft, distance: opt.value })}
                    className={`min-h-[44px] rounded-xl border px-4 py-2 text-sm font-medium transition-all whitespace-nowrap ${
                      selected
                        ? 'border-[#49B8FF] bg-[#1683FF] text-[#F5F8FC] shadow-[0_0_16px_-4px_rgba(22,131,255,0.65)]'
                        : 'border-[#3A4653] bg-[#0B0D10]/70 text-[#AAB6C4] hover:border-[#49B8FF]/50 hover:text-[#F5F8FC]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Price */}
          <section aria-labelledby="filter-price-heading" className="space-y-3">
            <h3 id="filter-price-heading" className="text-sm font-medium text-[#F5F8FC]">
              Price
            </h3>
            <div className="flex flex-wrap gap-2">
              {PRICE_OPTIONS.map((opt) => {
                const selected = draft.price === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setDraft({ ...draft, price: opt })}
                    className={`min-h-[44px] rounded-xl border px-4 py-2 text-sm font-medium transition-all whitespace-nowrap ${
                      selected
                        ? 'border-[#49B8FF] bg-[#1683FF] text-[#F5F8FC] shadow-[0_0_16px_-4px_rgba(22,131,255,0.65)]'
                        : 'border-[#3A4653] bg-[#0B0D10]/70 text-[#AAB6C4] hover:border-[#49B8FF]/50 hover:text-[#F5F8FC]'
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Availability */}
          <section aria-labelledby="filter-availability-heading" className="space-y-3">
            <h3 id="filter-availability-heading" className="text-sm font-medium text-[#F5F8FC]">
              Availability
            </h3>
            <div className="flex flex-wrap gap-2">
              {AVAILABILITY_OPTIONS.map((opt) => {
                const selected = draft.availability.includes(opt);
                return (
                  <button
                    key={opt}
                    type="button"
                    aria-pressed={selected}
                    onClick={() =>
                      setDraft({
                        ...draft,
                        availability: toggleArrayItem(draft.availability, opt),
                      })
                    }
                    className={`min-h-[44px] rounded-xl border px-4 py-2 text-sm font-medium transition-all whitespace-nowrap ${
                      selected
                        ? 'border-[#49B8FF] bg-[#1683FF] text-[#F5F8FC] shadow-[0_0_16px_-4px_rgba(22,131,255,0.65)]'
                        : 'border-[#3A4653] bg-[#0B0D10]/70 text-[#AAB6C4] hover:border-[#49B8FF]/50 hover:text-[#F5F8FC]'
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Footer Buttons */}
        <div className="flex items-center justify-between gap-3 border-t border-[#3A4653]/70 bg-[#11151B] px-6 py-4">
          <button
            type="button"
            onClick={handleReset}
            className="min-h-[46px] rounded-xl border border-[#3A4653] bg-[#151A21] px-5 py-2.5 text-sm font-medium text-[#AAB6C4] transition-colors hover:border-[#49B8FF]/50 hover:text-[#F5F8FC] whitespace-nowrap"
          >
            Reset
          </button>

          <button
            type="button"
            onClick={() => onApply(draft)}
            className="electric-cta min-h-[46px] flex-1 sm:flex-none rounded-xl px-7 py-2.5 text-sm font-semibold text-[#F5F8FC] transition-transform active:scale-[0.98] whitespace-nowrap"
          >
            {activeCount > 0 ? `Show results (${activeCount})` : 'Show results'}
          </button>
        </div>
      </motion.div>
    </div>
  );
};
