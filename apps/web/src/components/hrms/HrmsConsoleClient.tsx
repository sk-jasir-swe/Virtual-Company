'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  ArrowLeft,
  BookOpen,
  Briefcase,
  Cake,
  CalendarDays,
  CheckSquare,
  Clock,
  Coffee,
  Compass,
  FileSignature,
  Laptop,
  LayoutDashboard,
  Plus,
  Receipt,
  Shield,
  Target,
  Timer,
  Users,
  Wallet,
} from 'lucide-react';
import {
  DEFAULT_ATTENDANCE_SETTINGS,
  DEFAULT_HRMS_SETTINGS,
  type CompanyDTO,
  type CompanyHolidayDTO,
  type DepartmentDTO,
  type LeaveBalanceDTO,
  type LeaveRequestDTO,
  type LeaveType,
  type MembershipDTO,
  type PresenceStateDTO,
  type RoleDTO,
  type RoomDTO,
  type UpcomingCelebrationDTO,
} from '@vo/shared';
import { hasAnyAdminPermission } from '@vo/rbac';
import { Avatar } from '@/components/Avatar';
import { CompanyLogo } from '@/components/ui/CompanyLogo';
import { GuidedTourOverlay, type TourStep } from '@/components/ui/GuidedTourOverlay';
import { AdminAttendancePanel } from '@/components/admin/AdminAttendancePanel';
import { cn, STATUS_META } from '@/lib/cn';
import { getHrmsBootstrapCache, setHrmsBootstrapCache } from '@/lib/workspaceClientCache';
import { HrmsOrgChart, HrmsPeoplePanel } from './HrmsPeopleOrgPanel';
import { HrmsPayrollPanel } from './HrmsPayrollPanel';
import {
  HrmsAssetsPanel,
  HrmsChecklistsPanel,
  HrmsExpensesPanel,
  HrmsPerformancePanel,
  HrmsPoliciesHelpdeskPanel,
} from './HrmsOperationsPanels';
import {
  HrmsLetterGeneratorPanel,
  HrmsShiftRosterPanel,
  HrmsTimesheetsPanel,
} from './HrmsGrowthPanels';

type HrmsTab =
  | 'overview'
  | 'occupancy'
  | 'attendance'
  | 'shifts'
  | 'timesheets'
  | 'people'
  | 'leaves'
  | 'payroll'
  | 'letters'
  | 'expenses'
  | 'assets'
  | 'checklists'
  | 'performance'
  | 'policies';

const VALID_HRMS_TABS: readonly HrmsTab[] = [
  'overview',
  'occupancy',
  'attendance',
  'shifts',
  'timesheets',
  'people',
  'leaves',
  'payroll',
  'letters',
  'expenses',
  'assets',
  'checklists',
  'performance',
  'policies',
];

const MANAGER_ONLY_TABS: readonly HrmsTab[] = ['occupancy', 'attendance', 'people', 'letters'];

function isHrmsTab(value: string | null): value is HrmsTab {
  return Boolean(value && VALID_HRMS_TABS.includes(value as HrmsTab));
}

interface HrmsOverviewStats {
  headcount: number;
  departmentsCount: number;
  clockedInToday: number;
  onBreakToday: number;
  pendingLeavesCount: number;
  pendingExpensesCount: number;
  pendingRegularizations: number;
  openTicketsCount: number;
  activeChecklistsCount: number;
  assignedAssetsCount: number;
  totalAssetsCount: number;
  activeGoalsCount: number;
  currentMonth: string;
  currentMonthPayrollCount: number;
}

interface HrmsConsoleClientProps {
  companySlug: string;
}

interface HrmsBootstrapPayload {
  canManageHrms?: boolean;
  company?: CompanyDTO;
  selfMembership?: MembershipDTO;
  directory?: MembershipDTO[];
  departments?: DepartmentDTO[];
  roles?: RoleDTO[];
  rooms?: RoomDTO[];
  myLeaveBalances?: LeaveBalanceDTO[];
  upcomingCelebrations?: UpcomingCelebrationDTO[];
  overview?: HrmsOverviewStats | null;
}

export function HrmsConsoleClient({ companySlug }: HrmsConsoleClientProps) {
  const router = useRouter();
  const cachedBoot = getHrmsBootstrapCache<HrmsBootstrapPayload>(companySlug);
  const bootAbortRef = useRef<AbortController | null>(null);
  const eventSourceRef = useRef<EventSource | null>(null);

  const [tab, setTab] = useState<HrmsTab>('overview');
  const [loading, setLoading] = useState(() => !cachedBoot?.company);
  const [canManageHrms, setCanManageHrms] = useState(() => Boolean(cachedBoot?.canManageHrms));
  const [tourOpen, setTourOpen] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(`ra:prefs:hrmsTourDone:${companySlug}`) !== 'true') {
        setTourOpen(true);
      }
    } catch {
      // ignore
    }
  }, [companySlug]);

  const finishHrmsTour = useCallback(() => {
    setTourOpen(false);
    try {
      window.localStorage.setItem(`ra:prefs:hrmsTourDone:${companySlug}`, 'true');
    } catch {
      // ignore
    }
  }, [companySlug]);

  const hrmsTourSteps = useMemo<TourStep[]>(
    () => [
      {
        id: 'hrms-kpis',
        target: '[data-tour="hrms-kpis"]',
        badge: canManageHrms ? 'HRMS Overview' : 'My HR Overview',
        title: 'Clickable Overview Shortcuts',
        description:
          'These top KPI cards are interactive — click Active Headcount, Clocked In, Pending Approvals, or Payroll to jump straight into that module.',
        icon: <LayoutDashboard className="h-4 w-4" />,
      },
      {
        id: 'hrms-nav',
        target: '[data-tour="hrms-nav"]',
        mobileTarget: '[data-tour="hrms-nav-mobile"]',
        badge: 'Organized Modules',
        title: 'Everything Grouped in 4 Clear Sections',
        description: canManageHrms
          ? 'Manage Live Occupancy, Attendance & Break Policies, Shift Rosters, Leaves, Payroll, Expenses, Assets, Appraisals, and HR Policies — all in one place.'
          : 'Check your shift roster, log timesheets, apply for leave, download payslips, submit expense claims, and view company policies.',
        tip: 'Your selected tab is saved in the URL so refreshing the page keeps your place.',
        icon: <Briefcase className="h-4 w-4" />,
      },
      {
        id: 'hrms-back-office',
        target: '[data-tour="hrms-back-office"]',
        badge: 'Virtual Office',
        title: 'Step Back onto the Office Floor Anytime',
        description:
          'Click Floor Plan to return to your 3D/2D virtual office. You can replay this guide anytime using the Tour button in the top bar.',
        icon: <ArrowLeft className="h-4 w-4" />,
      },
    ],
    [canManageHrms],
  );

  const selectTab = useCallback((next: HrmsTab) => {
    setTab(next);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', next);
      window.history.replaceState(null, '', url.toString());
    }
  }, []);

  // Sync active tab with ?tab=... in URL so refresh / Back preserves position
  useEffect(() => {
    const readFromUrl = () => {
      const param = new URLSearchParams(window.location.search).get('tab');
      if (isHrmsTab(param)) setTab(param);
    };
    readFromUrl();
    window.addEventListener('popstate', readFromUrl);
    return () => window.removeEventListener('popstate', readFromUrl);
  }, []);

  // Fall back to overview if a non-manager lands on a manager-only ?tab=... URL
  useEffect(() => {
    if (!loading && !canManageHrms && MANAGER_ONLY_TABS.includes(tab)) {
      selectTab('overview');
    }
  }, [loading, canManageHrms, tab, selectTab]);
  const [company, setCompany] = useState<CompanyDTO | null>(() => cachedBoot?.company ?? null);
  const [selfMembership, setSelfMembership] = useState<MembershipDTO | null>(
    () => cachedBoot?.selfMembership ?? null,
  );
  const [directory, setDirectory] = useState<MembershipDTO[]>(() => cachedBoot?.directory ?? []);
  const [departments, setDepartments] = useState<DepartmentDTO[]>(
    () => cachedBoot?.departments ?? [],
  );
  const [roles, setRoles] = useState<RoleDTO[]>(() => cachedBoot?.roles ?? []);
  const [rooms, setRooms] = useState<RoomDTO[]>(() => cachedBoot?.rooms ?? []);
  const [livePresence, setLivePresence] = useState<PresenceStateDTO[]>([]);
  const [attendanceRefreshSignal, setAttendanceRefreshSignal] = useState(0);
  const [myLeaveBalances, setMyLeaveBalances] = useState<LeaveBalanceDTO[]>(
    () => cachedBoot?.myLeaveBalances ?? [],
  );
  const [upcomingCelebrations, setUpcomingCelebrations] = useState<UpcomingCelebrationDTO[]>(
    () => cachedBoot?.upcomingCelebrations ?? [],
  );
  const [overview, setOverview] = useState<HrmsOverviewStats | null>(
    () => cachedBoot?.overview ?? null,
  );
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  // Self-service leave state for the Leaves & Balances tab
  const [myLeaves, setMyLeaves] = useState<LeaveRequestDTO[]>([]);
  const [holidays, setHolidays] = useState<CompanyHolidayDTO[]>([]);
  const [leaveType, setLeaveType] = useState<LeaveType>('CASUAL');
  const [leaveStart, setLeaveStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [leaveEnd, setLeaveEnd] = useState(() => new Date().toISOString().slice(0, 10));
  const [leaveReason, setLeaveReason] = useState('');
  const [applyingLeave, setApplyingLeave] = useState(false);

  const flash = useCallback((tone: 'ok' | 'err', text: string) => {
    setNotice({ tone, text });
    setTimeout(() => setNotice(null), 4000);
  }, []);

  const prepareRouteLeave = useCallback(() => {
    bootAbortRef.current?.abort();
    bootAbortRef.current = null;
    eventSourceRef.current?.close();
    eventSourceRef.current = null;
  }, []);

  const loadBootstrap = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const res = await fetch('/api/hrms/bootstrap', { cache: 'no-store', signal });
        if (res.status === 401) {
          router.replace('/login');
          return;
        }
        if (!res.ok) return;
        const d = (await res.json()) as HrmsBootstrapPayload;
        if (d.company?.slug && d.company.slug !== companySlug) {
          router.replace(`/w/${d.company.slug}/hrms`);
          return;
        }
        setHrmsBootstrapCache(companySlug, d);
        setCanManageHrms(Boolean(d.canManageHrms));
        setCompany((d.company ?? null) as CompanyDTO | null);
        setSelfMembership((d.selfMembership ?? null) as MembershipDTO | null);
        setDirectory((d.directory ?? []) as MembershipDTO[]);
        setDepartments((d.departments ?? []) as DepartmentDTO[]);
        setRoles((d.roles ?? []) as RoleDTO[]);
        setRooms((d.rooms ?? []) as RoomDTO[]);
        setMyLeaveBalances((d.myLeaveBalances ?? []) as LeaveBalanceDTO[]);
        setUpcomingCelebrations((d.upcomingCelebrations ?? []) as UpcomingCelebrationDTO[]);
        setOverview((d.overview ?? null) as HrmsOverviewStats | null);
      } catch {
        // Ignore aborts on unmount / route switch
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [companySlug, router],
  );

  const loadMyLeaves = useCallback(async () => {
    const res = await fetch('/api/leaves', { cache: 'no-store' });
    if (res.ok) {
      const d = await res.json();
      setMyLeaves((d.leaves ?? []) as LeaveRequestDTO[]);
      setHolidays((d.holidays ?? []) as CompanyHolidayDTO[]);
      if (Array.isArray(d.balances)) {
        setMyLeaveBalances(d.balances as LeaveBalanceDTO[]);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    bootAbortRef.current = controller;
    void loadBootstrap(controller.signal);
    return () => {
      controller.abort();
      if (bootAbortRef.current === controller) {
        bootAbortRef.current = null;
      }
    };
  }, [loadBootstrap]);

  // Load leaves & holidays lazily only when user opens the Leaves tab (saves 1 full API + DB round-trip on initial load!)
  useEffect(() => {
    if (tab === 'leaves') {
      void loadMyLeaves();
    }
  }, [tab, loadMyLeaves]);

  // Live Occupancy & Attendance SSE stream for HRMS leaders (HR / Manager / CEO)
  useEffect(() => {
    if (!canManageHrms) return;
    const es = new EventSource('/api/realtime/stream?observer=1');
    eventSourceRef.current = es;

    es.addEventListener('office:snapshot', (ev) => {
      try {
        const { presence } = JSON.parse((ev as MessageEvent).data) as {
          presence: PresenceStateDTO[];
        };
        setLivePresence(presence);
      } catch {
        // ignore
      }
    });

    es.addEventListener('office:presence_delta', (ev) => {
      try {
        const { member } = JSON.parse((ev as MessageEvent).data) as {
          member: PresenceStateDTO;
        };
        setLivePresence((prev) => {
          const idx = prev.findIndex((p) => p.membershipId === member.membershipId);
          if (idx === -1) return [...prev, member];
          const next = [...prev];
          next[idx] = member;
          return next;
        });
      } catch {
        // ignore
      }
    });

    es.addEventListener('attendance:updated', () => {
      setAttendanceRefreshSignal((n) => n + 1);
    });

    const handlePageHide = () => {
      es.close();
      if (eventSourceRef.current === es) eventSourceRef.current = null;
    };
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      es.close();
      if (eventSourceRef.current === es) eventSourceRef.current = null;
    };
  }, [canManageHrms]);

  const onlineMembers = livePresence.filter((p) => p.online);

  async function handleApplyLeave(e: FormEvent) {
    e.preventDefault();
    if (applyingLeave) return;
    setApplyingLeave(true);
    try {
      const res = await fetch('/api/leaves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: leaveType,
          startDate: leaveStart,
          endDate: leaveEnd,
          reason: leaveReason.trim(),
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        flash('err', d.error ?? 'Failed to apply for leave');
        return;
      }
      setLeaveReason('');
      flash('ok', 'Leave request submitted for HR / Manager approval');
      void loadMyLeaves();
      void loadBootstrap();
    } finally {
      setApplyingLeave(false);
    }
  }

  const canAccessAdmin = Boolean(
    selfMembership?.role &&
      hasAnyAdminPermission({
        statusState: selfMembership.statusState,
        isSystemAdmin: selfMembership.role.isSystemAdmin,
        workspacePermissions: selfMembership.role.workspacePermissions,
      }),
  );

  const attPolicy = company?.settings?.attendance ?? DEFAULT_ATTENDANCE_SETTINGS;
  const hrmsSettings = company?.settings?.hrms ?? DEFAULT_HRMS_SETTINGS;

  if (loading) {
    return (
      <div className="min-h-[100dvh] bg-paper-100 flex flex-col">
        <div className="h-[56px] border-b border-paper-300 bg-white px-4 sm:px-6 flex items-center justify-between animate-pulse">
          <div className="flex items-center gap-3">
            <div className="h-7 w-24 rounded-md bg-paper-200" />
            <div className="h-5 w-40 rounded bg-paper-200" />
          </div>
          <div className="h-7 w-20 rounded-md bg-paper-100" />
        </div>
        <div className="flex-1 mx-auto w-full max-w-[1680px] px-4 sm:px-6 py-6 grid md:grid-cols-12 gap-6 animate-pulse">
          <div className="md:col-span-3 xl:col-span-2 space-y-2">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((idx) => (
              <div key={idx} className="h-9 rounded-md bg-white border border-paper-200" />
            ))}
          </div>
          <div className="md:col-span-9 xl:col-span-10 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[1, 2, 3, 4].map((idx) => (
                <div key={idx} className="h-24 rounded-lg bg-white border border-paper-200" />
              ))}
            </div>
            <div className="h-72 rounded-lg bg-white border border-paper-200" />
          </div>
        </div>
      </div>
    );
  }

  type NavGroupKey = 'overview' | 'time' | 'people' | 'pay';

  const navItems: Array<{
    id: HrmsTab;
    label: string;
    icon: typeof LayoutDashboard;
    group: NavGroupKey;
    badge?: number;
    managerOnly?: boolean;
  }> = [
    { id: 'overview', label: 'Overview & Org Chart', icon: LayoutDashboard, group: 'overview' },
    {
      id: 'occupancy',
      label: 'Live Occupancy',
      icon: Activity,
      group: 'overview',
      badge: onlineMembers.length,
      managerOnly: true,
    },
    {
      id: 'attendance',
      label: 'Attendance & Break Policy',
      icon: Clock,
      group: 'time',
      badge: overview?.pendingRegularizations,
      managerOnly: true,
    },
    { id: 'shifts', label: 'Shift Roster', icon: Clock, group: 'time' },
    { id: 'timesheets', label: 'Timesheets & Hours', icon: Timer, group: 'time' },
    {
      id: 'leaves',
      label: 'Leaves & Balances',
      icon: CalendarDays,
      group: 'time',
      badge: overview?.pendingLeavesCount,
    },
    { id: 'people', label: 'People & HR Master', icon: Users, group: 'people', managerOnly: true },
    {
      id: 'checklists',
      label: 'Onboarding & Exit',
      icon: CheckSquare,
      group: 'people',
      badge: overview?.activeChecklistsCount,
    },
    { id: 'performance', label: 'Goals & Appraisals', icon: Target, group: 'people' },
    {
      id: 'letters',
      label: 'Offer & HR Letters',
      icon: FileSignature,
      group: 'people',
      managerOnly: true,
    },
    { id: 'payroll', label: 'Payroll & Payslips', icon: Wallet, group: 'pay' },
    {
      id: 'expenses',
      label: 'Expenses & Claims',
      icon: Receipt,
      group: 'pay',
      badge: overview?.pendingExpensesCount,
    },
    { id: 'assets', label: 'Company Assets', icon: Laptop, group: 'pay' },
    {
      id: 'policies',
      label: 'Policies & Helpdesk',
      icon: BookOpen,
      group: 'pay',
      badge: overview?.openTicketsCount,
    },
  ];

  const visibleNav = navItems.filter((item) => !item.managerOnly || canManageHrms);
  const navGroups: Array<{ key: NavGroupKey; title: string }> = [
    { key: 'overview', title: 'Overview & Live' },
    { key: 'time', title: 'Time & Leaves' },
    { key: 'people', title: 'People & Growth' },
    { key: 'pay', title: 'Pay, Claims & Policies' },
  ];

  return (
    <div className="min-h-[100dvh] bg-paper-100 flex flex-col">
      {/* Top Bar */}
      <header className="min-h-[56px] border-b border-paper-300 bg-white px-3 sm:px-5 lg:px-6 3xl:px-8 py-2 flex flex-wrap items-center justify-between gap-2 sm:gap-3 sticky top-0 z-30 print:hidden">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <Link
            href={`/w/${companySlug}/office`}
            data-tour="hrms-back-office"
            onClick={prepareRouteLeave}
            className="inline-flex items-center gap-1.5 rounded-md border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-medium text-ink-700 hover:bg-paper-200 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden xs:inline sm:inline">Floor Plan</span>
          </Link>
          <div className="h-4 w-[1px] bg-paper-300 hidden sm:block" />
          <div className="flex items-center gap-2 min-w-0">
            <CompanyLogo
              logoUrl={company?.logoUrl}
              companyName={company?.name ?? companySlug}
              className="h-7 w-7"
              fallback={
                <div className="h-7 w-7 rounded-md bg-studio-emerald text-white flex items-center justify-center shrink-0">
                  <Briefcase className="h-3.5 w-3.5" />
                </div>
              }
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <span className="text-[13px] sm:text-sm font-semibold text-ink-900 truncate max-w-[120px] sm:max-w-none">
                  {company?.name ?? companySlug}
                </span>
                <span className="rounded border border-[#C1DFCE] bg-[#ECF6F0] px-1.5 py-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.06em] text-studio-emerald whitespace-nowrap">
                  {canManageHrms ? 'HRMS' : 'MY HR'}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {notice && (
            <div
              className={cn(
                'rounded-md border px-2.5 sm:px-3 py-1 text-xs font-medium max-w-[240px] sm:max-w-none truncate',
                notice.tone === 'ok'
                  ? 'border-[#C1DFCE] bg-[#ECF6F0] text-studio-emerald'
                  : 'border-[#E5B8B3] bg-[#FBEFED] text-studio-brick',
              )}
            >
              {notice.text}
            </div>
          )}

          <span className="hidden lg:inline-flex items-center rounded border border-paper-300 bg-paper-50 px-2 py-1 font-mono text-[10px] text-ink-600 whitespace-nowrap shrink-0">
            {selfMembership?.role?.name ?? 'Member'} · {roles.length} Roles
          </span>

          <button
            type="button"
            onClick={() => {
              selectTab('overview');
              setTourOpen(true);
            }}
            title="Take HRMS Guided Tour"
            className="inline-flex items-center gap-1 rounded-md border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-medium text-ink-700 hover:bg-paper-200 whitespace-nowrap shrink-0"
          >
            <Compass className="h-3.5 w-3.5 text-studio-emerald shrink-0" />
            <span className="hidden sm:inline">Tour</span>
          </button>

          {canAccessAdmin && (
            <Link
              href={`/w/${companySlug}/admin`}
              onClick={prepareRouteLeave}
              className="inline-flex items-center gap-1.5 rounded-md border border-paper-300 bg-white px-2.5 py-1.5 text-xs font-medium text-ink-800 hover:bg-paper-100 whitespace-nowrap shrink-0"
            >
              <Shield className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Admin</span>
            </Link>
          )}
        </div>
      </header>

      <div className="flex-1 mx-auto w-full max-w-[1680px] 3xl:max-w-[2040px] px-3 sm:px-5 lg:px-6 3xl:px-8 py-4 sm:py-6 grid md:grid-cols-12 gap-4 sm:gap-6">
        {/* Left Navigation Rail (horizontal swipe pill strip on <md, grouped sticky left rail on md+) */}
        <aside className="md:col-span-3 lg:col-span-3 xl:col-span-2 min-w-0 print:hidden">
          {/* Mobile horizontal pill strip */}
          <nav
            data-tour="hrms-nav-mobile"
            aria-label="HRMS sections"
            className="flex md:hidden gap-1.5 overflow-x-auto no-scrollbar pb-1"
          >
            {visibleNav.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectTab(item.id)}
                  className={cn(
                    'shrink-0 flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs font-medium text-left whitespace-nowrap transition-colors',
                    tab === item.id
                      ? 'bg-ink-900 border-ink-900 text-paper-50'
                      : 'bg-white border-paper-300 text-ink-700 hover:bg-paper-200',
                  )}
                >
                  <span className="flex items-center gap-2">
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.5 font-mono text-[9.5px] font-semibold',
                        tab === item.id
                          ? 'bg-paper-50/20 text-paper-50'
                          : 'bg-[#FDF5E8] text-studio-amber',
                      )}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Desktop categorized left sidebar */}
          <nav
            data-tour="hrms-nav"
            aria-label="HRMS modules"
            className="hidden md:block space-y-4 md:sticky md:top-20"
          >
            {navGroups.map((group) => {
              const groupItems = visibleNav.filter((item) => item.group === group.key);
              if (groupItems.length === 0) return null;
              return (
                <div key={group.key} className="space-y-1">
                  <p className="px-3 pb-0.5 font-mono text-[10px] uppercase tracking-[0.08em] text-ink-400">
                    {group.title}
                  </p>
                  {groupItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => selectTab(item.id)}
                        className={cn(
                          'w-full flex items-center justify-between gap-2 rounded-md px-3 py-2 text-xs font-medium text-left transition-colors',
                          tab === item.id
                            ? 'bg-ink-900 text-paper-50 shadow-sm'
                            : 'text-ink-700 hover:bg-paper-200',
                        )}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {item.badge !== undefined && item.badge > 0 && (
                          <span
                            className={cn(
                              'rounded-full px-1.5 py-0.5 font-mono text-[9.5px] font-semibold shrink-0',
                              tab === item.id
                                ? 'bg-paper-50/20 text-paper-50'
                                : 'bg-[#FDF5E8] text-studio-amber',
                            )}
                          >
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </nav>
        </aside>

        {/* Main Content Column */}
        <main className="md:col-span-9 lg:col-span-9 xl:col-span-10 space-y-5 min-w-0">
          {/* TAB 1: OVERVIEW & ORG CHART */}
          {tab === 'overview' && (
            <div className="space-y-5">
              {/* Top Clickable KPI Strip */}
              <div data-tour="hrms-kpis" className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <button
                  type="button"
                  onClick={() => selectTab(canManageHrms ? 'people' : 'overview')}
                  className="rounded-lg border border-paper-300 bg-white p-4 text-left hover:border-ink-400 hover:shadow-sm transition-all"
                >
                  <p className="font-mono text-[10px] uppercase text-ink-400">Active Headcount</p>
                  <p className="mt-1 font-mono text-2xl font-semibold text-ink-900">
                    {overview?.headcount ?? directory.length}
                  </p>
                  <p className="text-[11px] text-ink-500 mt-0.5">
                    {overview?.departmentsCount ?? departments.length} departments
                    {canManageHrms ? ' · View →' : ''}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => selectTab(canManageHrms ? 'attendance' : 'timesheets')}
                  className="rounded-lg border border-paper-300 bg-white p-4 text-left hover:border-ink-400 hover:shadow-sm transition-all"
                >
                  <p className="font-mono text-[10px] uppercase text-ink-400">Clocked In / Break</p>
                  <p className="mt-1 font-mono text-2xl font-semibold text-studio-emerald">
                    {overview?.clockedInToday ?? 0}
                    <span className="text-sm font-normal text-studio-amber ml-1.5">
                      ({overview?.onBreakToday ?? 0} break)
                    </span>
                  </p>
                  <p className="text-[11px] text-ink-500 mt-0.5">
                    Shift {attPolicy.shiftStartTime}–{attPolicy.shiftEndTime} · Open →
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if ((overview?.pendingLeavesCount ?? 0) > 0) selectTab('leaves');
                    else if ((overview?.pendingExpensesCount ?? 0) > 0) selectTab('expenses');
                    else selectTab(canManageHrms ? 'attendance' : 'leaves');
                  }}
                  className="rounded-lg border border-paper-300 bg-white p-4 text-left hover:border-ink-400 hover:shadow-sm transition-all"
                >
                  <p className="font-mono text-[10px] uppercase text-ink-400">Pending Approvals</p>
                  <p className="mt-1 font-mono text-2xl font-semibold text-studio-amber">
                    {(overview?.pendingLeavesCount ?? 0) +
                      (overview?.pendingExpensesCount ?? 0) +
                      (overview?.pendingRegularizations ?? 0)}
                  </p>
                  <p className="text-[11px] text-ink-500 mt-0.5">
                    {overview?.pendingLeavesCount ?? 0} leaves · {overview?.pendingExpensesCount ?? 0}{' '}
                    claims · Review →
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => selectTab('payroll')}
                  className="rounded-lg border border-paper-300 bg-white p-4 text-left hover:border-ink-400 hover:shadow-sm transition-all"
                >
                  <p className="font-mono text-[10px] uppercase text-ink-400">
                    Payroll ({overview?.currentMonth ?? 'Month'})
                  </p>
                  <p className="mt-1 font-mono text-2xl font-semibold text-ink-900">
                    {overview?.currentMonthPayrollCount ?? 0}
                  </p>
                  <p className="text-[11px] text-ink-500 mt-0.5">
                    Payday: Day {hrmsSettings.payCycleDay} · {hrmsSettings.currency} · Open →
                  </p>
                </button>
              </div>

              {/* Upcoming Birthdays & Work Anniversaries Strip (Next 30 Days) */}
              <div className="rounded-lg border border-paper-300 bg-white p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Cake className="h-4 w-4 text-studio-amber" />
                    <h3 className="text-xs font-semibold text-ink-900">
                      Upcoming Birthdays &amp; Work Anniversaries (Next 30 Days)
                    </h3>
                  </div>
                  <span className="font-mono text-[10px] text-ink-400">
                    {upcomingCelebrations.length} UPCOMING
                  </span>
                </div>
                {upcomingCelebrations.length === 0 ? (
                  <p className="text-[11px] text-ink-500">
                    No birthdays or work anniversaries in the next 30 days.
                    {canManageHrms && (
                      <>
                        {' '}
                        Add employee Date of Birth &amp; Joining Date in{' '}
                        <button
                          type="button"
                          onClick={() => selectTab('people')}
                          className="font-semibold text-studio-emerald hover:underline"
                        >
                          People &amp; HR Master
                        </button>
                        .
                      </>
                    )}
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {upcomingCelebrations.map((c) => (
                      <div
                        key={`${c.membershipId}-${c.kind}`}
                        className="inline-flex items-center gap-2 rounded-lg border border-paper-200 bg-paper-50 px-3 py-2 text-xs"
                      >
                        <span className="text-base leading-none">
                          {c.kind === 'BIRTHDAY' ? '🎂' : '🎉'}
                        </span>
                        <div>
                          <p className="font-semibold text-ink-900 leading-tight">{c.fullName}</p>
                          <p className="text-[10.5px] text-ink-500">
                            {c.kind === 'BIRTHDAY'
                              ? 'Birthday'
                              : `${c.years} yr Work Anniversary`}{' '}
                            ·{' '}
                            <strong
                              className={
                                c.daysUntil === 0 ? 'text-studio-emerald' : 'text-ink-700'
                              }
                            >
                              {c.daysUntil === 0
                                ? 'Today!'
                                : c.daysUntil === 1
                                  ? 'Tomorrow'
                                  : `In ${c.daysUntil}d (${c.date})`}
                            </strong>
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Active Break Policy Highlight Banner */}
              <div className="rounded-lg border border-[#DFCEBC] bg-[#FAF4ED] p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <Coffee className="h-4 w-4 text-[#7F5225] mt-0.5 shrink-0" />
                  <div>
                    <p className="text-xs font-semibold text-[#5E3A17]">
                      Company Break Time Policy (Live in Employee Office)
                    </p>
                    <p className="text-[11px] text-[#7F5225] mt-0.5">
                      Min break: <strong>{attPolicy.minBreakMinutes ?? 5} min</strong> · Max single
                      break: <strong>{attPolicy.maxBreakMinutes ?? 30} min</strong> · Daily cap:{' '}
                      <strong>{attPolicy.maxDailyBreakMinutes ?? 60} min</strong> · Max{' '}
                      <strong>{attPolicy.maxBreaksPerDay ?? 4} breaks/day</strong> (Paid allowance:{' '}
                      {attPolicy.paidBreakMinutes ?? 30}m)
                    </p>
                  </div>
                </div>
                {canManageHrms && (
                  <button
                    type="button"
                    onClick={() => selectTab('attendance')}
                    className="rounded-md border border-[#C9AF94] bg-white px-3 py-1.5 text-xs font-medium text-[#5E3A17] hover:bg-[#F3E7DA]"
                  >
                    Configure Break Rules
                  </button>
                )}
              </div>

              {/* Quick My Leave Balances Strip */}
              <div className="rounded-lg border border-paper-300 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-ink-900">
                    Your Annual Leave Balances ({new Date().getFullYear()})
                  </h3>
                  <button
                    type="button"
                    onClick={() => selectTab('leaves')}
                    className="text-[11px] font-medium text-studio-emerald hover:underline"
                  >
                    Apply / Manage Leaves →
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  {myLeaveBalances.map((b) => (
                    <div
                      key={b.type}
                      className="rounded-md border border-paper-200 bg-paper-50 px-3 py-2"
                    >
                      <p className="font-mono text-[10px] text-ink-500">{b.type}</p>
                      <p className="mt-0.5 font-mono text-base font-semibold text-ink-900">
                        {b.remaining}
                        <span className="text-[11px] font-normal text-ink-400"> / {b.quota}d</span>
                      </p>
                      <p className="text-[10px] text-ink-400">
                        Used {b.used}d{b.pending > 0 ? ` · ${b.pending}d pending` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Visual Org Chart */}
              <HrmsOrgChart directory={directory} />
            </div>
          )}

          {/* TAB: LIVE OCCUPANCY (WORKFORCE VISIBILITY FOR HR / MANAGER / CEO) */}
          {tab === 'occupancy' && canManageHrms && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-lg border border-paper-300 bg-white p-4">
                  <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-400">
                    Online Now
                  </p>
                  <p className="mt-1.5 font-mono text-2xl font-semibold text-studio-emerald">
                    {onlineMembers.length}
                    <span className="text-xs font-normal text-ink-400"> / {directory.length}</span>
                  </p>
                </div>
                <div className="rounded-lg border border-paper-300 bg-white p-4">
                  <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-400">
                    Working / Available
                  </p>
                  <p className="mt-1.5 font-mono text-2xl font-semibold text-ink-900">
                    {
                      onlineMembers.filter(
                        (m) => m.status === 'WORKING' || m.status === 'AVAILABLE',
                      ).length
                    }
                  </p>
                </div>
                <div className="rounded-lg border border-paper-300 bg-white p-4">
                  <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-400">
                    On Break
                  </p>
                  <p className="mt-1.5 font-mono text-2xl font-semibold text-studio-amber">
                    {onlineMembers.filter((m) => m.status === 'ON_BREAK').length}
                  </p>
                </div>
                <div className="rounded-lg border border-paper-300 bg-white p-4">
                  <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-400">
                    In Meeting / Busy
                  </p>
                  <p className="mt-1.5 font-mono text-2xl font-semibold text-ink-900">
                    {
                      onlineMembers.filter(
                        (m) => m.status === 'IN_MEETING' || m.status === 'BUSY',
                      ).length
                    }
                  </p>
                </div>
              </div>

              <div className="rounded-lg border border-paper-300 bg-white overflow-hidden">
                <div className="px-4 py-3 border-b border-paper-200 bg-paper-50 flex items-center justify-between">
                  <h2 className="text-xs font-semibold text-ink-900">Real-Time Room Occupancy</h2>
                  <span className="font-mono text-[10px] text-studio-emerald">LIVE STREAM</span>
                </div>
                <div className="divide-y divide-paper-200">
                  {rooms.map((r) => {
                    const inside = onlineMembers.filter((p) => p.roomId === r.id);
                    const pct = Math.min(
                      100,
                      Math.round((inside.length / Math.max(1, r.capacity)) * 100),
                    );
                    return (
                      <div key={r.id} className="px-4 py-3 flex items-center justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[10px] text-ink-400">
                              {r.layout.roomCode}
                            </span>
                            <span className="text-xs font-semibold text-ink-900">{r.name}</span>
                            <span className="font-mono text-[10px] text-ink-400">({r.type})</span>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full max-w-xs rounded-full bg-paper-200 overflow-hidden">
                            <div
                              className="h-full bg-ink-900 transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="flex -space-x-1.5">
                            {inside.slice(0, 6).map((p) => (
                              <Avatar
                                key={p.membershipId}
                                name={p.fullName}
                                avatarUrl={p.avatarUrl}
                                seed={p.membershipId}
                                size="xs"
                                isSpeaking={p.isSpeaking && !p.isMuted}
                              />
                            ))}
                          </div>
                          <span className="font-mono text-xs text-ink-700 w-12 text-right">
                            {inside.length}/{r.capacity}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-lg border border-paper-300 bg-white overflow-hidden">
                <div className="px-4 py-3 border-b border-paper-200 bg-paper-50 flex items-center justify-between">
                  <h2 className="text-xs font-semibold text-ink-900">
                    Online Employees ({onlineMembers.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => selectTab('attendance')}
                    className="text-[11px] font-medium text-studio-emerald hover:underline"
                  >
                    Open Attendance Sheet →
                  </button>
                </div>
                {onlineMembers.length === 0 ? (
                  <p className="px-4 py-6 text-center text-xs text-ink-400">
                    No employees currently online in the virtual office.
                  </p>
                ) : (
                  <div className="divide-y divide-paper-200">
                    {onlineMembers.map((m) => {
                      const rm = rooms.find((r) => r.id === m.roomId);
                      const meta = STATUS_META[m.status] ?? STATUS_META.AVAILABLE;
                      return (
                        <div
                          key={m.membershipId}
                          className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Avatar
                              name={m.fullName}
                              avatarUrl={m.avatarUrl}
                              seed={m.membershipId}
                              size="xs"
                              status={m.status}
                              isSpeaking={m.isSpeaking && !m.isMuted}
                            />
                            <div className="min-w-0">
                              <p className="font-medium text-ink-900 truncate">{m.fullName}</p>
                              <p className="text-[10.5px] text-ink-500 truncate">
                                {m.jobTitle} · {m.roleName}
                                {m.statusMessage ? ` · "${m.statusMessage}"` : ''}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono text-[10.5px] text-ink-600">
                              {rm ? rm.name : 'Corridor'}
                            </span>
                            <span className="inline-flex items-center gap-1 rounded border border-paper-300 bg-paper-50 px-2 py-0.5 text-[10px] font-medium text-ink-700">
                              <span className={cn('h-1.5 w-1.5 rounded-full', meta.dotClass)} />
                              {meta.label}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: PEOPLE & HR MASTER (HR / MANAGER / CEO) */}
          {tab === 'people' && canManageHrms && (
            <HrmsPeoplePanel
              directory={directory}
              departments={departments}
              currency={hrmsSettings.currency}
              onMemberUpdated={(updated) => {
                setDirectory((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
              }}
              onFlash={flash}
            />
          )}

          {/* TAB 3: ATTENDANCE, SHIFT & BREAK POLICY (HR / MANAGER / CEO) */}
          {tab === 'attendance' && canManageHrms && (
            <AdminAttendancePanel
              company={company}
              refreshSignal={attendanceRefreshSignal}
              onCompanyUpdated={(updated) => setCompany(updated)}
              onFlash={flash}
            />
          )}

          {/* TAB 4: LEAVES & BALANCES */}
          {tab === 'leaves' && (
            <div className="space-y-5">
              {/* Annual Balances */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {myLeaveBalances.map((b) => (
                  <div
                    key={b.type}
                    className="rounded-lg border border-paper-300 bg-white p-3.5"
                  >
                    <p className="font-mono text-[10px] uppercase text-ink-400">{b.type} Leave</p>
                    <p className="mt-1 font-mono text-xl font-semibold text-ink-900">
                      {b.remaining}d
                    </p>
                    <p className="text-[10.5px] text-ink-500">
                      Quota {b.quota}d · Used {b.used}d
                    </p>
                  </div>
                ))}
              </div>

              {/* Self-Service Apply Leave Form */}
              <form
                onSubmit={handleApplyLeave}
                className="rounded-lg border border-paper-300 bg-white p-4 space-y-3"
              >
                <h2 className="text-xs font-semibold text-ink-900">Apply for Leave / WFH</h2>
                <div className="grid sm:grid-cols-4 gap-2.5">
                  <select
                    value={leaveType}
                    onChange={(e) => setLeaveType(e.target.value as LeaveType)}
                    className="rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
                  >
                    <option value="CASUAL">Casual Leave (CL)</option>
                    <option value="SICK">Sick Leave (SL)</option>
                    <option value="EARNED">Earned / Paid Leave (EL)</option>
                    <option value="WFH">Work From Home (WFH)</option>
                    <option value="UNPAID">Unpaid Leave (LOP)</option>
                  </select>
                  <input
                    type="date"
                    required
                    value={leaveStart}
                    onChange={(e) => setLeaveStart(e.target.value)}
                    className="rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="date"
                    required
                    value={leaveEnd}
                    onChange={(e) => setLeaveEnd(e.target.value)}
                    className="rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={applyingLeave}
                    className="inline-flex items-center justify-center gap-1 rounded bg-ink-900 px-3 py-1.5 text-xs font-medium text-paper-50 hover:bg-ink-700 disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {applyingLeave ? 'Submitting...' : 'Submit Leave'}
                  </button>
                </div>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={leaveReason}
                  onChange={(e) => setLeaveReason(e.target.value)}
                  placeholder="Reason for leave..."
                  className="w-full rounded border border-paper-300 bg-paper-50 px-3 py-1.5 text-xs"
                />
              </form>

              {/* My Leave History + Holidays */}
              <div className="grid lg:grid-cols-2 gap-4">
                <div className="rounded-lg border border-paper-300 bg-white p-4 space-y-2.5">
                  <h3 className="text-xs font-semibold text-ink-900">Your Leave Requests</h3>
                  {myLeaves.length === 0 ? (
                    <p className="text-xs text-ink-400 py-4 text-center">No leave requests yet.</p>
                  ) : (
                    myLeaves.map((l) => (
                      <div
                        key={l.id}
                        className="rounded border border-paper-200 bg-paper-50 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <p className="font-medium text-ink-900">
                            {l.type} · {l.startDate} → {l.endDate} ({l.daysCount}d)
                          </p>
                          <p className="text-[11px] text-ink-500">{l.reason}</p>
                        </div>
                        <span
                          className={cn(
                            'rounded border px-1.5 py-0.5 font-mono text-[10px]',
                            l.status === 'APPROVED'
                              ? 'border-[#C1DFCE] bg-[#ECF6F0] text-studio-emerald'
                              : l.status === 'REJECTED'
                                ? 'border-[#E5C5C1] bg-[#FBEFED] text-studio-brick'
                                : 'border-[#E8D0AC] bg-[#FDF5E8] text-studio-amber',
                          )}
                        >
                          {l.status}
                        </span>
                      </div>
                    ))
                  )}
                </div>

                <div className="rounded-lg border border-paper-300 bg-white p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-ink-900">Company Holidays</h3>
                    {canManageHrms && (
                      <button
                        type="button"
                        onClick={() => selectTab('attendance')}
                        className="text-[11px] text-studio-emerald hover:underline"
                      >
                        Manage Holidays &amp; Approvals →
                      </button>
                    )}
                  </div>
                  {holidays.length === 0 ? (
                    <p className="text-xs text-ink-400 py-4 text-center">No public holidays set.</p>
                  ) : (
                    holidays.map((h) => (
                      <div
                        key={h.id}
                        className="rounded border border-paper-200 bg-paper-50 px-3 py-2 flex items-center justify-between text-xs"
                      >
                        <span className="font-medium text-ink-900">{h.name}</span>
                        <span className="font-mono text-[11px] text-ink-500">{h.date}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: PAYROLL & PAYSLIPS */}
          {tab === 'payroll' && (
            <HrmsPayrollPanel
              company={company}
              canManageHrms={canManageHrms}
              onCompanyUpdated={(updated) => setCompany(updated)}
              onFlash={flash}
            />
          )}

          {/* TAB 6: EXPENSES & REIMBURSEMENTS */}
          {tab === 'expenses' && (
            <HrmsExpensesPanel
              canManageHrms={canManageHrms}
              currency={hrmsSettings.currency}
              onFlash={flash}
            />
          )}

          {/* TAB 7: COMPANY ASSETS */}
          {tab === 'assets' && (
            <HrmsAssetsPanel
              canManageHrms={canManageHrms}
              directory={directory}
              onFlash={flash}
            />
          )}

          {/* TAB 8: ONBOARDING & EXIT CHECKLISTS */}
          {tab === 'checklists' && (
            <HrmsChecklistsPanel
              canManageHrms={canManageHrms}
              directory={directory}
              onFlash={flash}
            />
          )}

          {/* TAB 9: GOALS & APPRAISALS */}
          {tab === 'performance' && (
            <HrmsPerformancePanel
              canManageHrms={canManageHrms}
              directory={directory}
              selfMembershipId={selfMembership?.id ?? ''}
              onFlash={flash}
            />
          )}

          {/* TAB 10: POLICIES & HELPDESK */}
          {tab === 'policies' && (
            <HrmsPoliciesHelpdeskPanel canManageHrms={canManageHrms} onFlash={flash} />
          )}

          {/* TAB 11: MULTI-SHIFT ROSTER */}
          {tab === 'shifts' && (
            <HrmsShiftRosterPanel
              canManageHrms={canManageHrms}
              directory={directory}
              selfMembershipId={selfMembership?.id ?? ''}
              onFlash={flash}
            />
          )}

          {/* TAB 12: PROJECT TIMESHEETS */}
          {tab === 'timesheets' && (
            <HrmsTimesheetsPanel
              canManageHrms={canManageHrms}
              selfMembershipId={selfMembership?.id ?? ''}
              onFlash={flash}
            />
          )}

          {/* TAB 13: OFFER & EXPERIENCE LETTER GENERATOR */}
          {tab === 'letters' && canManageHrms && (
            <HrmsLetterGeneratorPanel
              company={company}
              directory={directory}
              currency={hrmsSettings.currency}
            />
          )}
        </main>
      </div>

      {/* HRMS Contextual Mini-Tour */}
      <GuidedTourOverlay
        open={tourOpen}
        steps={hrmsTourSteps}
        tourLabel={canManageHrms ? 'HRMS Suite Tour' : 'My HR Tour'}
        onComplete={finishHrmsTour}
        onSkip={finishHrmsTour}
      />
    </div>
  );
}
