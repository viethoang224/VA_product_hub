'use client';

import { memo, useState } from 'react';
import { ImageOff } from 'lucide-react';

interface FallbackImageProps {
  src: string;
  alt: string;
  className?: string;
  priority?: boolean;
}

export const FallbackImage = memo(function FallbackImage({
  src,
  alt,
  className = '',
  priority = false,
}: FallbackImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const failed = !src || failedSrc === src;

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-surface-container text-on-surface-variant ${className}`}
        role="img"
        aria-label={alt}
      >
        <ImageOff className="w-5 h-5 mb-1 opacity-70" aria-hidden="true" />
        <span className="text-[11px] px-2 text-center truncate max-w-full">{alt}</span>
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : undefined}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailedSrc(src)}
      className={`bg-surface-container ${className}`}
    />
  );
});
