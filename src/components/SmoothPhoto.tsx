import React, { useEffect, useRef, useState } from 'react';
import { Shirt } from 'lucide-react';
import { getInstantPreviewUrl, waitForPhotoUpload } from '../utils/imageProcessing';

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
  const [retryCount, setRetryCount] = useState(0);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const activeRef = useRef(true);

  const instantUrl = getInstantPreviewUrl(src);
  const resolvedSrc = instantUrl ?? (retryCount > 0 ? `${src}${src.includes('?') ? '&' : '?'}r=${retryCount}` : src);

  useEffect(() => {
    activeRef.current = true;
    setReady(false);
    setFailed(false);

    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      if (typeof img.decode === 'function') {
        img
          .decode()
          .then(() => {
            if (activeRef.current) setReady(true);
          })
          .catch(() => {
            if (activeRef.current) setReady(true);
          });
      } else {
        setReady(true);
      }
    }

    return () => {
      activeRef.current = false;
    };
  }, [resolvedSrc]);

  useEffect(() => {
    setRetryCount(0);
  }, [src]);

  const handleLoad = () => {
    const img = imgRef.current;
    if (img && typeof img.decode === 'function') {
      img
        .decode()
        .then(() => {
          if (activeRef.current) setReady(true);
        })
        .catch(() => {
          if (activeRef.current) setReady(true);
        });
    } else {
      setReady(true);
    }
  };

  const handleError = () => {
    const inflight = waitForPhotoUpload(src);
    if (inflight && retryCount < 3) {
      void inflight.then(() => {
        if (activeRef.current) {
          setRetryCount((c) => c + 1);
        }
      });
      return;
    }
    setFailed(true);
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
        src={resolvedSrc}
        alt={alt}
        draggable={false}
        loading="eager"
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={handleLoad}
        onError={handleError}
        className={`${className} select-none ${
          ready ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
}
