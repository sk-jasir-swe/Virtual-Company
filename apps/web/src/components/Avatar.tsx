'use client';

import type { EmployeeStatus } from '@vo/shared';
import { cn, getAvatarSwatch, getInitials, STATUS_META } from '@/lib/cn';

interface AvatarProps {
  name: string;
  avatarUrl?: string | null;
  seed?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  status?: EmployeeStatus;
  isSpeaking?: boolean;
  isMuted?: boolean;
  className?: string;
}

const SIZE_CLASSES = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-[11px]',
  md: 'h-9 w-9 text-xs',
  lg: 'h-11 w-11 text-sm',
};

const DOT_SIZES = {
  xs: 'h-2 w-2 border',
  sm: 'h-2.5 w-2.5 border-[1.5px]',
  md: 'h-2.5 w-2.5 border-[1.5px]',
  lg: 'h-3 w-3 border-2',
};

export function Avatar({
  name,
  avatarUrl,
  seed,
  size = 'md',
  status,
  isSpeaking = false,
  className,
}: AvatarProps) {
  const swatch = getAvatarSwatch(seed ?? name);

  return (
    <div className={cn('relative inline-flex shrink-0 select-none', className)}>
      <div
        className={cn(
          'relative flex items-center justify-center rounded-full font-medium tracking-tight overflow-hidden ring-1 ring-black/10 transition-shadow',
          SIZE_CLASSES[size],
          !avatarUrl && swatch,
          isSpeaking && 'speaking-ring',
        )}
      >
        {avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatarUrl} alt={name} className="h-full w-full object-cover" />
        ) : (
          <span>{getInitials(name)}</span>
        )}
      </div>
      {status && (
        <span
          title={STATUS_META[status].label}
          className={cn(
            'absolute -bottom-0.5 -right-0.5 rounded-full border-white',
            DOT_SIZES[size],
            STATUS_META[status].dotClass,
          )}
        />
      )}
    </div>
  );
}
