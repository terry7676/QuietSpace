import React from 'react';
import { ExternalLink, Globe, MapPin, MessageSquareQuote } from 'lucide-react';
import { MapSource, WebSource } from '../types';

interface GroundingSourcesProps {
  mapSources?: MapSource[];
  webSources?: WebSource[];
}

export const GroundingSources: React.FC<GroundingSourcesProps> = ({
  mapSources = [],
  webSources = [],
}) => {
  if (mapSources.length === 0 && webSources.length === 0) {
    return null;
  }

  return (
    <div className="mt-3 space-y-2.5 border-t border-[#3A4653]/60 pt-3">
      {mapSources.length > 0 && (
        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-[#31D6C1]">
            <MapPin className="h-3 w-3" aria-hidden="true" />
            <span>Google Maps places</span>
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {mapSources.map((place) => (
              <div
                key={place.uri}
                className="rounded-xl border border-[#3A4653]/80 bg-[#0B0D10]/75 p-2.5 transition-colors hover:border-[#31D6C1]/60"
              >
                <a
                  href={place.uri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F5F8FC] hover:text-[#31D6C1]"
                >
                  <span className="truncate">{place.title}</span>
                  <ExternalLink className="h-3 w-3 shrink-0 text-[#31D6C1]" aria-hidden="true" />
                </a>
                {place.reviewSnippets && place.reviewSnippets.length > 0 && (
                  <div className="mt-1.5 space-y-1">
                    {place.reviewSnippets.map((snippet, idx) => (
                      <p
                        key={idx}
                        className="flex items-start gap-1.5 text-[11px] leading-snug text-[#AAB6C4]"
                      >
                        <MessageSquareQuote
                          className="mt-0.5 h-3 w-3 shrink-0 text-[#49B8FF]"
                          aria-hidden="true"
                        />
                        <span>“{snippet}”</span>
                      </p>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {webSources.length > 0 && (
        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-[#49B8FF]">
            <Globe className="h-3 w-3" aria-hidden="true" />
            <span>Google Search sources</span>
          </p>
          <div className="flex flex-wrap gap-1.5">
            {webSources.map((src) => (
              <a
                key={src.uri}
                href={src.uri}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex max-w-full items-center gap-1.5 rounded-xl border border-[#3A4653]/80 bg-[#0B0D10]/75 px-2.5 py-1.5 text-xs font-medium text-[#AAB6C4] transition-colors hover:border-[#49B8FF] hover:text-[#F5F8FC]"
              >
                <span className="truncate max-w-[220px]">{src.title}</span>
                <ExternalLink className="h-3 w-3 shrink-0 text-[#49B8FF]" aria-hidden="true" />
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
