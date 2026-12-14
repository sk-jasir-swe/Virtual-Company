'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Download,
  Play,
  Printer,
  RefreshCw,
  Settings,
  Wallet,
  X,
} from 'lucide-react';
import {
  DEFAULT_HRMS_SETTINGS,
  type CompanyDTO,
  type CompanyHrmsSettings,
  type PayrollRecordDTO,
  type PayrollStatus,
} from '@vo/shared';
import { cn } from '@/lib/cn';
import { downloadCsv } from '@/lib/csvExport';
import { formatCurrency } from './HrmsPeopleOrgPanel';

interface HrmsPayrollPanelProps {
  company: CompanyDTO | null;
  canManageHrms: boolean;
  onCompanyUpdated: (company: CompanyDTO) => void;
  onFlash: (tone: 'ok' | 'err', text: string) => void;
}

const STATUS_STYLE: Record<PayrollStatus, string> = {
  DRAFT: 'border-[#E8D0AC] bg-[#FDF5E8] text-studio-amber',
  APPROVED: 'border-[#D4DCE8] bg-[#F1F5FA] text-[#355A8A]',
  PAID: 'border-[#C1DFCE] bg-[#ECF6F0] text-studio-emerald',
};

export function HrmsPayrollPanel({
  company,
  canManageHrms,
  onCompanyUpdated,
  onFlash,
}: HrmsPayrollPanelProps) {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [records, setRecords] = useState<PayrollRecordDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [activePayslip, setActivePayslip] = useState<PayrollRecordDTO | null>(null);
  const [showSettings, setShowSettings] = useState(false);

  const initialHrms = company?.settings?.hrms ?? DEFAULT_HRMS_SETTINGS;
  const [currency, setCurrency] = useState<CompanyHrmsSettings['currency']>(initialHrms.currency);
  const [payCycleDay, setPayCycleDay] = useState(initialHrms.payCycleDay);
  const [workingDaysPerMonth, setWorkingDaysPerMonth] = useState(initialHrms.workingDaysPerMonth);
  const [defaultPfPercent, setDefaultPfPercent] = useState(initialHrms.defaultPfPercent);
  const [defaultProfessionalTax, setDefaultProfessionalTax] = useState(
    initialHrms.defaultProfessionalTax,
  );
  const [quotas, setQuotas] = useState(initialHrms.leaveQuotas);
  const [savingSettings, setSavingSettings] = useState(false);

  const loadPayroll = useCallback(async (targetMonth: string) => {
    setLoading(true);
    try {
      const url = canManageHrms
        ? `/api/hrms/payroll?month=${encodeURIComponent(targetMonth)}`
        : '/api/hrms/payroll';
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setRecords((data.records ?? []) as PayrollRecordDTO[]);
      }
    } finally {
      setLoading(false);
    }
  }, [canManageHrms]);

  useEffect(() => {
    void loadPayroll(month);
  }, [month, loadPayroll]);

  async function handleGeneratePayroll() {
    if (running) return;
    setRunning(true);
    try {
      const res = await fetch('/api/hrms/payroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month }),
      });
      const data = await res.json();
      if (!res.ok) {
        onFlash('err', data.error ?? 'Failed to run payroll');
        return;
      }
      onFlash(
        'ok',
        `Payroll generated for ${data.generatedCount} employee(s)${data.skippedPaidCount ? ` (${data.skippedPaidCount} already paid)` : ''}`,
      );
      void loadPayroll(month);
    } finally {
      setRunning(false);
    }
  }

  async function handleStatusChange(rec: PayrollRecordDTO, nextStatus: PayrollStatus) {
    const prev = records;
    setRecords((curr) =>
      curr.map((r) =>
        r.id === rec.id
          ? {
              ...r,
              status: nextStatus,
              paidAt: nextStatus === 'PAID' ? new Date().toISOString() : r.paidAt,
            }
          : r,
      ),
    );
    onFlash('ok', `Payroll marked ${nextStatus}`);
    const res = await fetch('/api/hrms/payroll', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: rec.id, status: nextStatus }),
    });
    if (!res.ok) {
      setRecords(prev);
      onFlash('err', 'Failed to update payroll status');
    }
  }

  async function handleQuickBonus(rec: PayrollRecordDTO) {
    const raw = window.prompt(
      `Enter monthly bonus amount (${rec.currency}) for ${rec.member?.fullName ?? 'Employee'}:`,
      String(rec.bonus),
    );
    if (raw === null) return;
    const bonus = Number(raw);
    if (!Number.isFinite(bonus) || bonus < 0) return;
    const res = await fetch('/api/hrms/payroll', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: rec.id, bonus }),
    });
    if (res.ok) {
      onFlash('ok', 'Bonus updated & net pay recalculated');
      void loadPayroll(month);
    }
  }

  async function handleSaveHrmsSettings(e: FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await fetch('/api/admin/company', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          settings: {
            hrms: {
              currency,
              payCycleDay,
              workingDaysPerMonth,
              defaultPfPercent,
              defaultProfessionalTax,
              leaveQuotas: quotas,
            },
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onFlash('err', data.error ?? 'Failed to save HRMS payroll & leave settings');
        return;
      }
      if (data.company) onCompanyUpdated(data.company as CompanyDTO);
      onFlash('ok', 'Payroll & Annual Leave Quota settings saved');
      setShowSettings(false);
    } finally {
      setSavingSettings(false);
    }
  }

  const totalGross = records.reduce((s, r) => s + r.grossPay, 0);
  const totalNet = records.reduce((s, r) => s + r.netPay, 0);
  const totalDeductions = records.reduce((s, r) => s + r.totalDeductions, 0);
  const paidCount = records.filter((r) => r.status === 'PAID').length;
  const activeCurrency = company?.settings?.hrms?.currency ?? 'INR';

  function handleExportPayrollCsv() {
    if (records.length === 0) return;
    downloadCsv(
      `payroll-${month}.csv`,
      [
        'Month',
        'Employee Name',
        'Employee Code',
        'Job Title',
        'Department',
        'Currency',
        'Basic',
        'HRA',
        'Special Allowance',
        'Bonus',
        'Gross Pay',
        'PF Deduction',
        'Tax Deduction',
        'LOP Days',
        'LOP Deduction',
        'Other Deductions',
        'Total Deductions',
        'Net Pay',
        'Status',
        'Paid At',
      ],
      records.map((r) => [
        r.month,
        r.member?.fullName ?? '',
        r.member?.employeeCode ?? '',
        r.member?.jobTitle ?? '',
        r.member?.departmentName ?? '',
        r.currency,
        r.basicPay,
        r.hraPay,
        r.specialAllowance,
        r.bonus,
        r.grossPay,
        r.pfDeduction,
        r.taxDeduction,
        r.lopDays,
        r.lopDeduction,
        r.otherDeductions,
        r.totalDeductions,
        r.netPay,
        r.status,
        r.paidAt ? new Date(r.paidAt).toISOString().slice(0, 10) : '',
      ]),
    );
    onFlash('ok', `Exported ${records.length} payroll record(s) to CSV`);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-paper-300 bg-white p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Wallet className="h-4 w-4 text-studio-emerald" />
          <div>
            <h2 className="text-sm font-semibold text-ink-900">
              {canManageHrms ? 'Payroll Run & Payslip Generator' : 'My Monthly Payslips'}
            </h2>
            <p className="text-[11px] text-ink-500">
              Attendance &amp; unpaid leaves automatically calculate LOP deductions. Print or save
              clean PDF payslips anytime.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManageHrms && (
            <>
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="rounded-md border border-paper-300 bg-paper-50 px-2.5 py-1.5 font-mono text-xs text-ink-900"
              />
              <button
                type="button"
                onClick={() => setShowSettings((s) => !s)}
                className="inline-flex items-center gap-1.5 rounded-md border border-paper-300 bg-white px-3 py-1.5 text-xs font-medium text-ink-800 hover:bg-paper-100"
              >
                <Settings className="h-3.5 w-3.5" />
                Payroll &amp; Leave Quotas
              </button>
              <button
                type="button"
                disabled={running}
                onClick={() => void handleGeneratePayroll()}
                className="inline-flex items-center gap-1.5 rounded-md bg-ink-900 px-3.5 py-1.5 text-xs font-medium text-paper-50 hover:bg-ink-700 disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" />
                {running ? 'Calculating...' : `Run Payroll (${month})`}
              </button>
            </>
          )}
          <button
            type="button"
            disabled={records.length === 0}
            onClick={handleExportPayrollCsv}
            title="Download payroll register as CSV"
            className="inline-flex items-center gap-1.5 rounded-md border border-paper-300 bg-white px-2.5 py-1.5 text-xs font-medium text-ink-800 hover:bg-paper-100 disabled:opacity-45"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => void loadPayroll(month)}
            className="rounded-md border border-paper-300 bg-paper-50 p-1.5 text-ink-600 hover:bg-paper-200"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
          </button>
        </div>
      </div>

      {/* Collapsible Payroll & Leave Quotas Settings */}
      {canManageHrms && showSettings && (
        <form
          onSubmit={handleSaveHrmsSettings}
          className="rounded-lg border border-paper-300 bg-white p-5 space-y-4"
        >
          <h3 className="text-xs font-semibold text-ink-900">
            Payroll Defaults &amp; Annual Leave Quotas
          </h3>
          <div className="grid sm:grid-cols-5 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-ink-700 mb-1">Currency</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CompanyHrmsSettings['currency'])}
                className="w-full rounded border border-paper-300 bg-paper-50 px-2 py-1.5 text-xs"
              >
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-ink-700 mb-1">
                Payday (Day of Month)
              </label>
              <input
                type="number"
                min={1}
                max={31}
                value={payCycleDay}
                onChange={(e) => setPayCycleDay(Number(e.target.value))}
                className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-ink-700 mb-1">
                Working Days / Mo
              </label>
              <input
                type="number"
                min={15}
                max={31}
                value={workingDaysPerMonth}
                onChange={(e) => setWorkingDaysPerMonth(Number(e.target.value))}
                className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-ink-700 mb-1">
                Default PF (%)
              </label>
              <input
                type="number"
                min={0}
                max={30}
                value={defaultPfPercent}
                onChange={(e) => setDefaultPfPercent(Number(e.target.value))}
                className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-ink-700 mb-1">
                Prof. Tax ({currency})
              </label>
              <input
                type="number"
                min={0}
                value={defaultProfessionalTax}
                onChange={(e) => setDefaultProfessionalTax(Number(e.target.value))}
                className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-mono"
              />
            </div>
          </div>

          <div className="border-t border-paper-200 pt-3">
            <p className="font-mono text-[10px] uppercase text-ink-500 mb-2">
              Annual Leave Quotas (Days / Year)
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {(['CASUAL', 'SICK', 'EARNED', 'WFH', 'UNPAID'] as const).map((lt) => (
                <div key={lt}>
                  <label className="block text-[11px] font-medium text-ink-700 mb-1">{lt}</label>
                  <input
                    type="number"
                    min={0}
                    max={365}
                    value={quotas[lt]}
                    onChange={(e) =>
                      setQuotas((prev) => ({ ...prev, [lt]: Number(e.target.value) }))
                    }
                    className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowSettings(false)}
              className="rounded border border-paper-300 bg-white px-3 py-1.5 text-xs text-ink-700"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={savingSettings}
              className="rounded bg-ink-900 px-4 py-1.5 text-xs font-medium text-paper-50 hover:bg-ink-700 disabled:opacity-50"
            >
              {savingSettings ? 'Saving...' : 'Save HRMS Settings'}
            </button>
          </div>
        </form>
      )}

      {/* Summary KPIs */}
      {canManageHrms && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-lg border border-paper-300 bg-white p-3.5">
            <p className="font-mono text-[10px] uppercase text-ink-400">Total Gross</p>
            <p className="mt-1 font-mono text-lg font-semibold text-ink-900">
              {formatCurrency(totalGross, activeCurrency)}
            </p>
          </div>
          <div className="rounded-lg border border-paper-300 bg-white p-3.5">
            <p className="font-mono text-[10px] uppercase text-ink-400">Deductions + LOP</p>
            <p className="mt-1 font-mono text-lg font-semibold text-studio-brick">
              {formatCurrency(totalDeductions, activeCurrency)}
            </p>
          </div>
          <div className="rounded-lg border border-paper-300 bg-white p-3.5">
            <p className="font-mono text-[10px] uppercase text-ink-400">Net Payout</p>
            <p className="mt-1 font-mono text-lg font-semibold text-studio-emerald">
              {formatCurrency(totalNet, activeCurrency)}
            </p>
          </div>
          <div className="rounded-lg border border-paper-300 bg-white p-3.5">
            <p className="font-mono text-[10px] uppercase text-ink-400">Paid Slips</p>
            <p className="mt-1 font-mono text-lg font-semibold text-ink-900">
              {paidCount} / {records.length}
            </p>
          </div>
        </div>
      )}

      {/* Payroll Table */}
      <div className="rounded-lg border border-paper-300 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-paper-50 border-b border-paper-300 font-mono text-[10px] uppercase text-ink-500">
              <tr>
                <th className="sticky-col bg-paper-50 px-3 sm:px-4 py-2">
                  {canManageHrms ? 'Employee' : 'Month'}
                </th>
                <th className="px-3 py-2 whitespace-nowrap">Attendance / LOP</th>
                <th className="px-3 py-2 whitespace-nowrap">Gross</th>
                <th className="px-3 py-2 whitespace-nowrap">Deductions</th>
                <th className="px-3 py-2 whitespace-nowrap">Net Pay</th>
                <th className="px-3 py-2 whitespace-nowrap">Status</th>
                <th className="px-4 py-2 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-paper-200">
              {records.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-ink-400">
                    {loading
                      ? 'Loading payroll...'
                      : canManageHrms
                        ? `No payroll run yet for ${month}. Set employee salaries in People & HR Master, then click "Run Payroll".`
                        : 'No payslips generated yet.'}
                  </td>
                </tr>
              ) : (
                records.map((rec) => (
                  <tr key={rec.id} className="hover:bg-paper-50/70">
                    <td className="sticky-col bg-white px-3 sm:px-4 py-2.5 whitespace-nowrap">
                      {canManageHrms ? (
                        <div>
                          <p className="font-medium text-ink-900">
                            {rec.member?.fullName ?? 'Employee'}
                          </p>
                          <p className="text-[10.5px] text-ink-500">
                            {rec.member?.employeeCode ? `${rec.member.employeeCode} · ` : ''}
                            {rec.member?.jobTitle ?? ''}
                          </p>
                        </div>
                      ) : (
                        <span className="font-mono font-semibold text-ink-900">{rec.month}</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[10.5px] text-ink-600">
                      <div>
                        {rec.presentDays}P · {rec.halfDays}H · {rec.unpaidLeaveDays}UL
                      </div>
                      {rec.lopDays > 0 && (
                        <div className="text-studio-brick">LOP: {rec.lopDays}d</div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-ink-800">
                      {formatCurrency(rec.grossPay, rec.currency)}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-studio-brick">
                      -{formatCurrency(rec.totalDeductions, rec.currency)}
                    </td>
                    <td className="px-3 py-2.5 font-mono font-semibold text-studio-emerald">
                      {formatCurrency(rec.netPay, rec.currency)}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={cn(
                          'inline-flex rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium',
                          STATUS_STYLE[rec.status],
                        )}
                      >
                        {rec.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {canManageHrms && rec.status !== 'PAID' && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleQuickBonus(rec)}
                              className="rounded border border-paper-300 bg-white px-2 py-1 text-[10.5px] text-ink-700 hover:bg-paper-100"
                            >
                              +Bonus
                            </button>
                            {rec.status === 'DRAFT' && (
                              <button
                                type="button"
                                onClick={() => void handleStatusChange(rec, 'APPROVED')}
                                className="rounded border border-[#D4DCE8] bg-[#F1F5FA] px-2 py-1 text-[10.5px] font-medium text-[#355A8A]"
                              >
                                Approve
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleStatusChange(rec, 'PAID')}
                              className="inline-flex items-center gap-1 rounded bg-studio-emerald px-2 py-1 text-[10.5px] font-medium text-white hover:opacity-90"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              Mark Paid
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => setActivePayslip(rec)}
                          className="inline-flex items-center gap-1 rounded border border-paper-300 bg-paper-50 px-2 py-1 text-[10.5px] font-medium text-ink-800 hover:bg-paper-200"
                        >
                          <Printer className="h-3 w-3" />
                          Payslip
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Printable PDF Payslip Modal */}
      {activePayslip && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900/50 p-2.5 sm:p-4 print:static print:bg-white print:p-0">
          <div className="w-full max-w-xl max-h-[92dvh] overflow-y-auto rounded-xl border border-paper-300 bg-white shadow-xl print:max-h-none print:overflow-visible print:border-0 print:shadow-none">
            <div className="sticky top-0 px-4 sm:px-5 py-3.5 border-b border-paper-200 bg-paper-50 flex items-center justify-between gap-2 print:hidden">
              <span className="font-mono text-[11px] uppercase text-ink-600">
                Payslip Preview · {activePayslip.month}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded bg-ink-900 px-3 py-1.5 text-xs font-medium text-paper-50 hover:bg-ink-700"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print / Save PDF
                </button>
                <button
                  type="button"
                  onClick={() => setActivePayslip(null)}
                  className="rounded p-1 text-ink-400 hover:bg-paper-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-6 space-y-5 text-xs">
              <div className="flex items-start justify-between border-b border-paper-300 pb-4">
                <div>
                  <h3 className="text-base font-bold text-ink-900">
                    {company?.name ?? 'Company'}
                  </h3>
                  <p className="text-[11px] text-ink-500">
                    Salary Statement for Pay Period {activePayslip.month}
                  </p>
                </div>
                <span
                  className={cn(
                    'rounded border px-2 py-0.5 font-mono text-[10px] font-semibold',
                    STATUS_STYLE[activePayslip.status],
                  )}
                >
                  {activePayslip.status}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-2.5 sm:gap-3 rounded-md border border-paper-200 bg-paper-50 p-3 text-[11px]">
                <div>
                  <span className="text-ink-400">Employee:</span>{' '}
                  <strong className="text-ink-900">{activePayslip.member?.fullName ?? '—'}</strong>
                </div>
                <div>
                  <span className="text-ink-400">Code:</span>{' '}
                  <strong className="font-mono text-ink-900">
                    {activePayslip.member?.employeeCode ?? '—'}
                  </strong>
                </div>
                <div>
                  <span className="text-ink-400">Designation:</span>{' '}
                  <span className="text-ink-800">{activePayslip.member?.jobTitle ?? '—'}</span>
                </div>
                <div>
                  <span className="text-ink-400">Department:</span>{' '}
                  <span className="text-ink-800">
                    {activePayslip.member?.departmentName ?? 'General'}
                  </span>
                </div>
                <div>
                  <span className="text-ink-400">Bank A/C:</span>{' '}
                  <span className="font-mono text-ink-800">
                    {activePayslip.member?.bankAccountMasked || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-ink-400">PAN / Tax ID:</span>{' '}
                  <span className="font-mono text-ink-800">
                    {activePayslip.member?.panMasked || '—'}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-4">
                <div className="rounded border border-paper-200 p-3 space-y-1.5">
                  <p className="font-mono text-[10px] uppercase text-ink-400 pb-1 border-b border-paper-200">
                    Earnings
                  </p>
                  <div className="flex justify-between">
                    <span>Basic Salary</span>
                    <span className="font-mono">
                      {formatCurrency(activePayslip.basicPay, activePayslip.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>HRA</span>
                    <span className="font-mono">
                      {formatCurrency(activePayslip.hraPay, activePayslip.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Special Allowance</span>
                    <span className="font-mono">
                      {formatCurrency(activePayslip.specialAllowance, activePayslip.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Bonus / Variable</span>
                    <span className="font-mono">
                      {formatCurrency(activePayslip.bonus, activePayslip.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between font-semibold pt-1.5 border-t border-paper-200">
                    <span>Gross Earnings</span>
                    <span className="font-mono">
                      {formatCurrency(activePayslip.grossPay, activePayslip.currency)}
                    </span>
                  </div>
                </div>

                <div className="rounded border border-paper-200 p-3 space-y-1.5">
                  <p className="font-mono text-[10px] uppercase text-ink-400 pb-1 border-b border-paper-200">
                    Deductions
                  </p>
                  <div className="flex justify-between">
                    <span>Provident Fund (PF)</span>
                    <span className="font-mono">
                      {formatCurrency(activePayslip.pfDeduction, activePayslip.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Tax / TDS</span>
                    <span className="font-mono">
                      {formatCurrency(activePayslip.taxDeduction, activePayslip.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>LOP ({activePayslip.lopDays}d)</span>
                    <span className="font-mono">
                      {formatCurrency(activePayslip.lopDeduction, activePayslip.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Other Deductions</span>
                    <span className="font-mono">
                      {formatCurrency(activePayslip.otherDeductions, activePayslip.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between font-semibold text-studio-brick pt-1.5 border-t border-paper-200">
                    <span>Total Deductions</span>
                    <span className="font-mono">
                      {formatCurrency(activePayslip.totalDeductions, activePayslip.currency)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-[#C1DFCE] bg-[#ECF6F0] px-4 py-3 flex items-center justify-between">
                <div>
                  <p className="font-mono text-[10px] uppercase text-studio-emerald">
                    Net Take-Home Pay
                  </p>
                  <p className="text-[11px] text-ink-600">
                    Attendance: {activePayslip.presentDays} Present · {activePayslip.halfDays} Half
                    Day · {activePayslip.workingDays} Working Days
                  </p>
                </div>
                <p className="font-mono text-xl font-bold text-studio-emerald">
                  {formatCurrency(activePayslip.netPay, activePayslip.currency)}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
