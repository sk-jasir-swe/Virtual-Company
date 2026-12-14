import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { EmployeeStatus } from '@vo/shared';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase();
}

// Restrained architectural earth/studio tones for avatar monogram discs
const AVATAR_SWATCHES = [
  'bg-[#354F52] text-[#F6F5F1]',
  'bg-[#5C4B3B] text-[#FAF9F6]',
  'bg-[#2F4858] text-[#F6F5F1]',
  'bg-[#6B4E53] text-[#FAF9F6]',
  'bg-[#4A5D4E] text-[#F6F5F1]',
  'bg-[#7A5C3E] text-[#FAF9F6]',
  'bg-[#3D405B] text-[#F6F5F1]',
  'bg-[#5A534A] text-[#FAF9F6]',
];

export function getAvatarSwatch(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_SWATCHES[hash % AVATAR_SWATCHES.length]!;
}

export const STATUS_META: Record<
  EmployeeStatus,
  { label: string; dotClass: string; badgeClass: string }
> = {
  WORKING: {
    label: 'Working',
    dotClass: 'bg-[#1F7A4C]',
    badgeClass: 'text-[#1F7A4C] bg-[#ECF6F0] border-[#C9E5D5]',
  },
  AVAILABLE: {
    label: 'Available',
    dotClass: 'bg-[#1F7A4C]',
    badgeClass: 'text-[#1F7A4C] bg-[#ECF6F0] border-[#C9E5D5]',
  },
  ON_BREAK: {
    label: 'On Break',
    dotClass: 'bg-[#B4690E]',
    badgeClass: 'text-[#9A5709] bg-[#FDF5E8] border-[#EED6B3]',
  },
  IN_MEETING: {
    label: 'In Meeting',
    dotClass: 'bg-[#2B5B84]',
    badgeClass: 'text-[#2B5B84] bg-[#EEF4F9] border-[#C8DCEB]',
  },
  BUSY: {
    label: 'Busy / DND',
    dotClass: 'bg-[#B43C2F]',
    badgeClass: 'text-[#A33327] bg-[#FBEFED] border-[#ECCAC6]',
  },
  AWAY: {
    label: 'Away',
    dotClass: 'bg-[#C48A3A]',
    badgeClass: 'text-[#8C5B16] bg-[#FDF7EB] border-[#EBD6AE]',
  },
  OFFLINE: {
    label: 'Offline',
    dotClass: 'bg-[#B5AFA4]',
    badgeClass: 'text-[#6B665D] bg-[#F2F0EB] border-[#E1DDD3]',
  },
};

export function formatShortTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}
