import type {
  AnnouncementDTO,
  AttendanceRecordDTO,
  AttendanceSettings,
} from '@vo/shared';

export interface OfficeExtrasCacheEntry {
  attendanceToday: AttendanceRecordDTO | null;
  attendanceRecent: AttendanceRecordDTO[];
  attendanceSettings: AttendanceSettings;
  attendanceTodayDate: string;
  announcements: AnnouncementDTO[];
  dmUnreadByPeer: Record<string, number>;
  updatedAt: number;
}

const officeExtrasCache = new Map<string, OfficeExtrasCacheEntry>();
const adminBootstrapCache = new Map<string, { data: unknown; updatedAt: number }>();
const hrmsBootstrapCache = new Map<string, { data: unknown; updatedAt: number }>();

const MAX_CACHE_AGE_MS = 5 * 60_000;

export function getOfficeExtrasCache(companySlug: string): OfficeExtrasCacheEntry | null {
  const entry = officeExtrasCache.get(companySlug);
  if (!entry) return null;
  if (Date.now() - entry.updatedAt > MAX_CACHE_AGE_MS) {
    officeExtrasCache.delete(companySlug);
    return null;
  }
  return entry;
}

export function patchOfficeExtrasCache(
  companySlug: string,
  patch: Partial<Omit<OfficeExtrasCacheEntry, 'updatedAt'>>,
  defaults: Omit<OfficeExtrasCacheEntry, 'updatedAt'>,
): void {
  const prev = officeExtrasCache.get(companySlug) ?? { ...defaults, updatedAt: Date.now() };
  officeExtrasCache.set(companySlug, {
    ...prev,
    ...patch,
    updatedAt: Date.now(),
  });
}

export function getAdminBootstrapCache<T>(companySlug: string): T | null {
  const entry = adminBootstrapCache.get(companySlug);
  if (!entry) return null;
  if (Date.now() - entry.updatedAt > MAX_CACHE_AGE_MS) {
    adminBootstrapCache.delete(companySlug);
    return null;
  }
  return entry.data as T;
}

export function setAdminBootstrapCache(companySlug: string, data: unknown): void {
  adminBootstrapCache.set(companySlug, { data, updatedAt: Date.now() });
}

export function getHrmsBootstrapCache<T>(companySlug: string): T | null {
  const entry = hrmsBootstrapCache.get(companySlug);
  if (!entry) return null;
  if (Date.now() - entry.updatedAt > MAX_CACHE_AGE_MS) {
    hrmsBootstrapCache.delete(companySlug);
    return null;
  }
  return entry.data as T;
}

export function setHrmsBootstrapCache(companySlug: string, data: unknown): void {
  hrmsBootstrapCache.set(companySlug, { data, updatedAt: Date.now() });
}

export function clearAllWorkspaceClientCaches(): void {
  officeExtrasCache.clear();
  adminBootstrapCache.clear();
  hrmsBootstrapCache.clear();
}
