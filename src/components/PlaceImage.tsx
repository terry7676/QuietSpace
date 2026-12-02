import React, { useEffect, useRef, useState } from 'react';
import { Compass } from 'lucide-react';

interface PlaceImageProps {
  src: string;
  alt: string;
  className?: string;
  /** Set for above-the-fold hero images; cards default to lazy loading. */
  eager?: boolean;
}

export const PlaceImage: React.FC<PlaceImageProps> = ({
  src,
  alt,
  className = '',
  eager = false,
}) => {
  const [hasError, setHasError] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  // A single failed load used to stick on the fallback forever — one slow
  // or dropped request left the photo blank for the whole visit. Retry once
  // with a cache-busting URL before giving up.
  const [attempt, setAttempt] = useState(0);
  const retryTimer = useRef<number | null>(null);

  useEffect(() => {
    setHasError(false);
    setIsLoaded(false);
    setAttempt(0);
    return () => {
      if (retryTimer.current !== null) {
        window.clearTimeout(retryTimer.current);
        retryTimer.current = null;
      }
    };
  }, [src]);

  const effectiveSrc =
    attempt === 0
      ? src
      : `${src}${src.includes('?') ? '&' : '?'}retry=1`;

  const handleError = () => {
    if (attempt === 0 && retryTimer.current === null) {
      retryTimer.current = window.setTimeout(() => {
        retryTimer.current = null;
        setAttempt(1);
        setIsLoaded(false);
      }, 800);
    } else {
      setHasError(true);
    }
  };

  if (hasError || !src) {
    return (
      <div
        className={`relative flex flex-col items-center justify-center bg-gradient-to-br from-[#1C232D] via-[#151A21] to-[#0B0D10] text-[#AAB6C4] ${className}`}
        role="img"
        aria-label={alt}
      >
        <div
          className="absolute inset-0 opacity-25"
          style={{
            backgroundImage:
              'radial-gradient(circle at 30% 25%, rgba(22, 131, 255, 0.35), transparent 60%)',
          }}
        />
        <Compass className="relative h-7 w-7 text-[#49B8FF]/80 mb-1.5" aria-hidden="true" />
        <span className="relative text-xs font-medium text-[#AAB6C4] px-4 text-center line-clamp-1">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <span className={`relative block overflow-hidden ${className}`}>
      {/* Visible placeholder while the photo loads — cards never sit as a
          blank dark rectangle waiting on a slow (often ~1 MB) image. */}
      {!isLoaded && (
        <span
          aria-hidden="true"
          className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-br from-[#1E2836] via-[#151A21] to-[#0B0D10] text-[#AAB6C4]"
        >
          <span className="animate-pulse rounded-full bg-[#49B8FF]/15 p-2.5">
            <Compass className="h-5 w-5 text-[#49B8FF]/80" />
          </span>
          <span className="mt-2 max-w-[85%] truncate px-3 text-[11px] font-medium">
            {alt}
          </span>
        </span>
      )}
      <img
        src={effectiveSrc}
        alt={alt}
        loading={eager ? 'eager' : 'lazy'}
        fetchPriority={eager ? 'high' : undefined}
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={() => setIsLoaded(true)}
        onError={handleError}
        className={`h-full w-full object-cover transition-opacity duration-300 ${
          isLoaded ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </span>
  );
};
