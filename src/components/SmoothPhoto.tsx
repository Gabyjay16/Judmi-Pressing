import React, { useEffect, useRef, useState } from 'react';
import { Shirt } from 'lucide-react';

interface SmoothPhotoProps {
  src: string;
  alt: string;
  className?: string;
  fallbackClassName?: string;
}

/**
 * Decodes the full image in memory before revealing it in one instant frame
 * (avoiding progressive top-to-bottom scanline reveal).
 */
export function SmoothPhoto({
  src,
  alt,
  className = 'h-full w-full object-contain',
  fallbackClassName = 'bg-slate-100',
}: SmoothPhotoProps) {
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    let active = true;
    setReady(false);
    setFailed(false);

    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      if (typeof img.decode === 'function') {
        img
          .decode()
          .then(() => {
            if (active) setReady(true);
          })
          .catch(() => {
            if (active) setReady(true);
          });
      } else {
        setReady(true);
      }
    }

    return () => {
      active = false;
    };
  }, [src]);

  const handleLoad = () => {
    const img = imgRef.current;
    if (img && typeof img.decode === 'function') {
      img
        .decode()
        .then(() => setReady(true))
        .catch(() => setReady(true));
    } else {
      setReady(true);
    }
  };

  if (failed) {
    return (
      <div className={`h-full w-full flex flex-col items-center justify-center text-slate-400 p-3 ${fallbackClassName}`}>
        <Shirt className="w-6 h-6 mb-1" />
        <span className="text-[11px] font-medium text-center truncate max-w-full">{alt}</span>
      </div>
    );
  }

  return (
    <div className={`relative h-full w-full overflow-hidden ${fallbackClassName}`}>
      {!ready && (
        <div className="absolute inset-0 bg-slate-200/70 animate-pulse" aria-hidden="true" />
      )}
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        draggable={false}
        loading="eager"
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={handleLoad}
        onError={() => setFailed(true)}
        className={`${className} select-none ${
          ready ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
}
