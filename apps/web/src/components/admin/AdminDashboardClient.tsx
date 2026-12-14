'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Armchair,
  ArrowLeft,
  Briefcase,
  Check,
  Compass,
  Copy,
  DoorOpen,
  Download,
  FileText,
  FolderKanban,
  KeyRound,
  Plug,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  getDefaultSeatCountForRoomType,
  MAX_ROOM_SEATS,
  type CompanyDTO,
  type DepartmentDTO,
  type EmployeeStatus,
  type InvitationDTO,
  type MembershipDTO,
  type RoleDTO,
  type RoomAccessType,
  type RoomDTO,
  type RoomPermissionDTO,
  type RoomType,
  type RoomZone,
} from '@vo/shared';
import { Avatar } from '@/components/Avatar';
import { CompanyLogo } from '@/components/ui/CompanyLogo';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { GuidedTourOverlay, type TourStep } from '@/components/ui/GuidedTourOverlay';
import { describeSeatLayout } from '@/components/office/CreateRoomModal';
import { cn } from '@/lib/cn';
import { downloadCsv } from '@/lib/csvExport';
import { getAdminBootstrapCache, setAdminBootstrapCache } from '@/lib/workspaceClientCache';
import {
  AdminAuditLogsPanel,
  AdminIntegrationsPanel,
} from './AdminIntegrationsAuditPanel';

type AdminTab =
  | 'employees'
  | 'rooms'
  | 'permissions'
  | 'roles'
  | 'departments'
  | 'integrations'
  | 'audit'
  | 'settings';

const VALID_ADMIN_TABS: readonly AdminTab[] = [
  'employees',
  'rooms',
  'permissions',
  'roles',
  'departments',
  'integrations',
  'audit',
  'settings',
];

function isAdminTab(value: string | null): value is AdminTab {
  return Boolean(value && VALID_ADMIN_TABS.includes(value as AdminTab));
}

interface AdminDashboardClientProps {
  companySlug: string;
}

const ACCESS_OPTIONS: Array<{ value: RoomAccessType; label: string; style: string }> = [
  { value: 'DIRECT_ENTRY', label: 'Direct Entry', style: 'text-studio-emerald bg-[#ECF6F0] border-[#C9E5D5]' },
  { value: 'KNOCK_REQUIRED', label: 'Knock Required', style: 'text-studio-amber bg-[#FDF5E8] border-[#E8D0AC]' },
  { value: 'RESTRICTED', label: 'Restricted', style: 'text-studio-brick bg-[#FBEFED] border-[#E5C5C1]' },
];

interface AdminBootstrapPayload {
  company: CompanyDTO;
  rooms?: RoomDTO[];
  roles?: RoleDTO[];
  departments?: DepartmentDTO[];
  members?: MembershipDTO[];
  invitations?: InvitationDTO[];
  permissions?: RoomPermissionDTO[];
}

export function AdminDashboardClient({ companySlug }: AdminDashboardClientProps) {
  const router = useRouter();
  const cachedBoot = getAdminBootstrapCache<AdminBootstrapPayload>(companySlug);
  const bootAbortRef = useRef<AbortController | null>(null);

  const [tab, setTab] = useState<AdminTab>('employees');
  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    onConfirm: () => Promise<void> | void;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(`ra:prefs:adminTourDone:${companySlug}`) !== 'true') {
        setTourOpen(true);
      }
    } catch {
      // ignore
    }
  }, [companySlug]);

  const finishAdminTour = useCallback(() => {
    setTourOpen(false);
    try {
      window.localStorage.setItem(`ra:prefs:adminTourDone:${companySlug}`, 'true');
    } catch {
      // ignore
    }
  }, [companySlug]);

  const adminTourSteps = useMemo<TourStep[]>(
    () => [
      {
        id: 'admin-nav',
        target: '[data-tour="admin-nav"]',
        badge: 'Admin Console',
        title: 'Control Rooms, People & Access Rules',
        description:
          'Everything you need to run your virtual office lives here: invite employees, create 3D rooms, set room permissions in Access Matrix, manage roles & departments, and review audit logs.',
        tip: 'All destructive actions ask for confirmation first so you never delete something by mistake.',
        icon: <Shield className="h-4 w-4" />,
      },
      {
        id: 'admin-main',
        target: '[data-tour="admin-main"]',
        centerCard: true,
        badge: 'Quick Start',
        title: 'Invite Your Team in Seconds',
        description:
          'Send workspace invites by email or copy an instant invite link right from Employees & Invites. New teammates land directly inside your virtual office ready to talk.',
        icon: <UserPlus className="h-4 w-4" />,
      },
      {
        id: 'admin-header-nav',
        target: '[data-tour="admin-header-nav"]',
        badge: 'Navigation',
        title: 'Return to the Office or Open HRMS',
        description:
          'Jump back onto the live Floor Plan or switch straight into the HRMS Suite anytime. You can replay this tour using the Tour button in the top bar.',
        icon: <Briefcase className="h-4 w-4" />,
      },
    ],
    [],
  );

  // Sync active tab with ?tab=... in URL so refresh / Back preserves position
  useEffect(() => {
    const readFromUrl = () => {
      const param = new URLSearchParams(window.location.search).get('tab');
      if (isAdminTab(param)) setTab(param);
    };
    readFromUrl();
    window.addEventListener('popstate', readFromUrl);
    return () => window.removeEventListener('popstate', readFromUrl);
  }, []);

  const selectTab = useCallback((next: AdminTab) => {
    setTab(next);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', next);
      window.history.replaceState(null, '', url.toString());
    }
  }, []);
  const [loading, setLoading] = useState(() => !cachedBoot?.company);
  const [busyForm, setBusyForm] = useState<
    null | 'invite' | 'room' | 'role' | 'dept' | 'settings'
  >(null);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const [company, setCompany] = useState<CompanyDTO | null>(() => cachedBoot?.company ?? null);
  const [rooms, setRooms] = useState<RoomDTO[]>(() => cachedBoot?.rooms ?? []);
  const [roles, setRoles] = useState<RoleDTO[]>(() => cachedBoot?.roles ?? []);
  const [departments, setDepartments] = useState<DepartmentDTO[]>(
    () => cachedBoot?.departments ?? [],
  );
  const [members, setMembers] = useState<MembershipDTO[]>(() => cachedBoot?.members ?? []);
  const [invitations, setInvitations] = useState<InvitationDTO[]>(
    () => cachedBoot?.invitations ?? [],
  );
  const [permissions, setPermissions] = useState<RoomPermissionDTO[]>(
    () => cachedBoot?.permissions ?? [],
  );

  // Invite Form State
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRoleId, setInviteRoleId] = useState(
    () =>
      cachedBoot?.roles?.find((r) => r.isDefault)?.id ??
      cachedBoot?.roles?.[0]?.id ??
      '',
  );
  const [inviteDeptId, setInviteDeptId] = useState('');
  const [inviteTitle, setInviteTitle] = useState('Team Member');
  const [lastInviteUrl, setLastInviteUrl] = useState('');
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [resendingInviteId, setResendingInviteId] = useState<string | null>(null);

  // Employee & Room Table Filters
  const [memberSearch, setMemberSearch] = useState('');
  const [memberRoleFilter, setMemberRoleFilter] = useState('');
  const [memberDeptFilter, setMemberDeptFilter] = useState('');
  const [memberStatusFilter, setMemberStatusFilter] = useState<'' | 'ACTIVE' | 'SUSPENDED'>('');
  const [roomSearch, setRoomSearch] = useState('');
  const [roomAccessFilter, setRoomAccessFilter] = useState<'' | RoomAccessType>('');

  // Room Form State
  const [roomName, setRoomName] = useState('');
  const [roomType, setRoomType] = useState<RoomType>('WORK');
  const [roomZone, setRoomZone] = useState<RoomZone>('WORKSPACE');
  const [roomSeatCount, setRoomSeatCount] = useState(10);
  const [roomCapacity, setRoomCapacity] = useState(16);
  const [roomDefaultAccess, setRoomDefaultAccess] = useState<RoomAccessType>('DIRECT_ENTRY');
  const [roomAutoStatus, setRoomAutoStatus] = useState<EmployeeStatus>('WORKING');
  const [roomRetentionDays, setRoomRetentionDays] = useState('30');
  const [roomHideKnockHistory, setRoomHideKnockHistory] = useState(true);
  const [roomDescription, setRoomDescription] = useState('');

  // Role Form State
  const [roleName, setRoleName] = useState('');
  const [roleHierarchy, setRoleHierarchy] = useState(30);
  const [rolePerms, setRolePerms] = useState({
    manageCompany: false,
    manageEmployees: false,
    manageRoles: false,
    manageRooms: false,
    managePermissions: false,
    viewLiveDashboard: false,
    enterFullRooms: false,
  });

  // Department Form State
  const [deptName, setDeptName] = useState('');
  const [deptColor, setDeptColor] = useState('#2B5B84');
  const [deptDefaultRoomId, setDeptDefaultRoomId] = useState('');

  // Individual Permission Override Form
  const [overrideRoomId, setOverrideRoomId] = useState(
    () => cachedBoot?.rooms?.[0]?.id ?? '',
  );
  const [overrideMemberId, setOverrideMemberId] = useState(
    () => cachedBoot?.members?.[0]?.id ?? '',
  );
  const [overrideAccess, setOverrideAccess] = useState<RoomAccessType>('DIRECT_ENTRY');
  const [overrideCanApprove, setOverrideCanApprove] = useState(false);

  // Settings Form State
  const [settingsName, setSettingsName] = useState(() => cachedBoot?.company?.name ?? '');
  const [settingsLogoUrl, setSettingsLogoUrl] = useState(() => cachedBoot?.company?.logoUrl ?? '');
  const [knockTimeout, setKnockTimeout] = useState(
    () => cachedBoot?.company?.settings.knockTimeoutSeconds ?? 45,
  );
  const [rejectCooldown, setRejectCooldown] = useState(
    () => cachedBoot?.company?.settings.knockRejectCooldownSeconds ?? 30,
  );
  const [largeRoomMute, setLargeRoomMute] = useState(
    () => cachedBoot?.company?.settings.defaultJoinMutedInLargeRooms ?? true,
  );
  const [largeRoomThreshold, setLargeRoomThreshold] = useState(
    () => cachedBoot?.company?.settings.largeRoomThreshold ?? 8,
  );
  const [allowAdminBypass, setAllowAdminBypass] = useState(
    () => cachedBoot?.company?.settings.allowAdminBypassRestricted ?? false,
  );
  const [defaultRetention, setDefaultRetention] = useState(() =>
    cachedBoot?.company?.settings.defaultChatRetentionDays
      ? String(cachedBoot.company.settings.defaultChatRetentionDays)
      : '30',
  );

  const flash = useCallback((tone: 'ok' | 'err', text: string) => {
    setNotice({ tone, text });
    setTimeout(() => setNotice(null), 4000);
  }, []);

  const prepareRouteLeave = useCallback(() => {
    bootAbortRef.current?.abort();
    bootAbortRef.current = null;
  }, []);

  const loadAll = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const res = await fetch('/api/admin/bootstrap', { cache: 'no-store', signal });
        if (res.status === 401) {
          router.replace('/login');
          return;
        }
        if (res.status === 403) {
          router.replace(`/w/${companySlug}/office`);
          return;
        }
        if (!res.ok) return;

        const boot = (await res.json()) as AdminBootstrapPayload;
        if (boot.company?.slug && boot.company.slug !== companySlug) {
          router.replace(`/w/${boot.company.slug}/admin`);
          return;
        }

        setAdminBootstrapCache(companySlug, boot);
        setCompany(boot.company);
        setRooms(boot.rooms ?? []);
        setRoles(boot.roles ?? []);
        setDepartments(boot.departments ?? []);
        setMembers(boot.members ?? []);
        setInvitations(boot.invitations ?? []);
        setPermissions(boot.permissions ?? []);

        setSettingsName(boot.company.name);
        setSettingsLogoUrl(boot.company.logoUrl ?? '');
        setKnockTimeout(boot.company.settings.knockTimeoutSeconds);
        setRejectCooldown(boot.company.settings.knockRejectCooldownSeconds);
        setLargeRoomMute(boot.company.settings.defaultJoinMutedInLargeRooms);
        setLargeRoomThreshold(boot.company.settings.largeRoomThreshold);
        setAllowAdminBypass(boot.company.settings.allowAdminBypassRestricted);
        setDefaultRetention(
          boot.company.settings.defaultChatRetentionDays
            ? String(boot.company.settings.defaultChatRetentionDays)
            : '',
        );

        if (boot.roles?.length) {
          const def = boot.roles.find((r: RoleDTO) => r.isDefault) ?? boot.roles[0]!;
          setInviteRoleId((prev) => prev || def.id);
        }
        if (boot.rooms?.length) {
          setOverrideRoomId((prev) => prev || boot.rooms![0]!.id);
        }
        if (boot.members?.length) {
          setOverrideMemberId((prev) => prev || boot.members![0]!.id);
        }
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

  useEffect(() => {
    const controller = new AbortController();
    bootAbortRef.current = controller;
    void loadAll(controller.signal);
    return () => {
      controller.abort();
      if (bootAbortRef.current === controller) {
        bootAbortRef.current = null;
      }
    };
  }, [loadAll]);

  const rolePermLookup = useMemo(() => {
    const map = new Map<string, RoomPermissionDTO>();
    for (const p of permissions) {
      if (p.targetType === 'ROLE') {
        map.set(`${p.roomId}:${p.targetId}`, p);
      }
    }
    return map;
  }, [permissions]);

  const memberOverrides = useMemo(
    () => permissions.filter((p) => p.targetType === 'MEMBERSHIP'),
    [permissions],
  );

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return members.filter((m) => {
      if (memberRoleFilter && m.roleId !== memberRoleFilter) return false;
      if (memberDeptFilter === '__none__' && m.departmentId) return false;
      if (memberDeptFilter && memberDeptFilter !== '__none__' && m.departmentId !== memberDeptFilter) {
        return false;
      }
      if (memberStatusFilter && m.statusState !== memberStatusFilter) return false;
      if (!q) return true;
      return (
        m.user.fullName.toLowerCase().includes(q) ||
        m.user.email.toLowerCase().includes(q) ||
        m.jobTitle.toLowerCase().includes(q)
      );
    });
  }, [members, memberSearch, memberRoleFilter, memberDeptFilter, memberStatusFilter]);

  const filteredRooms = useMemo(() => {
    const q = roomSearch.trim().toLowerCase();
    return rooms.filter((r) => {
      if (roomAccessFilter && r.defaultAccess !== roomAccessFilter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.layout.roomCode.toLowerCase().includes(q) ||
        r.type.toLowerCase().includes(q)
      );
    });
  }, [rooms, roomSearch, roomAccessFilter]);

  const hasMemberFilters = Boolean(
    memberSearch.trim() || memberRoleFilter || memberDeptFilter || memberStatusFilter,
  );

  // Handlers (optimistic & direct state updates — zero redundant 4-endpoint reloads)
  async function handleInvite(e: FormEvent) {
    e.preventDefault();
    if (busyForm === 'invite') return;
    setBusyForm('invite');
    try {
      const res = await fetch('/api/admin/invitations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: inviteEmail,
          roleId: inviteRoleId,
          departmentId: inviteDeptId || null,
          jobTitle: inviteTitle,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        flash('err', data.error ?? 'Failed to invite employee');
        return;
      }
      const created = data.invitation as InvitationDTO;
      setInviteEmail('');
      setLastInviteUrl(created.inviteUrl ?? '');
      setInvitations((prev) => [
        created,
        ...prev.filter((inv) => inv.email !== created.email && inv.id !== created.id),
      ]);
      flash('ok', `Invitation created for ${created.email}`);
    } finally {
      setBusyForm(null);
    }
  }

  async function handleResendInvite(invId: string, email: string) {
    if (resendingInviteId) return;
    setResendingInviteId(invId);
    try {
      const res = await fetch(`/api/admin/invitations/${invId}`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        flash('err', data.error ?? 'Failed to resend invitation');
        return;
      }
      const updated = data.invitation as InvitationDTO | undefined;
      if (updated?.inviteUrl) {
        setLastInviteUrl(updated.inviteUrl);
        if (navigator.clipboard) {
          void navigator.clipboard.writeText(updated.inviteUrl).catch(() => {});
          setCopiedInvite(true);
          setTimeout(() => setCopiedInvite(false), 2500);
        }
      }
      if (updated) {
        setInvitations((prev) => prev.map((item) => (item.id === invId ? updated : item)));
      }
      flash(
        'ok',
        data.emailDelivered
          ? `Fresh invitation emailed to ${email} and link copied`
          : `Fresh invite link generated & copied for ${email}`,
      );
    } catch {
      flash('err', 'Network error resending invitation');
    } finally {
      setResendingInviteId(null);
    }
  }

  async function handleRevokeInvite(id: string) {
    const prevInvitations = invitations;
    setInvitations((prev) => prev.filter((inv) => inv.id !== id));
    flash('ok', 'Invitation revoked');

    const res = await fetch(`/api/admin/invitations/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      setInvitations(prevInvitations);
      flash('err', 'Failed to revoke invitation');
    }
  }

  async function handleUpdateMember(membershipId: string, patch: Record<string, unknown>) {
    const prevMembers = members;
    setMembers((prev) =>
      prev.map((m) => {
        if (m.id !== membershipId) return m;
        const nextRole =
          typeof patch.roleId === 'string'
            ? (roles.find((r) => r.id === patch.roleId) ?? m.role)
            : m.role;
        const nextDept =
          patch.departmentId === null
            ? null
            : typeof patch.departmentId === 'string'
              ? (departments.find((d) => d.id === patch.departmentId) ?? m.department)
              : m.department;
        return {
          ...m,
          ...(typeof patch.roleId === 'string' ? { roleId: patch.roleId, role: nextRole } : {}),
          ...(patch.departmentId !== undefined
            ? {
                departmentId: (patch.departmentId as string | null) ?? null,
                department: nextDept,
              }
            : {}),
          ...(typeof patch.statusState === 'string'
            ? { statusState: patch.statusState as 'ACTIVE' | 'SUSPENDED' }
            : {}),
          ...(typeof patch.jobTitle === 'string' ? { jobTitle: patch.jobTitle } : {}),
        };
      }),
    );

    const res = await fetch(`/api/admin/members/${membershipId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (!res.ok) {
      setMembers(prevMembers);
      flash('err', data.error ?? 'Failed to update employee');
      return;
    }
    if (data.member) {
      setMembers((prev) =>
        prev.map((m) => (m.id === membershipId ? (data.member as MembershipDTO) : m)),
      );
    }
    flash('ok', 'Employee updated');
  }

  async function handleRemoveMember(membershipId: string) {
    const prevMembers = members;
    const prevPerms = permissions;
    setMembers((prev) => prev.filter((m) => m.id !== membershipId));
    setPermissions((prev) =>
      prev.filter((p) => !(p.targetType === 'MEMBERSHIP' && p.targetId === membershipId)),
    );
    flash('ok', 'Employee removed from workspace');

    const res = await fetch(`/api/admin/members/${membershipId}`, { method: 'DELETE' });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setMembers(prevMembers);
      setPermissions(prevPerms);
      flash('err', data.error ?? 'Failed to remove employee');
    }
  }

  async function handleCreateRoom(e: FormEvent) {
    e.preventDefault();
    if (busyForm === 'room') return;
    setBusyForm('room');
    try {
      const res = await fetch('/api/admin/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: roomName,
          type: roomType,
          zone: roomZone,
          seatCount: Number(roomSeatCount),
          capacity: Math.max(Number(roomCapacity), Number(roomSeatCount)),
          defaultAccess: roomDefaultAccess,
          autoStatusOnEnter: roomAutoStatus,
          description: roomDescription,
          chatConfig: {
            enabled: true,
            retentionDays: roomRetentionDays ? Number(roomRetentionDays) : null,
            hideHistoryForKnockGuests: roomHideKnockHistory,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        flash('err', data.error ?? 'Failed to create room');
        return;
      }
      const created = data.room as RoomDTO;
      setRooms((prev) => [...prev, created]);
      setRoomName('');
      setRoomDescription('');
      flash('ok', `Room "${created.name}" added to the floor plan`);
    } finally {
      setBusyForm(null);
    }
  }

  async function handleUpdateRoomDefaultAccess(roomId: string, defaultAccess: RoomAccessType) {
    const prevRooms = rooms;
    setRooms((prev) => prev.map((r) => (r.id === roomId ? { ...r, defaultAccess } : r)));

    const res = await fetch(`/api/admin/rooms/${roomId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ defaultAccess }),
    });
    if (!res.ok) {
      const data = await res.json();
      setRooms(prevRooms);
      flash('err', data.error ?? 'Failed to update room');
      return;
    }
    const data = await res.json();
    if (data.room) {
      setRooms((prev) => prev.map((r) => (r.id === roomId ? (data.room as RoomDTO) : r)));
    }
    flash('ok', 'Room default access updated');
  }

  async function handleUpdateRoomSeats(roomId: string, seatCount: number) {
    const clamped = Math.min(MAX_ROOM_SEATS, Math.max(1, Math.round(seatCount)));
    const prevRooms = rooms;
    setRooms((prev) =>
      prev.map((r) =>
        r.id === roomId
          ? { ...r, seatCount: clamped, capacity: Math.max(r.capacity, clamped) }
          : r,
      ),
    );

    const res = await fetch(`/api/admin/rooms/${roomId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ seatCount: clamped }),
    });
    if (!res.ok) {
      const data = await res.json();
      setRooms(prevRooms);
      flash('err', data.error ?? 'Failed to update room seats');
      return;
    }
    const data = await res.json();
    if (data.room) {
      setRooms((prev) => prev.map((r) => (r.id === roomId ? (data.room as RoomDTO) : r)));
    }
    flash('ok', `Updated room to ${clamped} 3D seats`);
  }

  async function handleDeleteRoom(roomId: string, name: string) {
    const prevRooms = rooms;
    const prevPerms = permissions;
    setRooms((prev) => prev.filter((r) => r.id !== roomId));
    setPermissions((prev) => prev.filter((p) => p.roomId !== roomId));
    flash('ok', `Room "${name}" removed`);

    const res = await fetch(`/api/admin/rooms/${roomId}`, { method: 'DELETE' });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setRooms(prevRooms);
      setPermissions(prevPerms);
      flash('err', data.error ?? 'Failed to delete room');
    }
  }

  async function handleUpsertPermission(params: {
    roomId: string;
    targetType: 'ROLE' | 'MEMBERSHIP';
    targetId: string;
    accessType: RoomAccessType;
    canApproveKnocks: boolean;
  }) {
    const prevPerms = permissions;
    const optimisticPerm: RoomPermissionDTO = {
      id: `temp-perm-${params.roomId}:${params.targetType}:${params.targetId}`,
      companyId: company?.id ?? '',
      roomId: params.roomId,
      targetType: params.targetType,
      targetId: params.targetId,
      accessType: params.accessType,
      canApproveKnocks: params.accessType === 'DIRECT_ENTRY' ? params.canApproveKnocks : false,
    };

    setPermissions((prev) => {
      const idx = prev.findIndex(
        (p) =>
          p.roomId === params.roomId &&
          p.targetType === params.targetType &&
          p.targetId === params.targetId,
      );
      if (idx === -1) return [...prev, optimisticPerm];
      const next = [...prev];
      next[idx] = { ...prev[idx]!, ...optimisticPerm, id: prev[idx]!.id };
      return next;
    });

    const res = await fetch('/api/admin/permissions', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!res.ok) {
      const data = await res.json();
      setPermissions(prevPerms);
      flash('err', data.error ?? 'Failed to update permission');
      return;
    }
    const data = await res.json();
    if (data.permission) {
      const saved = data.permission as RoomPermissionDTO;
      setPermissions((prev) =>
        prev.map((p) =>
          p.roomId === saved.roomId &&
          p.targetType === saved.targetType &&
          p.targetId === saved.targetId
            ? saved
            : p,
        ),
      );
    }
    flash('ok', 'Room permission saved & enforced live');
  }

  async function handleDeletePermission(
    roomId: string,
    targetType: 'ROLE' | 'MEMBERSHIP',
    targetId: string,
  ) {
    const prevPerms = permissions;
    setPermissions((prev) =>
      prev.filter(
        (p) => !(p.roomId === roomId && p.targetType === targetType && p.targetId === targetId),
      ),
    );
    flash('ok', 'Override cleared (reverted to default)');

    const res = await fetch('/api/admin/permissions', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomId, targetType, targetId }),
    });
    if (!res.ok) {
      setPermissions(prevPerms);
      flash('err', 'Failed to clear override');
    }
  }

  async function handleCreateRole(e: FormEvent) {
    e.preventDefault();
    if (busyForm === 'role') return;
    setBusyForm('role');
    try {
      const res = await fetch('/api/admin/roles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: roleName,
          hierarchyLevel: Number(roleHierarchy),
          workspacePermissions: rolePerms,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        flash('err', data.error ?? 'Failed to create role');
        return;
      }
      const created = data.role as RoleDTO;
      setRoles((prev) => [...prev, created].sort((a, b) => b.hierarchyLevel - a.hierarchyLevel));
      setRoleName('');
      flash('ok', `Custom role "${created.name}" created`);
    } finally {
      setBusyForm(null);
    }
  }

  async function handleToggleRoleFullRoom(role: RoleDTO) {
    const nextValue = !Boolean(role.workspacePermissions.enterFullRooms);
    const prevRoles = roles;
    setRoles((prev) =>
      prev.map((r) =>
        r.id === role.id
          ? {
              ...r,
              workspacePermissions: { ...r.workspacePermissions, enterFullRooms: nextValue },
            }
          : r,
      ),
    );

    try {
      const res = await fetch(`/api/admin/roles/${role.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspacePermissions: { enterFullRooms: nextValue },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRoles(prevRoles);
        flash('err', data.error ?? 'Could not update role setting');
        return;
      }
      if (data.role) {
        setRoles((prev) => prev.map((r) => (r.id === role.id ? (data.role as RoleDTO) : r)));
      }
      flash(
        'ok',
        nextValue
          ? `${role.name} can now enter full rooms (standing)`
          : `${role.name} now requires an open seat to enter`,
      );
    } catch {
      setRoles(prevRoles);
      flash('err', 'Network error updating role setting');
    }
  }

  async function handleDeleteRole(roleId: string) {
    const prevRoles = roles;
    setRoles((prev) => prev.filter((r) => r.id !== roleId));

    const res = await fetch(`/api/admin/roles/${roleId}`, { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok) {
      setRoles(prevRoles);
      flash('err', data.error ?? 'Cannot delete role');
      return;
    }
    flash('ok', 'Role deleted');
  }

  async function handleCreateDepartment(e: FormEvent) {
    e.preventDefault();
    if (busyForm === 'dept') return;
    setBusyForm('dept');
    try {
      const res = await fetch('/api/admin/departments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: deptName,
          color: deptColor,
          defaultRoomId: deptDefaultRoomId || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        flash('err', data.error ?? 'Failed to create department');
        return;
      }
      const created = data.department as DepartmentDTO;
      setDepartments((prev) =>
        [...prev, created].sort((a, b) => a.name.localeCompare(b.name)),
      );
      setDeptName('');
      flash('ok', `Department "${created.name}" created`);
    } finally {
      setBusyForm(null);
    }
  }

  async function handleDeleteDepartment(departmentId: string) {
    const prevDepts = departments;
    setDepartments((prev) => prev.filter((d) => d.id !== departmentId));
    flash('ok', 'Department removed');

    const res = await fetch(`/api/admin/departments/${departmentId}`, { method: 'DELETE' });
    if (!res.ok) {
      setDepartments(prevDepts);
      flash('err', 'Failed to remove department');
    }
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    if (busyForm === 'settings') return;
    setBusyForm('settings');
    try {
      const res = await fetch('/api/admin/company', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: settingsName,
          logoUrl: settingsLogoUrl.trim() || null,
          settings: {
            knockTimeoutSeconds: Number(knockTimeout),
            knockRejectCooldownSeconds: Number(rejectCooldown),
            defaultJoinMutedInLargeRooms: largeRoomMute,
            largeRoomThreshold: Number(largeRoomThreshold),
            allowAdminBypassRestricted: allowAdminBypass,
            defaultChatRetentionDays: defaultRetention ? Number(defaultRetention) : null,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        flash('err', data.error ?? 'Failed to update settings');
        return;
      }
      if (data.company) {
        setCompany(data.company as CompanyDTO);
      }
      flash('ok', 'Office settings saved');
    } finally {
      setBusyForm(null);
    }
  }

  if (loading) {
    return (
      <div className="min-h-[100dvh] bg-paper-100 flex flex-col">
        <div className="h-[56px] border-b border-paper-300 bg-white px-5 flex items-center justify-between animate-pulse">
          <div className="flex items-center gap-3">
            <div className="h-7 w-24 rounded-md bg-paper-200" />
            <div className="h-5 w-36 rounded bg-paper-200" />
          </div>
          <div className="h-7 w-24 rounded-md bg-paper-100" />
        </div>
        <div className="flex-1 mx-auto w-full max-w-[1680px] px-4 sm:px-6 py-6 grid md:grid-cols-12 gap-6 animate-pulse">
          <div className="md:col-span-3 lg:col-span-2 space-y-2">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-9 rounded-md bg-paper-200/80" />
            ))}
          </div>
          <div className="md:col-span-9 lg:col-span-10 space-y-4">
            <div className="h-28 rounded-lg border border-paper-300 bg-white p-5 space-y-3">
              <div className="h-4 w-36 rounded bg-paper-200" />
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="h-9 rounded bg-paper-100" />
                <div className="h-9 rounded bg-paper-100" />
                <div className="h-9 rounded bg-paper-100" />
                <div className="h-9 rounded bg-paper-200" />
              </div>
            </div>
            <div className="h-72 rounded-lg border border-paper-300 bg-white p-5 space-y-3">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-10 rounded bg-paper-100" />
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-paper-100 flex flex-col">
      {/* Top Bar */}
      <header className="min-h-[56px] border-b border-paper-300 bg-white px-3 sm:px-5 lg:px-6 3xl:px-8 py-2 flex flex-wrap items-center justify-between gap-2 sm:gap-3 sticky top-0 z-30">
        <div data-tour="admin-header-nav" className="flex items-center gap-2 sm:gap-3 min-w-0">
          <Link
            href={`/w/${companySlug}/office`}
            onClick={prepareRouteLeave}
            className="inline-flex items-center gap-1.5 rounded-md border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-medium text-ink-700 hover:bg-paper-200 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Floor Plan</span>
          </Link>
          <div className="h-4 w-[1px] bg-paper-300 hidden sm:block" />
          <div className="flex items-center gap-2 min-w-0">
            <CompanyLogo
              logoUrl={company?.logoUrl}
              companyName={company?.name ?? companySlug}
              className="h-6 w-6"
            />
            <span className="text-[13px] sm:text-sm font-semibold text-ink-900 truncate max-w-[120px] sm:max-w-none">
              {company?.name ?? companySlug}
            </span>
            <span className="hidden md:inline font-mono text-[10px] uppercase tracking-[0.08em] text-ink-400">
              ADMIN CONSOLE
            </span>
          </div>
          <div className="h-4 w-[1px] bg-paper-300 hidden sm:block" />
          <Link
            href={`/w/${companySlug}/hrms`}
            onClick={prepareRouteLeave}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#C1DFCE] bg-[#ECF6F0] px-2.5 py-1.5 text-xs font-semibold text-studio-emerald hover:bg-[#DCF0E4] whitespace-nowrap shrink-0"
          >
            <Briefcase className="h-3.5 w-3.5" />
            <span className="sm:hidden">HRMS</span>
            <span className="hidden sm:inline">HRMS Suite</span>
          </Link>
        </div>

        <div className="flex items-center gap-2">
          {notice && (
            <div
              className={cn(
                'rounded-md border px-2.5 sm:px-3 py-1 text-xs font-medium max-w-full truncate',
                notice.tone === 'ok'
                  ? 'border-[#C1DFCE] bg-[#ECF6F0] text-studio-emerald'
                  : 'border-[#E5B8B3] bg-[#FBEFED] text-studio-brick',
              )}
            >
              {notice.text}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              selectTab('employees');
              setTourOpen(true);
            }}
            title="Take Admin Guided Tour"
            className="inline-flex items-center gap-1 rounded-md border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-medium text-ink-700 hover:bg-paper-200 whitespace-nowrap shrink-0"
          >
            <Compass className="h-3.5 w-3.5 text-studio-emerald shrink-0" />
            <span className="hidden sm:inline">Tour</span>
          </button>
        </div>
      </header>

      <div className="flex-1 mx-auto w-full max-w-[1680px] 3xl:max-w-[2040px] px-3 sm:px-5 lg:px-6 3xl:px-8 py-4 sm:py-6 grid md:grid-cols-12 gap-4 sm:gap-6">
        {/* Left Navigation Rail (horizontal scrollable pills on <md, sticky left rail on md+) */}
        <aside className="md:col-span-3 lg:col-span-2 min-w-0">
          <nav
            data-tour="admin-nav"
            className="flex md:flex-col gap-1.5 md:gap-1 overflow-x-auto md:overflow-visible no-scrollbar pb-1 md:pb-0 md:sticky md:top-20"
          >
            {(
              [
                { id: 'employees', label: 'Employees & Invites', icon: Users },
                { id: 'rooms', label: 'Office Rooms', icon: DoorOpen },
                { id: 'permissions', label: 'Access Matrix', icon: KeyRound },
                { id: 'roles', label: 'Custom Roles', icon: Shield },
                { id: 'departments', label: 'Departments', icon: FolderKanban },
                { id: 'integrations', label: 'Integrations', icon: Plug },
                { id: 'audit', label: 'Audit Logs', icon: FileText },
                { id: 'settings', label: 'Office Settings', icon: Settings },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectTab(item.id)}
                  className={cn(
                    'shrink-0 md:shrink md:w-full flex items-center gap-2 rounded-md border md:border-transparent px-3 py-2 text-xs font-medium text-left whitespace-nowrap transition-colors',
                    tab === item.id
                      ? 'bg-ink-900 border-ink-900 text-paper-50'
                      : 'bg-white md:bg-transparent border-paper-300 text-ink-700 hover:bg-paper-200',
                  )}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}

            <div className="hidden md:block pt-3 mt-3 border-t border-paper-300">
              <Link
                href={`/w/${companySlug}/hrms`}
                className="block rounded-md border border-[#C1DFCE] bg-[#ECF6F0] px-3 py-2.5 text-left hover:bg-[#DCF0E4] transition-colors"
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-studio-emerald">
                  <Briefcase className="h-3.5 w-3.5" />
                  Open HRMS Suite
                </span>
                <span className="block text-[10.5px] text-ink-600 mt-0.5">
                  Live Occupancy, Attendance, Break Rules, Leaves &amp; Payroll
                </span>
              </Link>
            </div>
          </nav>
        </aside>

        {/* Main Content Column */}
        <main data-tour="admin-main" className="md:col-span-9 lg:col-span-10 space-y-6 min-w-0">
          {/* TAB 1: EMPLOYEES & INVITATIONS */}
          {tab === 'employees' && (
            <div className="space-y-5">
              {/* Invite Form */}
              <div className="rounded-lg border border-paper-300 bg-white p-5">
                <h2 className="text-sm font-semibold text-ink-900 flex items-center gap-2">
                  <UserPlus className="h-4 w-4" />
                  Invite Employee
                </h2>
                <form onSubmit={handleInvite} className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
                  <input
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="colleague@company.com"
                    className="lg:col-span-3 rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-xs text-ink-900"
                  />
                  <input
                    type="text"
                    required
                    value={inviteTitle}
                    onChange={(e) => setInviteTitle(e.target.value)}
                    placeholder="Job Title"
                    className="lg:col-span-3 rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-xs text-ink-900"
                  />
                  <select
                    value={inviteRoleId}
                    onChange={(e) => setInviteRoleId(e.target.value)}
                    className="lg:col-span-2 rounded-md border border-paper-300 bg-paper-50 px-2.5 py-2 text-xs text-ink-900"
                  >
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={inviteDeptId}
                    onChange={(e) => setInviteDeptId(e.target.value)}
                    className="lg:col-span-2 rounded-md border border-paper-300 bg-paper-50 px-2.5 py-2 text-xs text-ink-900"
                  >
                    <option value="">No Dept</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    disabled={busyForm === 'invite'}
                    className="sm:col-span-2 lg:col-span-2 rounded-md bg-ink-900 px-3 py-2 text-xs font-medium text-paper-50 hover:bg-ink-700 disabled:opacity-50"
                  >
                    {busyForm === 'invite' ? 'Inviting...' : 'Invite'}
                  </button>
                </form>

                {lastInviteUrl && (
                  <div className="mt-3 flex items-center justify-between gap-2 rounded-md border border-[#C9E5D5] bg-[#ECF6F0] px-3 py-2 text-xs">
                    <span className="font-mono text-[11px] text-ink-900 truncate">
                      {lastInviteUrl}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(lastInviteUrl);
                        setCopiedInvite(true);
                        setTimeout(() => setCopiedInvite(false), 2000);
                      }}
                      className="inline-flex items-center gap-1 shrink-0 rounded bg-white px-2 py-1 text-[11px] font-medium text-ink-900 border border-paper-300"
                    >
                      {copiedInvite ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      {copiedInvite ? 'Copied' : 'Copy link'}
                    </button>
                  </div>
                )}
              </div>

              {/* Pending Invites */}
              {invitations.length > 0 && (
                <div className="rounded-lg border border-paper-300 bg-white overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-paper-200 bg-paper-50 text-xs font-semibold text-ink-900">
                    Pending Invitations ({invitations.length})
                  </div>
                  <div className="divide-y divide-paper-200">
                    {invitations.map((inv) => (
                      <div
                        key={inv.id}
                        className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <span className="font-medium text-ink-900">{inv.email}</span>
                          <span className="ml-2 text-ink-400">({inv.jobTitle})</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={resendingInviteId === inv.id}
                            onClick={() => void handleResendInvite(inv.id, inv.email)}
                            className="inline-flex items-center gap-1 rounded border border-paper-300 bg-paper-50 px-2.5 py-1 text-xs font-medium text-ink-700 hover:bg-paper-200 disabled:opacity-50"
                          >
                            <RefreshCw
                              className={cn(
                                'h-3 w-3',
                                resendingInviteId === inv.id && 'animate-spin',
                              )}
                            />
                            {resendingInviteId === inv.id ? 'Generating...' : 'Resend & Copy Link'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPendingConfirm({
                                title: `Revoke invitation for ${inv.email}?`,
                                description:
                                  'Their invite link will immediately stop working. You can send a new invite anytime.',
                                confirmLabel: 'Revoke invite',
                                onConfirm: () => handleRevokeInvite(inv.id),
                              })
                            }
                            className="text-studio-brick hover:underline text-xs font-medium px-2 py-1"
                          >
                            Revoke
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Employee Search & Filter Bar */}
              <div className="rounded-lg border border-paper-300 bg-white overflow-hidden">
                <div className="px-4 py-3 border-b border-paper-200 bg-paper-50/70 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[200px]">
                    <div className="relative flex-1 min-w-[180px] max-w-xs">
                      <Search className="h-3.5 w-3.5 text-ink-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={memberSearch}
                        onChange={(e) => setMemberSearch(e.target.value)}
                        placeholder="Search name, email, or title..."
                        className="w-full rounded-md border border-paper-300 bg-white pl-8 pr-2.5 py-1.5 text-xs text-ink-900 placeholder:text-ink-400 focus:border-ink-900 focus:outline-none"
                      />
                    </div>
                    <select
                      value={memberRoleFilter}
                      onChange={(e) => setMemberRoleFilter(e.target.value)}
                      aria-label="Filter employees by role"
                      className="rounded-md border border-paper-300 bg-white px-2.5 py-1.5 text-xs text-ink-800"
                    >
                      <option value="">All Roles</option>
                      {roles.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={memberDeptFilter}
                      onChange={(e) => setMemberDeptFilter(e.target.value)}
                      aria-label="Filter employees by department"
                      className="rounded-md border border-paper-300 bg-white px-2.5 py-1.5 text-xs text-ink-800"
                    >
                      <option value="">All Departments</option>
                      <option value="__none__">No Department</option>
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={memberStatusFilter}
                      onChange={(e) =>
                        setMemberStatusFilter(e.target.value as '' | 'ACTIVE' | 'SUSPENDED')
                      }
                      aria-label="Filter employees by status"
                      className="rounded-md border border-paper-300 bg-white px-2.5 py-1.5 text-xs text-ink-800"
                    >
                      <option value="">All Statuses</option>
                      <option value="ACTIVE">Active</option>
                      <option value="SUSPENDED">Suspended</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-2 text-xs text-ink-500">
                    <span className="font-mono text-[11px]">
                      {filteredMembers.length} of {members.length}
                    </span>
                    {hasMemberFilters && (
                      <button
                        type="button"
                        onClick={() => {
                          setMemberSearch('');
                          setMemberRoleFilter('');
                          setMemberDeptFilter('');
                          setMemberStatusFilter('');
                        }}
                        className="text-studio-emerald font-medium hover:underline"
                      >
                        Clear
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={filteredMembers.length === 0}
                      onClick={() => {
                        downloadCsv(
                          `employees-${companySlug}-${new Date().toISOString().slice(0, 10)}.csv`,
                          ['Full Name', 'Email', 'Job Title', 'Role', 'Department', 'Status'],
                          filteredMembers.map((m) => [
                            m.user.fullName,
                            m.user.email,
                            m.jobTitle,
                            m.role?.name ?? '',
                            m.department?.name ?? '',
                            m.statusState,
                          ]),
                        );
                        flash('ok', `Exported ${filteredMembers.length} employee(s) to CSV`);
                      }}
                      title="Export visible employees as CSV"
                      className="inline-flex items-center gap-1 rounded border border-paper-300 bg-white px-2.5 py-1 text-[11px] font-medium text-ink-800 hover:bg-paper-100 disabled:opacity-45"
                    >
                      <Download className="h-3 w-3" />
                      <span>Export CSV</span>
                    </button>
                  </div>
                </div>

                {/* Employee Table */}
                <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-paper-200 bg-paper-50 font-mono text-[10px] uppercase tracking-[0.06em] text-ink-400">
                      <th className="sticky-col bg-paper-50 px-3 sm:px-4 py-2.5">Employee</th>
                      <th className="px-4 py-2.5">Role</th>
                      <th className="px-4 py-2.5">Department</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-paper-200 text-xs">
                    {filteredMembers.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-xs text-ink-400">
                          No employees match your current filters.
                        </td>
                      </tr>
                    ) : (
                    filteredMembers.map((m) => (
                      <tr key={m.id}>
                        <td className="sticky-col bg-white px-3 sm:px-4 py-3 whitespace-nowrap">
                          <div className="flex items-center gap-2.5">
                            <Avatar
                              name={m.user.fullName}
                              avatarUrl={m.user.avatarUrl}
                              seed={m.id}
                              size="xs"
                            />
                            <div>
                              <p className="font-medium text-ink-900">{m.user.fullName}</p>
                              <p className="text-[11px] text-ink-400">{m.user.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={m.roleId}
                            onChange={(e) => void handleUpdateMember(m.id, { roleId: e.target.value })}
                            className="rounded border border-paper-300 bg-paper-50 px-2 py-1 text-xs"
                          >
                            {roles.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={m.departmentId ?? ''}
                            onChange={(e) =>
                              void handleUpdateMember(m.id, {
                                departmentId: e.target.value || null,
                              })
                            }
                            className="rounded border border-paper-300 bg-paper-50 px-2 py-1 text-xs"
                          >
                            <option value="">None</option>
                            {departments.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() =>
                              void handleUpdateMember(m.id, {
                                statusState: m.statusState === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
                              })
                            }
                            className={cn(
                              'rounded border px-2 py-0.5 font-mono text-[10px]',
                              m.statusState === 'ACTIVE'
                                ? 'border-[#C9E5D5] bg-[#ECF6F0] text-studio-emerald'
                                : 'border-[#E5C5C1] bg-[#FBEFED] text-studio-brick',
                            )}
                          >
                            {m.statusState}
                          </button>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setPendingConfirm({
                                title: `Remove ${m.user.fullName} from ${company?.name ?? 'this workspace'}?`,
                                description:
                                  'They will immediately lose access to the virtual office, rooms, and HR portal. Any individual room overrides for them will also be cleared.',
                                confirmLabel: 'Remove employee',
                                onConfirm: () => handleRemoveMember(m.id),
                              })
                            }
                            aria-label={`Remove ${m.user.fullName} from workspace`}
                            className="p-1.5 rounded text-ink-400 hover:bg-[#FBEFED] hover:text-studio-brick transition-colors"
                            title="Remove from workspace"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                    )}
                  </tbody>
                </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: VIRTUAL OFFICE ROOMS */}
          {tab === 'rooms' && (
            <div className="space-y-5">
              <form
                onSubmit={handleCreateRoom}
                className="rounded-lg border border-paper-300 bg-white p-5 space-y-4"
              >
                <h2 className="text-sm font-semibold text-ink-900 flex items-center gap-2">
                  <Plus className="h-4 w-4" />
                  Create Custom Office Room
                </h2>
                <div className="grid sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-ink-700 mb-1">Room Name</label>
                    <input
                      type="text"
                      required
                      value={roomName}
                      onChange={(e) => setRoomName(e.target.value)}
                      placeholder="e.g. Product War Room"
                      className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-ink-700 mb-1">Room Type</label>
                    <select
                      value={roomType}
                      onChange={(e) => {
                        const t = e.target.value as RoomType;
                        setRoomType(t);
                        const defSeats = getDefaultSeatCountForRoomType(t);
                        setRoomSeatCount(defSeats);
                        setRoomCapacity(Math.max(defSeats, defSeats + 4));
                        if (t === 'VERANDA' || t === 'CANTEEN') {
                          setRoomZone('SOCIAL');
                          setRoomAutoStatus('ON_BREAK');
                        } else if (t === 'CABIN') {
                          setRoomZone('EXECUTIVE');
                          setRoomDefaultAccess('KNOCK_REQUIRED');
                        } else if (t === 'MEETING' || t === 'CONFERENCE') {
                          setRoomZone('COLLABORATION');
                          setRoomAutoStatus('IN_MEETING');
                        } else {
                          setRoomZone('WORKSPACE');
                          setRoomAutoStatus('WORKING');
                        }
                      }}
                      className="w-full rounded-md border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
                    >
                      <option value="WORK">Work Room</option>
                      <option value="CABIN">Private Cabin</option>
                      <option value="MEETING">Meeting Room</option>
                      <option value="CONFERENCE">Conference Room</option>
                      <option value="COMMON">Common Room</option>
                      <option value="VERANDA">Veranda / Balcony</option>
                      <option value="CANTEEN">Canteen</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-ink-700 mb-1">Default Access</label>
                    <select
                      value={roomDefaultAccess}
                      onChange={(e) => setRoomDefaultAccess(e.target.value as RoomAccessType)}
                      className="w-full rounded-md border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
                    >
                      <option value="DIRECT_ENTRY">Direct Entry</option>
                      <option value="KNOCK_REQUIRED">Knock Required</option>
                      <option value="RESTRICTED">Restricted</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-ink-700 mb-1 flex items-center gap-1">
                      <Armchair className="h-3 w-3 text-studio-emerald" />
                      Seats in Room (1–{MAX_ROOM_SEATS})
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={MAX_ROOM_SEATS}
                      required
                      value={roomSeatCount}
                      onChange={(e) => {
                        const next = Math.min(
                          MAX_ROOM_SEATS,
                          Math.max(1, Number(e.target.value) || 1),
                        );
                        setRoomSeatCount(next);
                        setRoomCapacity((prev) => Math.max(prev, next));
                      }}
                      className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-1.5 text-xs font-mono font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-ink-700 mb-1">Max Capacity</label>
                    <input
                      type="number"
                      min={roomSeatCount}
                      max={200}
                      value={Math.max(roomCapacity, roomSeatCount)}
                      onChange={(e) =>
                        setRoomCapacity(Math.max(roomSeatCount, Number(e.target.value)))
                      }
                      className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-ink-700 mb-1">
                      Chat History Retention (days)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={roomRetentionDays}
                      onChange={(e) => setRoomRetentionDays(e.target.value)}
                      placeholder="Blank = keep indefinitely"
                      className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-1.5 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-medium text-ink-700 mb-1">Description</label>
                    <input
                      type="text"
                      value={roomDescription}
                      onChange={(e) => setRoomDescription(e.target.value)}
                      placeholder="Purpose of room"
                      className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-1.5 text-xs"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-paper-200 bg-paper-50 px-3 py-2 text-[11px] text-ink-600">
                  <span>
                    <strong className="text-ink-900">3D Furniture Preview:</strong>{' '}
                    {describeSeatLayout(roomType, roomSeatCount)}
                  </span>
                  <div className="flex items-center gap-1">
                    {[2, 4, 6, 8, 12, 16, 24].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => {
                          setRoomSeatCount(n);
                          setRoomCapacity((prev) => Math.max(prev, n));
                        }}
                        className={cn(
                          'rounded px-1.5 py-0.5 font-mono text-[10px] border',
                          roomSeatCount === n
                            ? 'bg-ink-900 border-ink-900 text-paper-50'
                            : 'bg-white border-paper-300 text-ink-600 hover:border-ink-500',
                        )}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <label className="inline-flex items-center gap-2 text-xs text-ink-700">
                    <input
                      type="checkbox"
                      checked={roomHideKnockHistory}
                      onChange={(e) => setRoomHideKnockHistory(e.target.checked)}
                      className="accent-ink-900"
                    />
                    Hide earlier room chat from temporary knock visitors
                  </label>
                  <button
                    type="submit"
                    disabled={busyForm === 'room'}
                    className="rounded-md bg-ink-900 px-4 py-2 text-xs font-medium text-paper-50 hover:bg-ink-700 disabled:opacity-50"
                  >
                    {busyForm === 'room' ? 'Creating...' : 'Create room'}
                  </button>
                </div>
              </form>

              <div className="rounded-lg border border-paper-300 bg-white overflow-hidden">
                <div className="px-4 py-3 border-b border-paper-200 bg-paper-50/70 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[200px]">
                    <div className="relative flex-1 min-w-[180px] max-w-xs">
                      <Search className="h-3.5 w-3.5 text-ink-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={roomSearch}
                        onChange={(e) => setRoomSearch(e.target.value)}
                        placeholder="Search rooms by name, code, or type..."
                        className="w-full rounded-md border border-paper-300 bg-white pl-8 pr-2.5 py-1.5 text-xs text-ink-900 placeholder:text-ink-400 focus:border-ink-900 focus:outline-none"
                      />
                    </div>
                    <select
                      value={roomAccessFilter}
                      onChange={(e) => setRoomAccessFilter(e.target.value as '' | RoomAccessType)}
                      aria-label="Filter rooms by access level"
                      className="rounded-md border border-paper-300 bg-white px-2.5 py-1.5 text-xs text-ink-800"
                    >
                      <option value="">All Access Rules</option>
                      {ACCESS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <span className="font-mono text-[11px] text-ink-500">
                    {filteredRooms.length} of {rooms.length} rooms
                  </span>
                </div>

                <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-paper-200 bg-paper-50 font-mono text-[10px] uppercase tracking-[0.06em] text-ink-400">
                      <th className="px-4 py-2.5">Code</th>
                      <th className="px-4 py-2.5">Room</th>
                      <th className="px-4 py-2.5">Type</th>
                      <th className="px-4 py-2.5">3D Seats</th>
                      <th className="px-4 py-2.5">Default Access</th>
                      <th className="px-4 py-2.5">Chat TTL</th>
                      <th className="px-4 py-2.5 text-right">Remove</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-paper-200">
                    {filteredRooms.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-xs text-ink-400">
                          No rooms match your filter.
                        </td>
                      </tr>
                    ) : (
                    filteredRooms.map((r) => (
                      <tr key={r.id}>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-ink-400">
                          {r.layout.roomCode}
                        </td>
                        <td className="px-4 py-2.5 font-medium text-ink-900">{r.name}</td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-ink-500">{r.type}</td>
                        <td className="px-4 py-2.5">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleUpdateRoomSeats(r.id, (r.seatCount ?? 8) - 1)}
                              className="h-6 w-6 rounded border border-paper-300 bg-paper-50 text-xs hover:bg-paper-200"
                            >
                              −
                            </button>
                            <input
                              key={`${r.id}-${r.seatCount ?? 8}`}
                              type="number"
                              min={1}
                              max={MAX_ROOM_SEATS}
                              defaultValue={r.seatCount ?? 8}
                              aria-label={`Seat count for ${r.name}`}
                              onBlur={(e) => {
                                const parsed = Number(e.target.value);
                                if (
                                  Number.isFinite(parsed) &&
                                  Math.round(parsed) !== (r.seatCount ?? 8)
                                ) {
                                  void handleUpdateRoomSeats(r.id, parsed);
                                }
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.currentTarget.blur();
                                }
                              }}
                              className="w-12 rounded border border-paper-300 bg-white px-1 py-0.5 text-center font-mono text-xs font-semibold text-ink-900 focus:border-ink-900 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => void handleUpdateRoomSeats(r.id, (r.seatCount ?? 8) + 1)}
                              className="h-6 w-6 rounded border border-paper-300 bg-paper-50 text-xs hover:bg-paper-200"
                            >
                              +
                            </button>
                          </div>
                        </td>
                        <td className="px-4 py-2.5">
                          <select
                            value={r.defaultAccess}
                            onChange={(e) =>
                              void handleUpdateRoomDefaultAccess(
                                r.id,
                                e.target.value as RoomAccessType,
                              )
                            }
                            className="rounded border border-paper-300 bg-paper-50 px-2 py-1 text-xs"
                          >
                            {ACCESS_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-ink-500">
                          {r.chatConfig.retentionDays ? `${r.chatConfig.retentionDays}d` : 'Forever'}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setPendingConfirm({
                                title: `Delete "${r.name}"?`,
                                description:
                                  'This removes the room from your 2D and 3D floor plan along with its room access rules. Anyone currently inside will be moved back to the corridor.',
                                confirmLabel: 'Delete room',
                                onConfirm: () => handleDeleteRoom(r.id, r.name),
                              })
                            }
                            aria-label={`Delete room ${r.name}`}
                            title={`Delete ${r.name}`}
                            className="p-1.5 rounded text-ink-400 hover:bg-[#FBEFED] hover:text-studio-brick transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                    )}
                  </tbody>
                </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: RBAC ACCESS PERMISSION MATRIX */}
          {tab === 'permissions' && (
            <div className="space-y-5">
              <div className="rounded-lg border border-paper-300 bg-white overflow-x-auto">
                <div className="px-4 py-3 border-b border-paper-200 bg-paper-50">
                  <h2 className="text-xs font-semibold text-ink-900">
                    Role × Room Access Matrix (Backend-Enforced)
                  </h2>
                  <p className="text-[11px] text-ink-500 mt-0.5">
                    Changes immediately enforce on room joins, knocks, room chat, and live LiveKit
                    audio tokens.
                  </p>
                </div>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-paper-200 bg-paper-50/70 font-mono text-[10px] uppercase text-ink-400">
                      <th className="px-4 py-2.5 sticky left-0 bg-paper-50">Room</th>
                      {roles.map((role) => (
                        <th key={role.id} className="px-3 py-2.5 min-w-[140px]">
                          {role.name}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-paper-200">
                    {rooms.map((room) => (
                      <tr key={room.id}>
                        <td className="px-4 py-3 font-medium text-ink-900 sticky left-0 bg-white border-r border-paper-200">
                          <div>{room.name}</div>
                          <div className="font-mono text-[10px] text-ink-400">
                            Default: {room.defaultAccess}
                          </div>
                        </td>
                        {roles.map((role) => {
                          const existing = rolePermLookup.get(`${room.id}:${role.id}`);
                          const value = existing?.accessType ?? room.defaultAccess;
                          const canApprove =
                            existing?.canApproveKnocks ?? value === 'DIRECT_ENTRY';
                          const optStyle =
                            ACCESS_OPTIONS.find((o) => o.value === value)?.style ?? '';
                          return (
                            <td key={role.id} className="px-3 py-2.5 align-top">
                              <select
                                value={value}
                                onChange={(e) => {
                                  const nextAccess = e.target.value as RoomAccessType;
                                  void handleUpsertPermission({
                                    roomId: room.id,
                                    targetType: 'ROLE',
                                    targetId: role.id,
                                    accessType: nextAccess,
                                    canApproveKnocks: nextAccess === 'DIRECT_ENTRY',
                                  });
                                }}
                                className={cn(
                                  'w-full rounded border px-2 py-1 text-[11px] font-medium',
                                  optStyle,
                                )}
                              >
                                {ACCESS_OPTIONS.map((o) => (
                                  <option key={o.value} value={o.value}>
                                    {o.label}
                                  </option>
                                ))}
                              </select>
                              {value === 'DIRECT_ENTRY' && (
                                <label className="mt-1.5 flex items-center gap-1.5 text-[10px] text-ink-500">
                                  <input
                                    type="checkbox"
                                    checked={canApprove}
                                    onChange={(e) =>
                                      void handleUpsertPermission({
                                        roomId: room.id,
                                        targetType: 'ROLE',
                                        targetId: role.id,
                                        accessType: 'DIRECT_ENTRY',
                                        canApproveKnocks: e.target.checked,
                                      })
                                    }
                                    className="accent-ink-900"
                                  />
                                  Approve knocks
                                </label>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Individual Employee Overrides */}
              <div className="rounded-lg border border-paper-300 bg-white p-5 space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-ink-900">
                    Individual Employee Overrides
                  </h3>
                  <p className="text-xs text-ink-500">
                    Per-employee rules override role defaults (e.g., granting one engineer Direct
                    Entry to the CTO Cabin).
                  </p>
                </div>

                <div className="grid sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-medium text-ink-700 mb-1">Employee</label>
                    <select
                      value={overrideMemberId}
                      onChange={(e) => setOverrideMemberId(e.target.value)}
                      className="w-full rounded-md border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
                    >
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.user.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-medium text-ink-700 mb-1">Room</label>
                    <select
                      value={overrideRoomId}
                      onChange={(e) => setOverrideRoomId(e.target.value)}
                      className="w-full rounded-md border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
                    >
                      {rooms.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-medium text-ink-700 mb-1">Access</label>
                    <select
                      value={overrideAccess}
                      onChange={(e) => setOverrideAccess(e.target.value as RoomAccessType)}
                      className="w-full rounded-md border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
                    >
                      {ACCESS_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-3 flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-ink-700">
                      <input
                        type="checkbox"
                        checked={overrideCanApprove}
                        disabled={overrideAccess !== 'DIRECT_ENTRY'}
                        onChange={(e) => setOverrideCanApprove(e.target.checked)}
                        className="accent-ink-900"
                      />
                      Approver
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        if (!overrideRoomId || !overrideMemberId) return;
                        void handleUpsertPermission({
                          roomId: overrideRoomId,
                          targetType: 'MEMBERSHIP',
                          targetId: overrideMemberId,
                          accessType: overrideAccess,
                          canApproveKnocks:
                            overrideAccess === 'DIRECT_ENTRY' ? overrideCanApprove : false,
                        });
                      }}
                      className="ml-auto rounded-md bg-ink-900 px-3 py-1.5 text-xs font-medium text-paper-50 hover:bg-ink-700"
                    >
                      Add override
                    </button>
                  </div>
                </div>

                {memberOverrides.length > 0 && (
                  <div className="border-t border-paper-200 pt-3 divide-y divide-paper-200 text-xs">
                    {memberOverrides.map((ov) => {
                      const mem = members.find((m) => m.id === ov.targetId);
                      const rm = rooms.find((r) => r.id === ov.roomId);
                      return (
                        <div key={ov.id} className="py-2 flex items-center justify-between">
                          <span>
                            <strong>{mem?.user.fullName ?? ov.targetId}</strong> →{' '}
                            <strong>{rm?.name ?? ov.roomId}</strong>:{' '}
                            <span className="font-mono text-[11px]">{ov.accessType}</span>
                            {ov.canApproveKnocks ? ' (Can approve knocks)' : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void handleDeletePermission(ov.roomId, 'MEMBERSHIP', ov.targetId)
                            }
                            className="text-studio-brick text-[11px] hover:underline"
                          >
                            Remove
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 5: CUSTOM ROLES */}
          {tab === 'roles' && (
            <div className="space-y-5">
              <form
                onSubmit={handleCreateRole}
                className="rounded-lg border border-paper-300 bg-white p-5 space-y-4"
              >
                <h2 className="text-sm font-semibold text-ink-900">Create Custom Role</h2>
                <div className="grid sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={roleName}
                    onChange={(e) => setRoleName(e.target.value)}
                    placeholder="Role name (e.g. Tech Lead, Intern, QA)"
                    className="rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-xs"
                  />
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={roleHierarchy}
                    onChange={(e) => setRoleHierarchy(Number(e.target.value))}
                    placeholder="Hierarchy level (1-99)"
                    className="rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-xs"
                  />
                </div>
                <div className="flex flex-wrap gap-4 text-xs text-ink-700">
                  {(
                    [
                      ['manageCompany', 'Manage Company'],
                      ['manageEmployees', 'Manage Employees'],
                      ['manageRoles', 'Manage Roles'],
                      ['manageRooms', 'Manage Rooms'],
                      ['managePermissions', 'Manage Access Matrix'],
                      ['viewLiveDashboard', 'View Live Dashboard'],
                      ['enterFullRooms', 'Enter Full Rooms (Standing)'],
                    ] as Array<[keyof typeof rolePerms, string]>
                  ).map(([k, label]) => (
                    <label key={k} className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rolePerms[k]}
                        onChange={(e) => setRolePerms((p) => ({ ...p, [k]: e.target.checked }))}
                        className="accent-ink-900"
                      />
                      {label}
                    </label>
                  ))}
                </div>
                <button
                  type="submit"
                  disabled={busyForm === 'role'}
                  className="rounded-md bg-ink-900 px-4 py-2 text-xs font-medium text-paper-50 hover:bg-ink-700 disabled:opacity-50"
                >
                  {busyForm === 'role' ? 'Creating...' : 'Create role'}
                </button>
              </form>

              <div className="rounded-lg border border-paper-300 bg-white divide-y divide-paper-200 text-xs">
                {roles.map((r) => (
                  <div
                    key={r.id}
                    className="px-4 py-3 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <p className="font-semibold text-ink-900">
                        {r.name}{' '}
                        {r.isSystemAdmin && (
                          <span className="ml-1.5 font-mono text-[10px] text-studio-walnut">
                            SYSTEM ADMIN
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-ink-400 font-mono">
                        Level {r.hierarchyLevel} · Slug: {r.slug}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleToggleRoleFullRoom(r)}
                        title="Toggle whether this role can enter standing when all seats in a room are full"
                        className={cn(
                          'rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors',
                          r.workspacePermissions.enterFullRooms
                            ? 'border-[#C1DFCE] bg-[#ECF6F0] text-studio-emerald hover:bg-[#DCF0E4]'
                            : 'border-paper-300 bg-paper-50 text-ink-600 hover:bg-paper-200',
                        )}
                      >
                        {r.workspacePermissions.enterFullRooms
                          ? 'Full Room: Standing Allowed'
                          : 'Full Room: Seat Required'}
                      </button>
                      {!r.isSystemAdmin && (
                        <button
                          type="button"
                          onClick={() =>
                            setPendingConfirm({
                              title: `Delete role "${r.name}"?`,
                              description:
                                'Make sure no active employees still depend on this custom role. Its room permission entries will also be removed.',
                              confirmLabel: 'Delete role',
                              onConfirm: () => handleDeleteRole(r.id),
                            })
                          }
                          aria-label={`Delete role ${r.name}`}
                          title={`Delete ${r.name}`}
                          className="p-1.5 rounded text-ink-400 hover:bg-[#FBEFED] hover:text-studio-brick transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 6: DEPARTMENTS */}
          {tab === 'departments' && (
            <div className="space-y-5">
              <form
                onSubmit={handleCreateDepartment}
                className="rounded-lg border border-paper-300 bg-white p-5 flex flex-wrap gap-3 items-end"
              >
                <div className="w-full sm:flex-1 sm:min-w-[180px]">
                  <label className="block text-[11px] font-medium text-ink-700 mb-1">
                    Department Name
                  </label>
                  <input
                    type="text"
                    required
                    value={deptName}
                    onChange={(e) => setDeptName(e.target.value)}
                    placeholder="e.g. Customer Success"
                    className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-ink-700 mb-1">Color</label>
                  <input
                    type="color"
                    value={deptColor}
                    onChange={(e) => setDeptColor(e.target.value)}
                    className="h-8 w-12 rounded border border-paper-300 bg-white p-0.5"
                  />
                </div>
                <div className="w-full sm:w-auto sm:min-w-[180px]">
                  <label className="block text-[11px] font-medium text-ink-700 mb-1">
                    Default Room
                  </label>
                  <select
                    value={deptDefaultRoomId}
                    onChange={(e) => setDeptDefaultRoomId(e.target.value)}
                    className="w-full rounded-md border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
                  >
                    <option value="">None</option>
                    {rooms.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={busyForm === 'dept'}
                  className="rounded-md bg-ink-900 px-4 py-1.5 text-xs font-medium text-paper-50 hover:bg-ink-700 disabled:opacity-50"
                >
                  {busyForm === 'dept' ? 'Adding...' : 'Add department'}
                </button>
              </form>

              <div className="rounded-lg border border-paper-300 bg-white divide-y divide-paper-200 text-xs">
                {departments.map((d) => {
                  const defRoom = rooms.find((r) => r.id === d.defaultRoomId);
                  return (
                    <div key={d.id} className="px-4 py-3 flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="h-3 w-3 rounded-full"
                          style={{ backgroundColor: d.color }}
                        />
                        <span className="font-medium text-ink-900">{d.name}</span>
                        {defRoom && (
                          <span className="font-mono text-[10px] text-ink-400">
                            → {defRoom.name}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingConfirm({
                            title: `Remove department "${d.name}"?`,
                            description:
                              'Members assigned to this department will remain in the company without a department assigned.',
                            confirmLabel: 'Remove department',
                            onConfirm: () => handleDeleteDepartment(d.id),
                          })
                        }
                        aria-label={`Remove department ${d.name}`}
                        title={`Remove ${d.name}`}
                        className="p-1.5 rounded text-ink-400 hover:bg-[#FBEFED] hover:text-studio-brick transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB: INTEGRATIONS (SLACK, TEAMS, CALENDAR, SCREEN SHARE) */}
          {tab === 'integrations' && (
            <AdminIntegrationsPanel
              company={company}
              onCompanyUpdated={(updated) => setCompany(updated)}
              onFlash={flash}
            />
          )}

          {/* TAB: AUDIT LOGS */}
          {tab === 'audit' && <AdminAuditLogsPanel />}

          {/* TAB 7: OFFICE SETTINGS */}
          {tab === 'settings' && (
            <div className="space-y-5 max-w-2xl">
            <form
              onSubmit={handleSaveSettings}
              className="rounded-lg border border-paper-300 bg-white p-6 space-y-4"
            >
              <h2 className="text-sm font-semibold text-ink-900">Workspace &amp; Audio Settings</h2>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-ink-700 mb-1">Company Name</label>
                  <input
                    type="text"
                    required
                    value={settingsName}
                    onChange={(e) => setSettingsName(e.target.value)}
                    className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-700 mb-1">
                    Company Logo URL
                  </label>
                  <div className="flex items-center gap-2">
                    <CompanyLogo
                      logoUrl={settingsLogoUrl}
                      companyName={settingsName || company?.name}
                      className="h-8 w-8"
                    />
                    <input
                      type="url"
                      value={settingsLogoUrl}
                      onChange={(e) => setSettingsLogoUrl(e.target.value)}
                      placeholder="https://example.com/logo.png"
                      className="flex-1 min-w-0 rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-xs"
                    />
                  </div>
                  <p className="mt-1 text-[10.5px] text-ink-400">
                    Shown in the Virtual Office, HRMS, and Admin top bars. Leave blank for default icon.
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-700 mb-1">
                    Knock Timeout (seconds)
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={180}
                    value={knockTimeout}
                    onChange={(e) => setKnockTimeout(Number(e.target.value))}
                    className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-700 mb-1">
                    Knock Reject Cooldown (seconds)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={300}
                    value={rejectCooldown}
                    onChange={(e) => setRejectCooldown(Number(e.target.value))}
                    className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-700 mb-1">
                    Auto-Mute Threshold (occupants)
                  </label>
                  <input
                    type="number"
                    min={2}
                    max={50}
                    value={largeRoomThreshold}
                    onChange={(e) => setLargeRoomThreshold(Number(e.target.value))}
                    className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-700 mb-1">
                    Default Room Chat Retention (days)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={defaultRetention}
                    onChange={(e) => setDefaultRetention(e.target.value)}
                    className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-2">
                <label className="flex items-center gap-2 text-xs text-ink-700">
                  <input
                    type="checkbox"
                    checked={largeRoomMute}
                    onChange={(e) => setLargeRoomMute(e.target.checked)}
                    className="accent-ink-900"
                  />
                  Auto-mute microphone when joining large rooms (above threshold)
                </label>
                <label className="flex items-center gap-2 text-xs text-ink-700">
                  <input
                    type="checkbox"
                    checked={allowAdminBypass}
                    onChange={(e) => setAllowAdminBypass(e.target.checked)}
                    className="accent-ink-900"
                  />
                  Allow system administrators to knock on Restricted rooms
                </label>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={busyForm === 'settings'}
                  className="rounded-md bg-ink-900 px-4 py-2 text-xs font-medium text-paper-50 hover:bg-ink-700 disabled:opacity-50"
                >
                  {busyForm === 'settings' ? 'Saving...' : 'Save workspace settings'}
                </button>
              </div>
            </form>

            {/* Strict Seat Policy & Full-Room Standing Override Roles */}
            <div className="rounded-lg border border-paper-300 bg-white p-6 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-ink-900">
                  Room Seat Limit &amp; Full-Room Standing Access
                </h3>
                <p className="mt-1 text-xs text-ink-500 leading-relaxed">
                  Rooms strictly limit regular employee entry to their available seats. Enable roles
                  below (such as <strong>CEO</strong>, <strong>CTO</strong>, and <strong>HR</strong>)
                  so they can still enter a full room and appear standing inside.
                </p>
              </div>

              <div className="divide-y divide-paper-200 rounded-md border border-paper-200 overflow-hidden">
                {roles.map((r) => {
                  const allowed = Boolean(r.workspacePermissions.enterFullRooms);
                  return (
                    <div
                      key={r.id}
                      className="px-3.5 py-2.5 bg-white flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-ink-900 truncate">{r.name}</p>
                        <p className="text-[11px] text-ink-500">
                          {allowed
                            ? 'Can enter full rooms and stand inside'
                            : 'Blocked once all room seats are occupied'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleToggleRoleFullRoom(r)}
                        className={cn(
                          'shrink-0 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors',
                          allowed
                            ? 'border-[#C1DFCE] bg-[#ECF6F0] text-studio-emerald hover:bg-[#DCF0E4]'
                            : 'border-paper-300 bg-paper-50 text-ink-700 hover:bg-paper-200',
                        )}
                      >
                        {allowed ? 'Allowed (Standing)' : 'Seats Only'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
            </div>
          )}
        </main>
      </div>

      {/* Admin Console Guided Mini-Tour */}
      <GuidedTourOverlay
        open={tourOpen}
        steps={adminTourSteps}
        tourLabel="Admin Console Tour"
        onComplete={finishAdminTour}
        onSkip={finishAdminTour}
      />

      {/* Confirmation Dialog for Destructive Admin Actions */}
      <ConfirmDialog
        open={Boolean(pendingConfirm)}
        tone="danger"
        title={pendingConfirm?.title ?? ''}
        description={pendingConfirm?.description ?? ''}
        confirmLabel={pendingConfirm?.confirmLabel ?? 'Delete'}
        busy={confirmBusy}
        onCancel={() => {
          if (!confirmBusy) setPendingConfirm(null);
        }}
        onConfirm={async () => {
          if (!pendingConfirm) return;
          setConfirmBusy(true);
          try {
            await pendingConfirm.onConfirm();
          } finally {
            setConfirmBusy(false);
            setPendingConfirm(null);
          }
        }}
      />
    </div>
  );
}
