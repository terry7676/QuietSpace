import React, { useEffect, useState } from 'react';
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

  useEffect(() => {
    setHasError(false);
    setIsLoaded(false);
  }, [src]);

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
        src={src}
        alt={alt}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={() => setIsLoaded(true)}
        onError={() => setHasError(true)}
        className={`h-full w-full object-cover transition-opacity duration-300 ${
          isLoaded ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </span>
  );
};
