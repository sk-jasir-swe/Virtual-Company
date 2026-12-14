'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { Building2, Download, Edit3, GitBranch, Search, Users, X } from 'lucide-react';
import type { DepartmentDTO, EmploymentType, MembershipDTO } from '@vo/shared';
import { Avatar } from '@/components/Avatar';
import { cn } from '@/lib/cn';
import { downloadCsv } from '@/lib/csvExport';

export function formatCurrency(amount: number, currency = 'INR'): string {
  const symbols: Record<string, string> = { INR: '₹', USD: '$', EUR: '€', GBP: '£' };
  const sym = symbols[currency] ?? `${currency} `;
  return `${sym}${Math.round(amount).toLocaleString('en-IN')}`;
}

interface HrmsOrgChartProps {
  directory: MembershipDTO[];
}

export function HrmsOrgChart({ directory }: HrmsOrgChartProps) {
  const { roots, childrenByManager } = useMemo(() => {
    const idSet = new Set(directory.map((m) => m.id));
    const map = new Map<string, MembershipDTO[]>();
    const rootList: MembershipDTO[] = [];

    for (const m of directory) {
      const mgrId = m.hrProfile?.managerMembershipId;
      if (mgrId && mgrId !== m.id && idSet.has(mgrId)) {
        const arr = map.get(mgrId) ?? [];
        arr.push(m);
        map.set(mgrId, arr);
      } else {
        rootList.push(m);
      }
    }

    rootList.sort((a, b) => (b.role?.hierarchyLevel ?? 0) - (a.role?.hierarchyLevel ?? 0));
    return { roots: rootList, childrenByManager: map };
  }, [directory]);

  function renderNode(member: MembershipDTO, depth: number, visited: Set<string>) {
    if (visited.has(member.id) || depth > 5) return null;
    const nextVisited = new Set(visited);
    nextVisited.add(member.id);
    const reports = childrenByManager.get(member.id) ?? [];

    return (
      <div
        key={member.id}
        className={cn(depth > 0 && 'ml-2.5 pl-2.5 sm:ml-5 sm:pl-4 border-l border-paper-300 mt-2')}
      >
        <div className="rounded-md border border-paper-300 bg-white px-3 py-2 flex items-center justify-between gap-3 hover:border-ink-400 transition-colors">
          <div className="flex items-center gap-2.5 min-w-0">
            <Avatar
              name={member.user.fullName}
              avatarUrl={member.user.avatarUrl}
              seed={member.id}
              size="sm"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="text-xs font-semibold text-ink-900 truncate">
                  {member.user.fullName}
                </p>
                {member.hrProfile?.employeeCode && (
                  <span className="font-mono text-[9.5px] rounded border border-paper-300 bg-paper-50 px-1 py-0.5 text-ink-500">
                    {member.hrProfile.employeeCode}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-ink-500 truncate">
                {member.jobTitle} · {member.role?.name ?? 'Member'}
                {member.department ? ` · ${member.department.name}` : ''}
              </p>
            </div>
          </div>
          <div className="text-right shrink-0">
            {reports.length > 0 && (
              <span className="inline-flex items-center gap-1 rounded border border-[#C1DFCE] bg-[#ECF6F0] px-1.5 py-0.5 font-mono text-[10px] text-studio-emerald">
                <Users className="h-2.5 w-2.5" />
                {reports.length} report{reports.length === 1 ? '' : 's'}
              </span>
            )}
          </div>
        </div>
        {reports.length > 0 && (
          <div>{reports.map((child) => renderNode(child, depth + 1, nextVisited))}</div>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-paper-300 bg-paper-50/60 p-4 space-y-2.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <GitBranch className="h-4 w-4 text-ink-700" />
          <h3 className="text-xs font-semibold text-ink-900">
            Organization Chart &amp; Reporting Hierarchy
          </h3>
        </div>
        <span className="font-mono text-[10px] text-ink-400">
          {directory.length} ACTIVE EMPLOYEES
        </span>
      </div>
      <div className="space-y-2">
        {roots.map((r) => renderNode(r, 0, new Set()))}
      </div>
    </div>
  );
}

interface HrmsPeoplePanelProps {
  directory: MembershipDTO[];
  departments: DepartmentDTO[];
  currency: string;
  onMemberUpdated: (member: MembershipDTO) => void;
  onFlash: (tone: 'ok' | 'err', text: string) => void;
}

export function HrmsPeoplePanel({
  directory,
  departments,
  currency,
  onMemberUpdated,
  onFlash,
}: HrmsPeoplePanelProps) {
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<MembershipDTO | null>(null);
  const [saving, setSaving] = useState(false);

  // Form states
  const [employeeCode, setEmployeeCode] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [managerMembershipId, setManagerMembershipId] = useState('');
  const [joiningDate, setJoiningDate] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [employmentType, setEmploymentType] = useState<EmploymentType>('FULL_TIME');
  const [workLocation, setWorkLocation] = useState('Remote');
  const [phone, setPhone] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [basicMonthly, setBasicMonthly] = useState(0);
  const [hraMonthly, setHraMonthly] = useState(0);
  const [specialAllowanceMonthly, setSpecialAllowanceMonthly] = useState(0);
  const [pfDeductionMonthly, setPfDeductionMonthly] = useState(0);
  const [taxDeductionMonthly, setTaxDeductionMonthly] = useState(0);
  const [otherDeductionsMonthly, setOtherDeductionsMonthly] = useState(0);
  const [bankAccountMasked, setBankAccountMasked] = useState('');
  const [panMasked, setPanMasked] = useState('');

  const memberNameById = useMemo(
    () => new Map(directory.map((m) => [m.id, m.user.fullName])),
    [directory],
  );

  function openEditor(m: MembershipDTO) {
    setEditing(m);
    const hr = m.hrProfile;
    setEmployeeCode(hr?.employeeCode ?? '');
    setJobTitle(m.jobTitle);
    setDepartmentId(m.departmentId ?? '');
    setManagerMembershipId(hr?.managerMembershipId ?? '');
    setJoiningDate(hr?.joiningDate ?? m.joinedAt.slice(0, 10));
    setDateOfBirth(hr?.dateOfBirth ?? '');
    setEmploymentType(hr?.employmentType ?? 'FULL_TIME');
    setWorkLocation(hr?.workLocation ?? 'Remote');
    setPhone(hr?.phone ?? '');
    setEmergencyContact(hr?.emergencyContact ?? '');
    setBasicMonthly(hr?.salaryStructure.basicMonthly ?? 0);
    setHraMonthly(hr?.salaryStructure.hraMonthly ?? 0);
    setSpecialAllowanceMonthly(hr?.salaryStructure.specialAllowanceMonthly ?? 0);
    setPfDeductionMonthly(hr?.salaryStructure.pfDeductionMonthly ?? 0);
    setTaxDeductionMonthly(hr?.salaryStructure.taxDeductionMonthly ?? 0);
    setOtherDeductionsMonthly(hr?.salaryStructure.otherDeductionsMonthly ?? 0);
    setBankAccountMasked(hr?.salaryStructure.bankAccountMasked ?? '');
    setPanMasked(hr?.salaryStructure.panMasked ?? '');
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!editing || saving) return;
    setSaving(true);
    try {
      const res = await fetch('/api/hrms/employees', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          membershipId: editing.id,
          jobTitle: jobTitle.trim(),
          departmentId: departmentId || null,
          employeeCode: employeeCode.trim() || null,
          managerMembershipId: managerMembershipId || null,
          joiningDate: joiningDate || null,
          dateOfBirth: dateOfBirth || null,
          employmentType,
          workLocation: workLocation.trim() || 'Remote',
          phone: phone.trim(),
          emergencyContact: emergencyContact.trim(),
          salaryStructure: {
            basicMonthly: Number(basicMonthly) || 0,
            hraMonthly: Number(hraMonthly) || 0,
            specialAllowanceMonthly: Number(specialAllowanceMonthly) || 0,
            pfDeductionMonthly: Number(pfDeductionMonthly) || 0,
            taxDeductionMonthly: Number(taxDeductionMonthly) || 0,
            otherDeductionsMonthly: Number(otherDeductionsMonthly) || 0,
            bankAccountMasked: bankAccountMasked.trim(),
            panMasked: panMasked.trim(),
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onFlash('err', data.error ?? 'Failed to save HR profile');
        return;
      }
      if (data.member) onMemberUpdated(data.member as MembershipDTO);
      onFlash('ok', `Updated HR master & salary for ${editing.user.fullName}`);
      setEditing(null);
    } finally {
      setSaving(false);
    }
  }

  const filtered = directory.filter((m) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      m.user.fullName.toLowerCase().includes(q) ||
      m.user.email.toLowerCase().includes(q) ||
      m.jobTitle.toLowerCase().includes(q) ||
      (m.hrProfile?.employeeCode ?? '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="rounded-lg border border-paper-300 bg-white overflow-hidden">
        <div className="px-4 py-3 border-b border-paper-200 bg-paper-50 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-ink-900">
              Employee HR Master, Reporting &amp; Salary Structure
            </h2>
            <p className="text-[11px] text-ink-500">
              Assign employee IDs, reporting managers, joining dates, and monthly CTC components.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-56">
              <Search className="h-3.5 w-3.5 text-ink-400 absolute left-2.5 top-2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search employee or ID..."
                className="rounded-md border border-paper-300 bg-white pl-8 pr-3 py-1.5 text-xs text-ink-900 w-full"
              />
            </div>
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={() => {
                downloadCsv(
                  `hr-employees-${new Date().toISOString().slice(0, 10)}.csv`,
                  [
                    'Employee Code',
                    'Full Name',
                    'Email',
                    'Job Title',
                    'Role',
                    'Department',
                    'Manager',
                    'Employment Type',
                    'Work Location',
                    'Joining Date',
                    'Phone',
                    `Basic (${currency})`,
                    `HRA (${currency})`,
                    `Special Allowance (${currency})`,
                    `Monthly Gross (${currency})`,
                  ],
                  filtered.map((m) => {
                    const sal = m.hrProfile?.salaryStructure;
                    const gross =
                      (sal?.basicMonthly ?? 0) +
                      (sal?.hraMonthly ?? 0) +
                      (sal?.specialAllowanceMonthly ?? 0);
                    return [
                      m.hrProfile?.employeeCode ?? '',
                      m.user.fullName,
                      m.user.email,
                      m.jobTitle,
                      m.role?.name ?? '',
                      m.department?.name ?? 'General',
                      m.hrProfile?.managerMembershipId
                        ? (memberNameById.get(m.hrProfile.managerMembershipId) ?? '')
                        : '',
                      m.hrProfile?.employmentType ?? 'FULL_TIME',
                      m.hrProfile?.workLocation ?? 'Remote',
                      m.hrProfile?.joiningDate ?? '',
                      m.hrProfile?.phone ?? '',
                      sal?.basicMonthly ?? 0,
                      sal?.hraMonthly ?? 0,
                      sal?.specialAllowanceMonthly ?? 0,
                      gross,
                    ];
                  }),
                );
                onFlash('ok', `Exported ${filtered.length} employee HR record(s) to CSV`);
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-paper-300 bg-white px-2.5 py-1.5 text-xs font-medium text-ink-800 hover:bg-paper-100 disabled:opacity-45 shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-paper-50 border-b border-paper-300 font-mono text-[10px] uppercase text-ink-500">
              <tr>
                <th className="sticky-col bg-paper-50 px-3 sm:px-4 py-2">Employee</th>
                <th className="px-3 py-2 whitespace-nowrap">Code / Type</th>
                <th className="px-3 py-2 whitespace-nowrap">Department &amp; Manager</th>
                <th className="px-3 py-2 whitespace-nowrap">Joined</th>
                <th className="px-3 py-2 whitespace-nowrap">Monthly Gross</th>
                <th className="px-4 py-2 text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-paper-200">
              {filtered.map((m) => {
                const sal = m.hrProfile?.salaryStructure;
                const gross =
                  (sal?.basicMonthly ?? 0) +
                  (sal?.hraMonthly ?? 0) +
                  (sal?.specialAllowanceMonthly ?? 0);
                const mgrName = m.hrProfile?.managerMembershipId
                  ? memberNameById.get(m.hrProfile.managerMembershipId)
                  : null;
                return (
                  <tr key={m.id} className="hover:bg-paper-50/70">
                    <td className="sticky-col bg-white px-3 sm:px-4 py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-2.5">
                        <Avatar
                          name={m.user.fullName}
                          avatarUrl={m.user.avatarUrl}
                          seed={m.id}
                          size="xs"
                        />
                        <div>
                          <p className="font-medium text-ink-900">{m.user.fullName}</p>
                          <p className="text-[10.5px] text-ink-500">
                            {m.jobTitle} · {m.role?.name}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[10.5px] text-ink-700">
                      <div>{m.hrProfile?.employeeCode || '—'}</div>
                      <div className="text-[9.5px] text-ink-400">
                        {(m.hrProfile?.employmentType ?? 'FULL_TIME').replace('_', ' ')}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-[11px] text-ink-700">
                      <div>{m.department?.name ?? 'General'}</div>
                      <div className="text-[10px] text-ink-400">
                        Mgr: {mgrName ?? 'Top Level'}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-ink-600">
                      {m.hrProfile?.joiningDate ?? m.joinedAt.slice(0, 10)}
                    </td>
                    <td className="px-3 py-2.5 font-mono font-semibold text-ink-900">
                      {gross > 0 ? formatCurrency(gross, currency) : <span className="text-ink-400 font-normal">Not set</span>}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => openEditor(m)}
                        className="inline-flex items-center gap-1 rounded border border-paper-300 bg-white px-2.5 py-1 text-[11px] font-medium text-ink-800 hover:bg-paper-100"
                      >
                        <Edit3 className="h-3 w-3" />
                        Edit HR &amp; Salary
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900/40 p-2.5 sm:p-4">
          <form
            onSubmit={handleSave}
            className="w-full max-w-2xl max-h-[92dvh] overflow-y-auto rounded-xl border border-paper-300 bg-white shadow-xl"
          >
            <div className="sticky top-0 bg-white border-b border-paper-200 px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-ink-700" />
                <div>
                  <h3 className="text-sm font-semibold text-ink-900">
                    HR Master Profile — {editing.user.fullName}
                  </h3>
                  <p className="text-[11px] text-ink-500">{editing.user.email}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded p-1 text-ink-400 hover:bg-paper-100 hover:text-ink-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-ink-700 mb-1">
                    Employee Code
                  </label>
                  <input
                    type="text"
                    value={employeeCode}
                    onChange={(e) => setEmployeeCode(e.target.value)}
                    placeholder="EMP-001"
                    className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-ink-700 mb-1">
                    Job Title
                  </label>
                  <input
                    type="text"
                    required
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                    className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-ink-700 mb-1">
                    Department
                  </label>
                  <select
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                    className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
                  >
                    <option value="">General</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-ink-700 mb-1">
                    Reporting Manager
                  </label>
                  <select
                    value={managerMembershipId}
                    onChange={(e) => setManagerMembershipId(e.target.value)}
                    className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
                  >
                    <option value="">None (Top Level)</option>
                    {directory
                      .filter((d) => d.id !== editing.id)
                      .map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.user.fullName} ({d.role?.name})
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-ink-700 mb-1">
                    Joining Date
                  </label>
                  <input
                    type="date"
                    value={joiningDate}
                    onChange={(e) => setJoiningDate(e.target.value)}
                    className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-ink-700 mb-1">
                    Employment Type
                  </label>
                  <select
                    value={employmentType}
                    onChange={(e) => setEmploymentType(e.target.value as EmploymentType)}
                    className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
                  >
                    <option value="FULL_TIME">Full-Time</option>
                    <option value="PART_TIME">Part-Time</option>
                    <option value="CONTRACT">Contract</option>
                    <option value="INTERN">Intern</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-ink-700 mb-1">
                    Date of Birth
                  </label>
                  <input
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-ink-700 mb-1">
                    Work Location
                  </label>
                  <input
                    type="text"
                    value={workLocation}
                    onChange={(e) => setWorkLocation(e.target.value)}
                    placeholder="Remote / Bengaluru"
                    className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-ink-700 mb-1">Phone</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 ..."
                    className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-ink-700 mb-1">
                    Emergency Contact
                  </label>
                  <input
                    type="text"
                    value={emergencyContact}
                    onChange={(e) => setEmergencyContact(e.target.value)}
                    placeholder="Name · Phone"
                    className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div className="border-t border-paper-200 pt-4">
                <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-500 mb-3">
                  Monthly Salary Structure ({currency})
                </p>
                <div className="grid sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-ink-700 mb-1">
                      Basic Pay
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={basicMonthly}
                      onChange={(e) => setBasicMonthly(Number(e.target.value))}
                      className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-ink-700 mb-1">HRA</label>
                    <input
                      type="number"
                      min={0}
                      value={hraMonthly}
                      onChange={(e) => setHraMonthly(Number(e.target.value))}
                      className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-ink-700 mb-1">
                      Special Allowance
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={specialAllowanceMonthly}
                      onChange={(e) => setSpecialAllowanceMonthly(Number(e.target.value))}
                      className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-ink-700 mb-1">
                      PF Deduction (0 = auto)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={pfDeductionMonthly}
                      onChange={(e) => setPfDeductionMonthly(Number(e.target.value))}
                      className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-ink-700 mb-1">
                      TDS / Tax Deduction
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={taxDeductionMonthly}
                      onChange={(e) => setTaxDeductionMonthly(Number(e.target.value))}
                      className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-ink-700 mb-1">
                      Other Deductions
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={otherDeductionsMonthly}
                      onChange={(e) => setOtherDeductionsMonthly(Number(e.target.value))}
                      className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-ink-700 mb-1">
                      Bank Account (Masked)
                    </label>
                    <input
                      type="text"
                      value={bankAccountMasked}
                      onChange={(e) => setBankAccountMasked(e.target.value)}
                      placeholder="HDFC •••• 4821"
                      className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-ink-700 mb-1">
                      PAN / Tax ID (Masked)
                    </label>
                    <input
                      type="text"
                      value={panMasked}
                      onChange={(e) => setPanMasked(e.target.value)}
                      placeholder="ABCDE••••F"
                      className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-mono"
                    />
                  </div>
                  <div className="rounded-md border border-paper-200 bg-paper-50 px-3 py-2 flex flex-col justify-center">
                    <span className="font-mono text-[9.5px] uppercase text-ink-400">
                      Monthly Gross
                    </span>
                    <span className="font-mono text-sm font-semibold text-studio-emerald">
                      {formatCurrency(
                        basicMonthly + hraMonthly + specialAllowanceMonthly,
                        currency,
                      )}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="border-t border-paper-200 px-5 py-3 flex items-center justify-end gap-2 bg-paper-50">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-md border border-paper-300 bg-white px-3.5 py-1.5 text-xs font-medium text-ink-700 hover:bg-paper-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-md bg-ink-900 px-4 py-1.5 text-xs font-medium text-paper-50 hover:bg-ink-700 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save HR Profile'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
