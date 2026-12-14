'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  BookOpen,
  Check,
  CheckSquare,
  Download,
  Laptop,
  LifeBuoy,
  Plus,
  Receipt,
  Square,
  Star,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AssetCategory,
  CompanyAssetDTO,
  ExpenseCategory,
  ExpenseClaimDTO,
  HrPolicyCategory,
  HrPolicyDocDTO,
  HrTicketCategory,
  HrTicketDTO,
  HrTicketPriority,
  MembershipDTO,
  OnboardingChecklistDTO,
  PerformanceGoalDTO,
} from '@vo/shared';
import { cn } from '@/lib/cn';
import { downloadCsv } from '@/lib/csvExport';
import { formatCurrency } from './HrmsPeopleOrgPanel';

interface CommonPanelProps {
  canManageHrms: boolean;
  directory: MembershipDTO[];
  selfMembershipId: string;
  currency: string;
  onFlash: (tone: 'ok' | 'err', text: string) => void;
}

/* =========================================================================
   1. EXPENSES & REIMBURSEMENTS PANEL
   ========================================================================= */
export function HrmsExpensesPanel({
  canManageHrms,
  currency,
  onFlash,
}: Pick<CommonPanelProps, 'canManageHrms' | 'currency' | 'onFlash'>) {
  const [expenses, setExpenses] = useState<ExpenseClaimDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<ExpenseCategory>('TRAVEL');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [receiptRef, setReceiptRef] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/hrms/expenses', { cache: 'no-store' });
      if (res.ok) {
        const d = await res.json();
        setExpenses((d.expenses ?? []) as ExpenseClaimDTO[]);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/hrms/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          title: title.trim(),
          amount: Number(amount),
          expenseDate,
          receiptRef: receiptRef.trim(),
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        onFlash('err', d.error ?? 'Failed to submit expense');
        return;
      }
      setTitle('');
      setAmount('');
      setReceiptRef('');
      onFlash('ok', 'Expense claim submitted for approval');
      void load();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReview(id: string, status: 'APPROVED' | 'REJECTED' | 'REIMBURSED') {
    const prev = expenses;
    setExpenses((curr) => curr.map((item) => (item.id === id ? { ...item, status } : item)));
    onFlash('ok', `Expense marked ${status}`);
    const res = await fetch('/api/hrms/expenses', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    });
    if (!res.ok) {
      setExpenses(prev);
      onFlash('err', 'Failed to update expense status');
    }
  }

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleSubmit}
        className="rounded-lg border border-paper-300 bg-white p-4 space-y-3"
      >
        <div className="flex items-center gap-2">
          <Receipt className="h-4 w-4 text-ink-700" />
          <h2 className="text-xs font-semibold text-ink-900">Submit Expense / Reimbursement Claim</h2>
        </div>
        <div className="grid sm:grid-cols-5 gap-2.5">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
            className="rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
          >
            <option value="TRAVEL">Travel</option>
            <option value="FOOD">Food &amp; Meals</option>
            <option value="EQUIPMENT">Equipment</option>
            <option value="INTERNET">Internet / Wi-Fi</option>
            <option value="SOFTWARE">Software</option>
            <option value="OTHER">Other</option>
          </select>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Expense title..."
            className="rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs sm:col-span-2"
          />
          <input
            type="number"
            required
            min={1}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder={`Amount (${currency})`}
            className="rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-mono"
          />
          <input
            type="date"
            required
            value={expenseDate}
            onChange={(e) => setExpenseDate(e.target.value)}
            className="rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={receiptRef}
            onChange={(e) => setReceiptRef(e.target.value)}
            placeholder="Invoice # or Receipt URL (optional)"
            className="flex-1 rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
          />
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1 rounded bg-ink-900 px-3.5 py-1.5 text-xs font-medium text-paper-50 hover:bg-ink-700 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            {submitting ? 'Submitting...' : 'Submit Claim'}
          </button>
        </div>
      </form>

      <div className="rounded-lg border border-paper-300 bg-white overflow-hidden">
        <div className="px-4 py-2.5 border-b border-paper-200 bg-paper-50/70 flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-ink-900">
            Expense Claims ({expenses.length})
          </span>
          <button
            type="button"
            disabled={expenses.length === 0}
            onClick={() => {
              downloadCsv(
                `expenses-${new Date().toISOString().slice(0, 10)}.csv`,
                ['Date', 'Employee', 'Category', 'Title', 'Amount', 'Currency', 'Status', 'Receipt Ref'],
                expenses.map((ex) => [
                  ex.expenseDate,
                  ex.member?.fullName ?? '',
                  ex.category,
                  ex.title,
                  ex.amount,
                  ex.currency,
                  ex.status,
                  ex.receiptRef ?? '',
                ]),
              );
              onFlash('ok', `Exported ${expenses.length} expense claim(s) to CSV`);
            }}
            className="inline-flex items-center gap-1 rounded border border-paper-300 bg-white px-2.5 py-1 text-[11px] font-medium text-ink-800 hover:bg-paper-100 disabled:opacity-45"
          >
            <Download className="h-3 w-3" />
            Export CSV
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-paper-50 border-b border-paper-300 font-mono text-[10px] uppercase text-ink-500">
              <tr>
                <th className="sticky-col bg-paper-50 px-3 sm:px-4 py-2">Claim</th>
                {canManageHrms && <th className="px-3 py-2 whitespace-nowrap">Employee</th>}
                <th className="px-3 py-2 whitespace-nowrap">Date</th>
                <th className="px-3 py-2 whitespace-nowrap">Amount</th>
                <th className="px-3 py-2 whitespace-nowrap">Status</th>
                {canManageHrms && <th className="px-4 py-2 text-right whitespace-nowrap">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-paper-200">
              {expenses.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-ink-400">
                    {loading ? 'Loading expense claims...' : 'No expense claims submitted yet.'}
                  </td>
                </tr>
              ) : (
                expenses.map((ex) => (
                  <tr key={ex.id} className="hover:bg-paper-50/70">
                    <td className="sticky-col bg-white px-3 sm:px-4 py-2.5">
                      <p className="font-medium text-ink-900">{ex.title}</p>
                      <p className="font-mono text-[10px] text-ink-400">
                        {ex.category}
                        {ex.receiptRef ? ` · Ref: ${ex.receiptRef}` : ''}
                      </p>
                    </td>
                    {canManageHrms && (
                      <td className="px-3 py-2.5 text-ink-700">{ex.member?.fullName ?? '—'}</td>
                    )}
                    <td className="px-3 py-2.5 font-mono text-[11px] text-ink-600">
                      {ex.expenseDate}
                    </td>
                    <td className="px-3 py-2.5 font-mono font-semibold text-ink-900">
                      {formatCurrency(ex.amount, ex.currency)}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={cn(
                          'rounded border px-1.5 py-0.5 font-mono text-[10px]',
                          ex.status === 'REIMBURSED' || ex.status === 'APPROVED'
                            ? 'border-[#C1DFCE] bg-[#ECF6F0] text-studio-emerald'
                            : ex.status === 'REJECTED'
                              ? 'border-[#E5C5C1] bg-[#FBEFED] text-studio-brick'
                              : 'border-[#E8D0AC] bg-[#FDF5E8] text-studio-amber',
                        )}
                      >
                        {ex.status}
                      </span>
                    </td>
                    {canManageHrms && (
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex gap-1">
                          {ex.status === 'PENDING' && (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleReview(ex.id, 'APPROVED')}
                                className="rounded bg-studio-emerald px-2 py-1 text-[10.5px] font-medium text-white"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleReview(ex.id, 'REJECTED')}
                                className="rounded border border-paper-300 bg-white px-2 py-1 text-[10.5px] text-studio-brick"
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {ex.status === 'APPROVED' && (
                            <button
                              type="button"
                              onClick={() => void handleReview(ex.id, 'REIMBURSED')}
                              className="rounded bg-ink-900 px-2 py-1 text-[10.5px] font-medium text-paper-50"
                            >
                              Mark Reimbursed
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* =========================================================================
   2. COMPANY ASSET MANAGEMENT PANEL
   ========================================================================= */
export function HrmsAssetsPanel({
  canManageHrms,
  directory,
  onFlash,
}: Pick<CommonPanelProps, 'canManageHrms' | 'directory' | 'onFlash'>) {
  const [assets, setAssets] = useState<CompanyAssetDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [assetTag, setAssetTag] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<AssetCategory>('LAPTOP');
  const [serialNumber, setSerialNumber] = useState('');
  const [assignedMembershipId, setAssignedMembershipId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/hrms/assets', { cache: 'no-store' });
      if (res.ok) {
        const d = await res.json();
        setAssets((d.assets ?? []) as CompanyAssetDTO[]);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleAddAsset(e: FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/hrms/assets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        assetTag: assetTag.trim(),
        name: name.trim(),
        category,
        serialNumber: serialNumber.trim(),
        assignedMembershipId: assignedMembershipId || null,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      onFlash('err', d.error ?? 'Failed to add asset');
      return;
    }
    setAssetTag('');
    setName('');
    setSerialNumber('');
    setAssignedMembershipId('');
    onFlash('ok', 'Asset added to inventory');
    void load();
  }

  async function handleReassign(id: string, nextMemberId: string) {
    const prev = assets;
    const member = directory.find((m) => m.id === nextMemberId) ?? null;
    setAssets((curr) =>
      curr.map((a) =>
        a.id === id
          ? {
              ...a,
              assignedMembershipId: nextMemberId || null,
              assignedToName: member?.user.fullName ?? null,
              status: nextMemberId ? 'ASSIGNED' : 'AVAILABLE',
            }
          : a,
      ),
    );
    onFlash('ok', nextMemberId ? 'Asset assigned' : 'Asset returned to inventory');
    const res = await fetch('/api/hrms/assets', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, assignedMembershipId: nextMemberId || null }),
    });
    if (!res.ok) {
      setAssets(prev);
      onFlash('err', 'Failed to update asset assignment');
    }
  }

  async function handleDelete(id: string) {
    const prev = assets;
    setAssets((curr) => curr.filter((a) => a.id !== id));
    onFlash('ok', 'Asset removed');
    const res = await fetch(`/api/hrms/assets?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (!res.ok) {
      setAssets(prev);
      onFlash('err', 'Failed to remove asset');
    }
  }

  return (
    <div className="space-y-4">
      {canManageHrms && (
        <form
          onSubmit={handleAddAsset}
          className="rounded-lg border border-paper-300 bg-white p-4 space-y-3"
        >
          <div className="flex items-center gap-2">
            <Laptop className="h-4 w-4 text-ink-700" />
            <h2 className="text-xs font-semibold text-ink-900">Register &amp; Assign Company Asset</h2>
          </div>
          <div className="grid sm:grid-cols-5 gap-2.5">
            <input
              type="text"
              required
              value={assetTag}
              onChange={(e) => setAssetTag(e.target.value)}
              placeholder="Tag (LAP-01)"
              className="rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-mono"
            />
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="MacBook Pro 14 M3"
              className="rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as AssetCategory)}
              className="rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
            >
              <option value="LAPTOP">Laptop</option>
              <option value="MONITOR">Monitor</option>
              <option value="PHONE">Phone</option>
              <option value="ACCESSORY">Accessory</option>
              <option value="ID_CARD">ID Card</option>
              <option value="OTHER">Other</option>
            </select>
            <input
              type="text"
              value={serialNumber}
              onChange={(e) => setSerialNumber(e.target.value)}
              placeholder="Serial # (optional)"
              className="rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-mono"
            />
            <select
              value={assignedMembershipId}
              onChange={(e) => setAssignedMembershipId(e.target.value)}
              className="rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
            >
              <option value="">Unassigned (Available)</option>
              {directory.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.user.fullName}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded bg-ink-900 px-3.5 py-1.5 text-xs font-medium text-paper-50 hover:bg-ink-700"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Asset
            </button>
          </div>
        </form>
      )}

      <div className="rounded-lg border border-paper-300 bg-white overflow-hidden">
        <div className="px-4 py-2.5 border-b border-paper-200 bg-paper-50/70 flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-ink-900">
            Asset Inventory ({assets.length})
          </span>
          <button
            type="button"
            disabled={assets.length === 0}
            onClick={() => {
              downloadCsv(
                `company-assets-${new Date().toISOString().slice(0, 10)}.csv`,
                ['Asset Tag', 'Name', 'Category', 'Serial Number', 'Status', 'Assigned To'],
                assets.map((a) => [
                  a.assetTag,
                  a.name,
                  a.category,
                  a.serialNumber ?? '',
                  a.status,
                  a.assignedMemberName ?? '',
                ]),
              );
              onFlash('ok', `Exported ${assets.length} asset(s) to CSV`);
            }}
            className="inline-flex items-center gap-1 rounded border border-paper-300 bg-white px-2.5 py-1 text-[11px] font-medium text-ink-800 hover:bg-paper-100 disabled:opacity-45"
          >
            <Download className="h-3 w-3" />
            Export CSV
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-paper-50 border-b border-paper-300 font-mono text-[10px] uppercase text-ink-500">
              <tr>
                <th className="sticky-col bg-paper-50 px-3 sm:px-4 py-2">Asset</th>
                <th className="px-3 py-2 whitespace-nowrap">Category &amp; Serial</th>
                <th className="px-3 py-2 whitespace-nowrap">Status</th>
                <th className="px-3 py-2 whitespace-nowrap">Assigned To</th>
                {canManageHrms && <th className="px-4 py-2 text-right whitespace-nowrap">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-paper-200">
              {assets.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-ink-400">
                    {loading ? 'Loading assets...' : 'No assets recorded yet.'}
                  </td>
                </tr>
              ) : (
                assets.map((a) => (
                  <tr key={a.id} className="hover:bg-paper-50/70">
                    <td className="sticky-col bg-white px-3 sm:px-4 py-2.5 whitespace-nowrap">
                      <p className="font-medium text-ink-900">{a.name}</p>
                      <p className="font-mono text-[10px] text-ink-400">{a.assetTag}</p>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[10.5px] text-ink-600">
                      {a.category} {a.serialNumber ? `· ${a.serialNumber}` : ''}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={cn(
                          'rounded border px-1.5 py-0.5 font-mono text-[10px]',
                          a.status === 'ASSIGNED'
                            ? 'border-[#C1DFCE] bg-[#ECF6F0] text-studio-emerald'
                            : 'border-paper-300 bg-paper-50 text-ink-600',
                        )}
                      >
                        {a.status}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      {canManageHrms ? (
                        <select
                          value={a.assignedMembershipId ?? ''}
                          onChange={(e) => void handleReassign(a.id, e.target.value)}
                          className="rounded border border-paper-300 bg-paper-50 px-2 py-1 text-[11px]"
                        >
                          <option value="">Available (In Stock)</option>
                          {directory.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.user.fullName}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-ink-800">{a.assignedMemberName ?? 'Assigned to you'}</span>
                      )}
                    </td>
                    {canManageHrms && (
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => void handleDelete(a.id)}
                          className="rounded p-1 text-ink-400 hover:text-studio-brick"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* =========================================================================
   3. ONBOARDING & OFFBOARDING CHECKLISTS PANEL
   ========================================================================= */
export function HrmsChecklistsPanel({
  canManageHrms,
  directory,
  onFlash,
}: Pick<CommonPanelProps, 'canManageHrms' | 'directory' | 'onFlash'>) {
  const [checklists, setChecklists] = useState<OnboardingChecklistDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [membershipId, setMembershipId] = useState(directory[0]?.id ?? '');
  const [type, setType] = useState<'ONBOARDING' | 'OFFBOARDING'>('ONBOARDING');
  const [targetDate, setTargetDate] = useState(() => new Date().toISOString().slice(0, 10));

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/hrms/checklists', { cache: 'no-store' });
      if (res.ok) {
        const d = await res.json();
        setChecklists((d.checklists ?? []) as OnboardingChecklistDTO[]);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    const targetMem = membershipId || directory[0]?.id;
    if (!targetMem) return;
    const res = await fetch('/api/hrms/checklists', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ membershipId: targetMem, type, targetDate }),
    });
    if (res.ok) {
      onFlash('ok', `${type === 'ONBOARDING' ? 'Onboarding' : 'Offboarding'} checklist created`);
      void load();
    }
  }

  async function handleToggle(checklistId: string, itemId: string) {
    setChecklists((prev) =>
      prev.map((c) => {
        if (c.id !== checklistId) return c;
        const items = c.items.map((it) =>
          it.id === itemId ? { ...it, completed: !it.completed } : it,
        );
        const allDone = items.every((i) => i.completed);
        return { ...c, items, status: allDone ? 'COMPLETED' : 'IN_PROGRESS' };
      }),
    );
    await fetch('/api/hrms/checklists', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: checklistId, toggleItemId: itemId }),
    });
  }

  async function handleDelete(id: string) {
    const prev = checklists;
    setChecklists((curr) => curr.filter((c) => c.id !== id));
    onFlash('ok', 'Checklist removed');
    const res = await fetch(`/api/hrms/checklists?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      setChecklists(prev);
      onFlash('err', 'Failed to remove checklist');
    }
  }

  return (
    <div className="space-y-4">
      {canManageHrms && (
        <form
          onSubmit={handleCreate}
          className="rounded-lg border border-paper-300 bg-white p-4 flex flex-wrap items-end gap-3"
        >
          <div className="w-full sm:flex-1 sm:min-w-[180px]">
            <label className="block text-[11px] font-medium text-ink-700 mb-1">Employee</label>
            <select
              value={membershipId || directory[0]?.id || ''}
              onChange={(e) => setMembershipId(e.target.value)}
              className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
            >
              {directory.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.user.fullName} ({m.jobTitle})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-ink-700 mb-1">Workflow</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as 'ONBOARDING' | 'OFFBOARDING')}
              className="rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
            >
              <option value="ONBOARDING">Onboarding (New Hire)</option>
              <option value="OFFBOARDING">Offboarding (Exit Clearance)</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-ink-700 mb-1">Target Date</label>
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded bg-ink-900 px-3.5 py-1.5 text-xs font-medium text-paper-50 hover:bg-ink-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Launch Checklist
          </button>
        </form>
      )}

      {checklists.length === 0 ? (
        <div className="rounded-lg border border-paper-300 bg-white p-8 text-center text-xs text-ink-400">
          {loading ? 'Loading checklists...' : 'No active onboarding or offboarding checklists.'}
        </div>
      ) : (
        <div className="grid md:grid-cols-2 2xl:grid-cols-3 gap-4">
          {checklists.map((cl) => {
            const doneCount = cl.items.filter((i) => i.completed).length;
            const pct = cl.items.length > 0 ? Math.round((doneCount / cl.items.length) * 100) : 0;
            return (
              <div
                key={cl.id}
                className="rounded-lg border border-paper-300 bg-white p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={cn(
                          'rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-semibold',
                          cl.type === 'ONBOARDING'
                            ? 'border-[#C1DFCE] bg-[#ECF6F0] text-studio-emerald'
                            : 'border-[#E5C5C1] bg-[#FBEFED] text-studio-brick',
                        )}
                      >
                        {cl.type}
                      </span>
                      <span className="text-xs font-semibold text-ink-900">{cl.memberName}</span>
                    </div>
                    <p className="text-[11px] text-ink-500 mt-0.5">
                      {cl.memberJobTitle}
                      {cl.targetDate ? ` · Target: ${cl.targetDate}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-ink-900">{pct}%</span>
                    {canManageHrms && (
                      <button
                        type="button"
                        onClick={() => void handleDelete(cl.id)}
                        className="text-ink-400 hover:text-studio-brick"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="h-1.5 w-full rounded-full bg-paper-200 overflow-hidden">
                  <div
                    className="h-full bg-studio-emerald transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="space-y-1.5">
                  {cl.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => void handleToggle(cl.id, item.id)}
                      className="w-full flex items-start gap-2 rounded px-2 py-1.5 text-left text-xs hover:bg-paper-50 transition-colors"
                    >
                      {item.completed ? (
                        <CheckSquare className="h-3.5 w-3.5 text-studio-emerald shrink-0 mt-0.5" />
                      ) : (
                        <Square className="h-3.5 w-3.5 text-ink-400 shrink-0 mt-0.5" />
                      )}
                      <div className="flex-1 min-w-0">
                        <span
                          className={cn(
                            'text-ink-800',
                            item.completed && 'line-through text-ink-400',
                          )}
                        >
                          {item.title}
                        </span>
                        <span className="ml-1.5 font-mono text-[9.5px] text-ink-400">
                          [{item.ownerRole}]
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* =========================================================================
   4. PERFORMANCE GOALS (OKRs) & APPRAISALS PANEL
   ========================================================================= */
export function HrmsPerformancePanel({
  canManageHrms,
  directory,
  selfMembershipId,
  onFlash,
}: Pick<CommonPanelProps, 'canManageHrms' | 'directory' | 'selfMembershipId' | 'onFlash'>) {
  const [goals, setGoals] = useState<PerformanceGoalDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [membershipId, setMembershipId] = useState(selfMembershipId);
  const [cycle, setCycle] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-Q${Math.floor(d.getMonth() / 3) + 1}`;
  });
  const [title, setTitle] = useState('');
  const [targetMetric, setTargetMetric] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/hrms/performance', { cache: 'no-store' });
      if (res.ok) {
        const d = await res.json();
        setGoals((d.goals ?? []) as PerformanceGoalDTO[]);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleCreateGoal(e: FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/hrms/performance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        membershipId: canManageHrms ? membershipId : selfMembershipId,
        cycle: cycle.trim(),
        title: title.trim(),
        targetMetric: targetMetric.trim(),
      }),
    });
    if (res.ok) {
      setTitle('');
      setTargetMetric('');
      onFlash('ok', 'Goal / OKR created');
      void load();
    }
  }

  async function handleUpdateProgress(id: string, progressPercent: number) {
    setGoals((prev) =>
      prev.map((g) =>
        g.id === id
          ? {
              ...g,
              progressPercent,
              status: progressPercent === 100 ? 'COMPLETED' : 'IN_PROGRESS',
            }
          : g,
      ),
    );
    await fetch('/api/hrms/performance', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, progressPercent }),
    });
  }

  async function handleRate(goal: PerformanceGoalDTO, rating: number) {
    const feedback = window.prompt(
      `Manager appraisal note for "${goal.title}" (${rating}/5 stars):`,
      goal.managerFeedback || '',
    );
    if (feedback === null) return;
    const prev = goals;
    setGoals((curr) =>
      curr.map((g) =>
        g.id === goal.id ? { ...g, managerRating: rating, managerFeedback: feedback } : g,
      ),
    );
    onFlash('ok', `Saved ${rating}/5 appraisal rating`);
    const res = await fetch('/api/hrms/performance', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: goal.id, managerRating: rating, managerFeedback: feedback }),
    });
    if (!res.ok) {
      setGoals(prev);
      onFlash('err', 'Failed to save appraisal rating');
    }
  }

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleCreateGoal}
        className="rounded-lg border border-paper-300 bg-white p-4 space-y-3"
      >
        <div className="flex items-center gap-2">
          <Target className="h-4 w-4 text-ink-700" />
          <h2 className="text-xs font-semibold text-ink-900">
            Assign Goal / OKR &amp; Performance Review Cycle
          </h2>
        </div>
        <div className="grid sm:grid-cols-4 gap-2.5">
          {canManageHrms && (
            <select
              value={membershipId}
              onChange={(e) => setMembershipId(e.target.value)}
              className="rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
            >
              {directory.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.user.fullName}
                </option>
              ))}
            </select>
          )}
          <input
            type="text"
            required
            value={cycle}
            onChange={(e) => setCycle(e.target.value)}
            placeholder="2026-Q4"
            className="rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-mono"
          />
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Goal / Key Result..."
            className={cn(
              'rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs',
              !canManageHrms && 'sm:col-span-2',
            )}
          />
          <input
            type="text"
            value={targetMetric}
            onChange={(e) => setTargetMetric(e.target.value)}
            placeholder="Metric (e.g., 99.9% uptime)"
            className="rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
          />
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded bg-ink-900 px-3.5 py-1.5 text-xs font-medium text-paper-50 hover:bg-ink-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Goal
          </button>
        </div>
      </form>

      <div className="space-y-3">
        {goals.length === 0 ? (
          <div className="rounded-lg border border-paper-300 bg-white p-8 text-center text-xs text-ink-400">
            {loading ? 'Loading goals & appraisals...' : 'No goals added for this cycle yet.'}
          </div>
        ) : (
          goals.map((g) => (
            <div key={g.id} className="rounded-lg border border-paper-300 bg-white p-4 space-y-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded border border-paper-300 bg-paper-50 px-1.5 py-0.5 font-mono text-[10px] text-ink-600">
                      {g.cycle}
                    </span>
                    <h3 className="text-xs font-semibold text-ink-900">{g.title}</h3>
                  </div>
                  <p className="text-[11px] text-ink-500 mt-0.5">
                    {g.memberName} ({g.memberJobTitle})
                    {g.targetMetric ? ` · Target: ${g.targetMetric}` : ''}
                  </p>
                </div>

                {/* Appraisal Rating (1..5 stars) */}
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      disabled={!canManageHrms}
                      onClick={() => canManageHrms && void handleRate(g, star)}
                      title={canManageHrms ? `Rate ${star}/5` : `Manager rating: ${g.managerRating ?? 'Pending'}`}
                      className="disabled:cursor-default"
                    >
                      <Star
                        className={cn(
                          'h-3.5 w-3.5',
                          (g.managerRating ?? 0) >= star
                            ? 'fill-studio-amber text-studio-amber'
                            : 'text-paper-400',
                        )}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={g.progressPercent}
                  onChange={(e) => void handleUpdateProgress(g.id, Number(e.target.value))}
                  className="flex-1 accent-ink-900"
                />
                <span className="font-mono text-xs font-semibold text-ink-900 w-10 text-right">
                  {g.progressPercent}%
                </span>
              </div>

              {g.managerFeedback && (
                <p className="rounded border border-paper-200 bg-paper-50 px-3 py-1.5 text-[11px] text-ink-700">
                  <strong>Manager Review ({g.reviewedByName ?? 'Manager'}):</strong>{' '}
                  {g.managerFeedback}
                </p>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

/* =========================================================================
   5. HR POLICIES HANDBOOK & EMPLOYEE HELPDESK PANEL
   ========================================================================= */
export function HrmsPoliciesHelpdeskPanel({
  canManageHrms,
  onFlash,
}: Pick<CommonPanelProps, 'canManageHrms' | 'onFlash'>) {
  const [policies, setPolicies] = useState<HrPolicyDocDTO[]>([]);
  const [tickets, setTickets] = useState<HrTicketDTO[]>([]);
  const [viewingPolicy, setViewingPolicy] = useState<HrPolicyDocDTO | null>(null);

  // Policy form
  const [pTitle, setPTitle] = useState('');
  const [pCategory, setPCategory] = useState<HrPolicyCategory>('GENERAL');
  const [pSummary, setPSummary] = useState('');
  const [pContent, setPContent] = useState('');

  // Ticket form
  const [tCategory, setTCategory] = useState<HrTicketCategory>('PAYROLL');
  const [tSubject, setTSubject] = useState('');
  const [tDescription, setTDescription] = useState('');
  const [tPriority, setTPriority] = useState<HrTicketPriority>('MEDIUM');

  const load = useCallback(async () => {
    const [pRes, tRes] = await Promise.all([
      fetch('/api/hrms/policies', { cache: 'no-store' }),
      fetch('/api/hrms/tickets', { cache: 'no-store' }),
    ]);
    if (pRes.ok) {
      const d = await pRes.json();
      setPolicies((d.policies ?? []) as HrPolicyDocDTO[]);
    }
    if (tRes.ok) {
      const d = await tRes.json();
      setTickets((d.tickets ?? []) as HrTicketDTO[]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleAddPolicy(e: FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/hrms/policies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: pTitle.trim(),
        category: pCategory,
        version: '1.0',
        summary: pSummary.trim(),
        content: pContent.trim(),
        effectiveDate: new Date().toISOString().slice(0, 10),
      }),
    });
    if (res.ok) {
      setPTitle('');
      setPSummary('');
      setPContent('');
      onFlash('ok', 'HR policy published to handbook');
      void load();
    }
  }

  async function handleRaiseTicket(e: FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/hrms/tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category: tCategory,
        subject: tSubject.trim(),
        description: tDescription.trim(),
        priority: tPriority,
      }),
    });
    if (res.ok) {
      setTSubject('');
      setTDescription('');
      onFlash('ok', 'HR helpdesk ticket submitted');
      void load();
    }
  }

  async function handleResolveTicket(id: string, status: 'IN_PROGRESS' | 'RESOLVED') {
    const resolutionNote =
      status === 'RESOLVED'
        ? (window.prompt('Resolution note for the employee:', 'Resolved by HR team') ?? '')
        : '';
    const prev = tickets;
    setTickets((curr) =>
      curr.map((t) =>
        t.id === id ? { ...t, status, resolutionNote: resolutionNote || t.resolutionNote } : t,
      ),
    );
    onFlash('ok', `Ticket marked ${status}`);
    const res = await fetch('/api/hrms/tickets', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status, resolutionNote }),
    });
    if (!res.ok) {
      setTickets(prev);
      onFlash('err', 'Failed to update ticket status');
    }
  }

  return (
    <div className="grid lg:grid-cols-2 gap-5">
      {/* Left: Company HR Handbook / Policies */}
      <div className="space-y-4">
        <div className="rounded-lg border border-paper-300 bg-white p-4 space-y-3">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-ink-700" />
            <h2 className="text-xs font-semibold text-ink-900">Company HR Policies &amp; Handbook</h2>
          </div>

          {canManageHrms && (
            <form onSubmit={handleAddPolicy} className="space-y-2 border-b border-paper-200 pb-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={pTitle}
                  onChange={(e) => setPTitle(e.target.value)}
                  placeholder="Policy title (e.g. Leave & Break Policy)"
                  className="sm:col-span-2 rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
                />
                <select
                  value={pCategory}
                  onChange={(e) => setPCategory(e.target.value as HrPolicyCategory)}
                  className="rounded border border-paper-300 bg-paper-50 px-2 py-1.5 text-xs"
                >
                  <option value="GENERAL">General</option>
                  <option value="ATTENDANCE">Attendance</option>
                  <option value="LEAVE">Leave</option>
                  <option value="PAYROLL">Payroll</option>
                  <option value="REMOTE_WORK">Remote Work</option>
                  <option value="CODE_OF_CONDUCT">Conduct</option>
                </select>
              </div>
              <input
                type="text"
                required
                value={pSummary}
                onChange={(e) => setPSummary(e.target.value)}
                placeholder="1-line summary..."
                className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
              />
              <textarea
                rows={3}
                required
                value={pContent}
                onChange={(e) => setPContent(e.target.value)}
                placeholder="Full policy details..."
                className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded bg-ink-900 px-3 py-1.5 text-xs font-medium text-paper-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Publish Policy
              </button>
            </form>
          )}

          <div className="space-y-2">
            {policies.length === 0 ? (
              <p className="text-xs text-ink-400 py-4 text-center">
                No HR policy documents published yet.
              </p>
            ) : (
              policies.map((p) => (
                <div
                  key={p.id}
                  onClick={() => setViewingPolicy(p)}
                  className="cursor-pointer rounded border border-paper-200 bg-paper-50/70 p-3 hover:border-ink-400 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-ink-900">{p.title}</span>
                    <span className="font-mono text-[9.5px] rounded border border-paper-300 bg-white px-1.5 py-0.5 text-ink-500">
                      {p.category} · v{p.version}
                    </span>
                  </div>
                  <p className="text-[11px] text-ink-600 mt-1">{p.summary}</p>
                  <p className="font-mono text-[9.5px] text-ink-400 mt-1">
                    Effective {p.effectiveDate} · Updated by {p.updatedByName}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Right: Employee HR Helpdesk */}
      <div className="space-y-4">
        <div className="rounded-lg border border-paper-300 bg-white p-4 space-y-3">
          <div className="flex items-center gap-2">
            <LifeBuoy className="h-4 w-4 text-ink-700" />
            <h2 className="text-xs font-semibold text-ink-900">HR Helpdesk &amp; Employee Tickets</h2>
          </div>

          <form onSubmit={handleRaiseTicket} className="space-y-2 border-b border-paper-200 pb-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={tCategory}
                onChange={(e) => setTCategory(e.target.value as HrTicketCategory)}
                className="rounded border border-paper-300 bg-paper-50 px-2 py-1.5 text-xs"
              >
                <option value="PAYROLL">Payroll</option>
                <option value="LEAVE">Leave</option>
                <option value="ATTENDANCE">Attendance</option>
                <option value="ASSET_IT">IT / Asset</option>
                <option value="POLICY">Policy</option>
                <option value="GRIEVANCE">Grievance</option>
                <option value="OTHER">Other</option>
              </select>
              <select
                value={tPriority}
                onChange={(e) => setTPriority(e.target.value as HrTicketPriority)}
                className="rounded border border-paper-300 bg-paper-50 px-2 py-1.5 text-xs"
              >
                <option value="LOW">Low Priority</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High Priority</option>
              </select>
              <button
                type="submit"
                className="rounded bg-ink-900 px-3 py-1.5 text-xs font-medium text-paper-50"
              >
                Raise Ticket
              </button>
            </div>
            <input
              type="text"
              required
              value={tSubject}
              onChange={(e) => setTSubject(e.target.value)}
              placeholder="Subject..."
              className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
            />
            <textarea
              rows={2}
              required
              value={tDescription}
              onChange={(e) => setTDescription(e.target.value)}
              placeholder="Describe your HR query..."
              className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
            />
          </form>

          <div className="space-y-2">
            {tickets.length === 0 ? (
              <p className="text-xs text-ink-400 py-4 text-center">No HR tickets open.</p>
            ) : (
              tickets.map((t) => (
                <div key={t.id} className="rounded border border-paper-200 bg-paper-50/70 p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-ink-900">{t.subject}</span>
                    <span
                      className={cn(
                        'rounded border px-1.5 py-0.5 font-mono text-[9.5px]',
                        t.status === 'RESOLVED' || t.status === 'CLOSED'
                          ? 'border-[#C1DFCE] bg-[#ECF6F0] text-studio-emerald'
                          : 'border-[#E8D0AC] bg-[#FDF5E8] text-studio-amber',
                      )}
                    >
                      {t.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-ink-600">{t.description}</p>
                  <div className="flex items-center justify-between text-[10px] text-ink-400 font-mono">
                    <span>
                      {t.memberName} · {t.category} · {t.priority}
                    </span>
                    {canManageHrms && t.status !== 'RESOLVED' && (
                      <div className="flex gap-1.5">
                        {t.status === 'OPEN' && (
                          <button
                            type="button"
                            onClick={() => void handleResolveTicket(t.id, 'IN_PROGRESS')}
                            className="rounded border border-paper-300 bg-white px-2 py-0.5 text-ink-700"
                          >
                            Start
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleResolveTicket(t.id, 'RESOLVED')}
                          className="inline-flex items-center gap-0.5 rounded bg-studio-emerald px-2 py-0.5 text-white"
                        >
                          <Check className="h-2.5 w-2.5" />
                          Resolve
                        </button>
                      </div>
                    )}
                  </div>
                  {t.resolutionNote && (
                    <p className="text-[11px] text-studio-emerald pt-1 border-t border-paper-200">
                      Resolution: {t.resolutionNote}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Policy Reader Modal */}
      {viewingPolicy && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900/40 p-2.5 sm:p-4">
          <div className="w-full max-w-lg max-h-[90dvh] flex flex-col rounded-xl border border-paper-300 bg-white shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-paper-200 bg-paper-50 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-ink-900">{viewingPolicy.title}</h3>
                <p className="font-mono text-[10px] text-ink-400">
                  {viewingPolicy.category} · v{viewingPolicy.version} · Effective{' '}
                  {viewingPolicy.effectiveDate}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingPolicy(null)}
                className="rounded p-1 text-ink-400 hover:bg-paper-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 max-h-[65vh] overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-ink-800">
              {viewingPolicy.content}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
