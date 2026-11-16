import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2 } from 'lucide-react';

interface ToastProps {
  message: string | null;
}

export const Toast: React.FC<ToastProps> = ({ message }) => {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-20 left-1/2 z-50 -translate-x-1/2 md:bottom-8"
    >
      <AnimatePresence>
        {message && (
          <motion.div
            key={message}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-auto flex items-center gap-2.5 rounded-full border border-[#3A4653] bg-[#151A21]/95 px-4 py-2.5 text-sm font-medium text-[#F5F8FC] shadow-[0_12px_32px_rgba(0,0,0,0.65),0_0_20px_-4px_rgba(22,131,255,0.4)] backdrop-blur-md"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#49B8FF]" aria-hidden="true" />
            <span className="whitespace-nowrap">{message}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
