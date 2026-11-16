import React, { useEffect, useState } from 'react';
import { Compass } from 'lucide-react';

interface PlaceImageProps {
  src: string;
  alt: string;
  className?: string;
}

export const PlaceImage: React.FC<PlaceImageProps> = ({ src, alt, className = '' }) => {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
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
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={`object-cover ${className}`}
    />
  );
};
