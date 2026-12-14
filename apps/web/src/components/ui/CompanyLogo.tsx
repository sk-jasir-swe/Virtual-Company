'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { BrandMark } from '@/components/landing/BrandMark';
import { cn } from '@/lib/cn';

interface CompanyLogoProps {
  logoUrl?: string | null;
  companyName?: string | null;
  className?: string;
  fallback?: ReactNode;
}

function isSafeLogoUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function CompanyLogo({
  logoUrl,
  companyName,
  className = 'h-7 w-7',
  fallback,
}: CompanyLogoProps) {
  const safeUrl = isSafeLogoUrl(logoUrl);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [safeUrl]);

  if (!safeUrl || failed) {
    if (fallback) return <>{fallback}</>;
    return <BrandMark className={className} />;
  }

  return (
    <span
      className={cn(
        'inline-flex items-center justify-center overflow-hidden rounded-md border border-paper-300 bg-white shrink-0',
        className,
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={safeUrl}
        alt={companyName ? `${companyName} logo` : 'Company logo'}
        onError={() => setFailed(true)}
        className="h-full w-full object-contain p-0.5"
      />
    </span>
  );
}
