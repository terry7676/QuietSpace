import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, BellRing, X } from 'lucide-react';
import { Place } from '../types';

export interface QuietAlertPayload {
  id: string;
  place: Place;
}

interface QuietAlertNotificationProps {
  alert: QuietAlertPayload | null;
  onViewPlace: (placeId: string) => void;
  onDismiss: () => void;
}

export const QuietAlertNotification: React.FC<QuietAlertNotificationProps> = ({
  alert,
  onViewPlace,
  onDismiss,
}) => {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed right-4 top-16 z-50 w-[calc(100vw-2rem)] max-w-sm sm:right-6 sm:top-6"
    >
      <AnimatePresence>
        {alert && (
          <motion.div
            key={alert.id}
            role="status"
            initial={{ opacity: 0, y: -14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.96 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-auto rounded-2xl border border-[#49B8FF]/60 bg-[#151A21]/95 p-4 shadow-[0_18px_42px_rgba(0,0,0,0.72),0_0_28px_-6px_rgba(22,131,255,0.55)] backdrop-blur-xl"
          >
            <div className="flex items-start gap-3">
              <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#31D6C1]/45 bg-[#31D6C1]/15 text-[#31D6C1] shadow-[0_0_16px_-4px_rgba(49,214,193,0.6)]">
                <BellRing className="h-4.5 w-4.5" aria-hidden="true" />
                <span
                  aria-hidden="true"
                  className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border border-[#151A21] bg-[#31D6C1]"
                />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-display text-sm font-semibold text-[#F5F8FC]">
                    Quiet space near you is now free
                  </p>
                  <button
                    type="button"
                    onClick={onDismiss}
                    aria-label="Dismiss quiet space alert"
                    className="-mr-1 -mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#AAB6C4] transition-colors hover:bg-[#252C35] hover:text-[#F5F8FC]"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <p className="mt-1 text-xs leading-relaxed text-[#AAB6C4]">
                  <span className="font-medium text-[#F5F8FC]">{alert.place.name}</span>{' '}
                  <span className="tabular-nums">({alert.place.distanceMiles} mi away)</span>{' '}
                  shifted from <span className="font-medium text-[#FF5C64]">Busy</span> to{' '}
                  <span className="font-medium text-[#31D6C1]">Quiet</span>.
                </p>

                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onViewPlace(alert.place.id)}
                    className="electric-cta inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold text-[#F5F8FC] transition-transform active:scale-[0.98]"
                  >
                    <span>View space</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={onDismiss}
                    className="inline-flex min-h-[36px] items-center rounded-xl border border-[#3A4653] bg-[#0B0D10]/70 px-3 py-1.5 text-xs font-medium text-[#AAB6C4] transition-colors hover:border-[#49B8FF]/50 hover:text-[#F5F8FC]"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
