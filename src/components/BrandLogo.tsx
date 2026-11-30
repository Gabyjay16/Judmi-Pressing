import React, { useState } from 'react';
import { Shirt } from 'lucide-react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  sm: 'w-8 h-8 rounded-xl',
  md: 'w-10 h-10 rounded-xl',
  lg: 'w-12 h-12 rounded-2xl',
};

export const BRAND_LOGO_URL = '/assets/aistudio/Screenshot_20261130-064011_5f677cd2.jpg';

export function BrandLogo({ size = 'sm', className = '' }: BrandLogoProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`${SIZE_CLASSES[size]} bg-gradient-to-br from-[#0D9488] to-[#0891B2] flex items-center justify-center text-white shadow-xs shrink-0 ${className}`}
      >
        <Shirt className={size === 'sm' ? 'w-4 h-4' : 'w-5 h-5'} />
      </div>
    );
  }

  return (
    <img
      src={BRAND_LOGO_URL}
      alt="Judmi Pressing logo"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${SIZE_CLASSES[size]} object-cover shadow-xs border border-teal-100/80 shrink-0 ${className}`}
    />
  );
}
