import React, { useMemo, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  Clock,
  Copy,
  Phone,
  Search,
  Trash2,
  X,
  XCircle,
  ZoomIn
} from 'lucide-react';
import type { DepositWithdrawRequest, ManagedUser } from '../types/rgf';

interface AdminApprovalQueueCardProps {
  requests: DepositWithdrawRequest[];
  managedUsers: ManagedUser[];
  onApproveRequest: (id: string) => void;
  onRejectRequest: (id: string) => void;
  onDeleteRequest?: (id: string) => void;
  serverUnlocked?: boolean;
  serverReachable?: boolean;
  onRequestServerUnlock?: () => void;
  onCopyText?: (text: string, label: string) => void;
  controlledStatusFilter?: 'pending' | 'approved' | 'rejected' | 'all';
  onStatusFilterChange?: (status: 'pending' | 'approved' | 'rejected' | 'all') => void;
  controlledTypeFilter?: 'all' | 'deposit' | 'withdraw';
  onTypeFilterChange?: (type: 'all' | 'deposit' | 'withdraw') => void;
}

export const AdminApprovalQueueCard: React.FC<AdminApprovalQueueCardProps> = ({
  requests,
  managedUsers,
  onApproveRequest,
  onRejectRequest,
  onDeleteRequest,
  serverUnlocked = true,
  serverReachable = true,
  onRequestServerUnlock,
  onCopyText,
  controlledStatusFilter,
  onStatusFilterChange,
  controlledTypeFilter,
  onTypeFilterChange
}) => {
  const [internalFilter, setInternalFilter] = useState<'pending' | 'approved' | 'rejected' | 'all'>('pending');
  const [internalTypeFilter, setInternalTypeFilter] = useState<'all' | 'deposit' | 'withdraw'>('all');
  const filter = controlledStatusFilter ?? internalFilter;
  const setFilter = (next: 'pending' | 'approved' | 'rejected' | 'all') => {
    setInternalFilter(next);
    onStatusFilterChange?.(next);
  };
  const typeFilter = controlledTypeFilter ?? internalTypeFilter;
  const setTypeFilter = (next: 'all' | 'deposit' | 'withdraw') => {
    setInternalTypeFilter(next);
    onTypeFilterChange?.(next);
  };
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [zoomReceipt, setZoomReceipt] = useState<string | null>(null);
  const [confirmDeleteReqId, setConfirmDeleteReqId] = useState<string | null>(null);

  const userById = useMemo(() => {
    const map = new Map<string, ManagedUser>();
    for (const u of managedUsers) {
      map.set(u.id, u);
    }
    return map;
  }, [managedUsers]);

  const counts = useMemo(() => {
    let pending = 0;
    let pendingDeposits = 0;
    let pendingWithdraws = 0;
    let depositsTotal = 0;
    let withdrawsTotal = 0;
    let approved = 0;
    let rejected = 0;
    for (const r of requests) {
      if (r.type === 'deposit') depositsTotal += 1;
      else withdrawsTotal += 1;
      if (r.status === 'pending') {
        pending += 1;
        if (r.type === 'deposit') pendingDeposits += 1;
        else pendingWithdraws += 1;
      } else if (r.status === 'approved') approved += 1;
      else if (r.status === 'rejected') rejected += 1;
    }
    return {
      pending,
      pendingDeposits,
      pendingWithdraws,
      depositsTotal,
      withdrawsTotal,
      approved,
      rejected,
      all: requests.length
    };
  }, [requests]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests.filter((r) => {
      if (filter !== 'all' && r.status !== filter) return false;
      if (typeFilter !== 'all' && r.type !== typeFilter) return false;
      if (!q) return true;
      const member = userById.get(r.userId);
      return (
        r.userId.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q) ||
        (r.orderId || '').toLowerCase().includes(q) ||
        (r.reference || '').toLowerCase().includes(q) ||
        (r.method || '').toLowerCase().includes(q) ||
        (member?.fullName || r.userName || '').toLowerCase().includes(q) ||
        (member?.phone || r.userPhone || '').toLowerCase().includes(q)
      );
    });
  }, [filter, typeFilter, searchQuery, requests, userById]);

  const pendingTotalAmount = useMemo(
    () =>
      requests
        .filter((r) => r.status === 'pending')
        .reduce((sum, r) => sum + (Number(r.amount) || 0), 0),
    [requests]
  );

  return (
    <div
      id="admin-approval-queue"
      className={`bg-white rounded-2xl p-4 space-y-3.5 border-2 transition ${
        counts.pending > 0 ? 'border-[#f59e0b] shadow-sm' : 'border-[#cde0d1]'
      }`}
    >
      {/* Header & Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-[#e4ece6] pb-3">
        <div>
          <h2 className="text-sm sm:text-base font-extrabold text-[#132a1c] flex items-center gap-2 flex-wrap">
            <Clock
              className={`w-4 h-4 ${counts.pending > 0 ? 'text-[#d97706]' : 'text-[#16a34a]'}`}
            />
            <span>Deposit &amp; Withdrawal Approvals</span>
            {counts.pending > 0 && (
              <span className="px-2 py-0.5 rounded-lg bg-[#fef3c7] border border-[#f59e0b] text-[#92400e] text-[11px] font-extrabold tabular-nums">
                {counts.pending} Pending · RM {pendingTotalAmount.toFixed(2)}
              </span>
            )}
          </h2>
          <p className="text-[11px] text-[#5c7264] mt-0.5">
            Tap <strong>Approve</strong> to instantly credit deposit balance or confirm payout. Tap receipt photo to zoom.
          </p>
        </div>

        {/* Status Filter Buttons */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-extrabold">
          {(
            [
              { id: 'pending', label: `Pending (${counts.pending})`, activeCls: 'bg-[#f59e0b] text-white' },
              { id: 'approved', label: `Approved (${counts.approved})`, activeCls: 'bg-[#16a34a] text-white' },
              { id: 'rejected', label: `Rejected (${counts.rejected})`, activeCls: 'bg-[#dc2626] text-white' },
              { id: 'all', label: `All (${counts.all})`, activeCls: 'bg-[#14532d] text-white' }
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-2.5 py-1.5 rounded-lg transition whitespace-nowrap ${
                filter === tab.id
                  ? tab.activeCls
                  : 'bg-[#f1f5f2] text-[#3f5949] hover:bg-[#e2ece4]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Type Filter & Search Row */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-extrabold shrink-0">
          {(
            [
              { id: 'all', label: `All (${counts.all})` },
              { id: 'deposit', label: `Deposits (${counts.pendingDeposits} pending)` },
              { id: 'withdraw', label: `Withdraws (${counts.pendingWithdraws} pending)` }
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTypeFilter(t.id)}
              className={`px-2.5 py-1.5 rounded-lg border transition whitespace-nowrap tabular-nums ${
                typeFilter === t.id
                  ? 'bg-[#132a1c] text-white border-[#132a1c]'
                  : 'bg-white text-[#3f5949] border-[#cde0d1] hover:bg-[#f1f5f2]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-[#5c7264] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, ID, phone, reference..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#cde0d1] bg-[#f7f9f5] text-xs font-medium text-[#132a1c] placeholder:text-[#7c9082] focus:outline-none focus:border-[#16a34a]"
          />
        </div>
      </div>

      {!serverReachable && counts.pending > 0 && (
        <div className="bg-[#fef2f2] border border-[#f87171] rounded-xl px-3 py-2.5 text-[11px] font-bold text-[#991b1b]">
          {typeof window !== 'undefined' && window.location.hostname.includes('ais-pre-')
            ? 'Static Preview Link Detected: This preview URL has no live Cloud SQL server. Open the live Full-Stack Admin link (ais-dev) before approving so client phones receive deposit RM.'
            : `Backend API (/api) is not active on ${typeof window !== 'undefined' ? window.location.hostname : 'this domain'} yet. Push this latest build to GitHub & bind D1 "rgffarm-db" as "DB" in Cloudflare Pages settings.`}
        </div>
      )}
      {serverReachable && !serverUnlocked && counts.pending > 0 && (
        <div className="bg-[#fffbeb] border border-[#f59e0b] rounded-xl px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-[#92400e]">
          <span>
            Server Admin Password Required: Tapping Approve will prompt you to unlock Cloud SQL once so deposit RM immediately credits the client&apos;s phone.
          </span>
          {onRequestServerUnlock && (
            <button
              type="button"
              onClick={onRequestServerUnlock}
              className="px-3 py-1.5 rounded-lg bg-[#14532d] hover:bg-[#166534] text-white text-[11px] font-extrabold shrink-0"
            >
              Unlock Cloud SQL Now
            </button>
          )}
        </div>
      )}

      {/* Request Cards */}
      {filteredRequests.length === 0 ? (
        <div className="text-center py-6 bg-[#f7f9f5] rounded-xl border border-dashed border-[#cde0d1]">
          <p className="text-xs font-bold text-[#3f5949]">
            {filter === 'pending'
              ? 'All caught up! No pending deposit or withdrawal requests right now.'
              : `No ${filter} requests found.`}
          </p>
          {filter === 'pending' && counts.all > 0 && (
            <button
              type="button"
              onClick={() => setFilter('all')}
              className="mt-2 text-[11px] font-extrabold text-[#16a34a] hover:underline"
            >
              View all {counts.all} processed request(s)
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5 max-h-[480px] overflow-y-auto pr-0.5">
          {filteredRequests.map((req) => {
            const member = userById.get(req.userId);
            const isDeposit = req.type === 'deposit';
            const isPending = req.status === 'pending';

            return (
              <div
                key={req.id}
                className={`rounded-2xl p-3.5 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
                  isPending
                    ? isDeposit
                      ? 'bg-[#f0fdf4] border-[#86efac]'
                      : 'bg-[#fffbeb] border-[#fcd34d]'
                    : 'bg-[#f8faf8] border-[#dce6de]'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  {req.receiptImage ? (
                    <button
                      type="button"
                      onClick={() => setZoomReceipt(req.receiptImage || null)}
                      className="relative group w-16 h-16 rounded-xl overflow-hidden border-2 border-[#16a34a] shrink-0 bg-white"
                      title="Tap to zoom receipt"
                    >
                      <img
                        src={req.receiptImage}
                        alt={`Receipt for ${req.id}`}
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition">
                        <ZoomIn className="w-4 h-4" />
                      </span>
                    </button>
                  ) : (
                    <div
                      className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                        isDeposit
                          ? 'bg-[#dcfce7] text-[#15803d]'
                          : 'bg-[#fef3c7] text-[#b45309]'
                      }`}
                    >
                      {isDeposit ? (
                        <ArrowDownCircle className="w-5 h-5" />
                      ) : (
                        <ArrowUpCircle className="w-5 h-5" />
                      )}
                    </div>
                  )}

                  <div className="min-w-0 space-y-1 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wide ${
                          isDeposit
                            ? 'bg-[#16a34a] text-white'
                            : 'bg-[#d97706] text-white'
                        }`}
                      >
                        {isDeposit ? 'DEPOSIT' : 'WITHDRAW'}
                      </span>
                      <span className="text-base font-extrabold text-[#132a1c] tabular-nums">
                        RM {req.amount.toFixed(2)}
                      </span>
                      {!isPending && (
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase ${
                            req.status === 'approved'
                              ? 'bg-[#dcfce7] text-[#15803d]'
                              : 'bg-[#fee2e2] text-[#b91c1c]'
                          }`}
                        >
                          {req.status}
                        </span>
                      )}
                    </div>

                    <div className="text-xs font-extrabold text-[#14532d] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span>{member?.fullName || req.userName || 'Member'}</span>
                      <span className="font-mono text-[11px] text-[#3f5949]">({req.userId})</span>
                      {(member?.phone || req.userPhone) && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5c7264]">
                          <Phone className="w-3 h-3" />
                          {member?.phone || req.userPhone}
                        </span>
                      )}
                    </div>

                    <p className="text-[11px] text-[#4b6355]">
                      <strong>{req.method}</strong> · {req.date || 'Just now'}
                    </p>

                    {!isDeposit && (() => {
                      const boundList = Array.isArray(member?.boundAccounts) ? member!.boundAccounts! : [];
                      const matchedAcc =
                        boundList.find((b) =>
                          (req.method || '').toLowerCase().includes((b.gatewayName || '').toLowerCase())
                        ) || boundList[0];
                      if (!matchedAcc) return null;
                      return (
                        <div className="flex flex-wrap items-center justify-between gap-1.5 bg-white/90 border border-[#fcd34d] rounded-lg px-2 py-1 text-[10.5px] text-[#92400e]">
                          <span className="font-bold truncate">
                            Pay To: <span className="text-[#132a1c]">{matchedAcc.accountName}</span> ·{' '}
                            <span className="font-mono font-extrabold text-[#132a1c]">{matchedAcc.accountNumber}</span>
                            {matchedAcc.bankName ? ` (${matchedAcc.bankName})` : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(matchedAcc.accountNumber).catch(() => {});
                              onCopyText?.(matchedAcc.accountNumber, 'Account number copied!');
                            }}
                            className="px-1.5 py-0.5 rounded bg-[#fef3c7] hover:bg-[#fde68a] text-[#92400e] font-extrabold inline-flex items-center gap-1 shrink-0"
                          >
                            <Copy className="w-3 h-3" /> Copy
                          </button>
                        </div>
                      );
                    })()}

                    {(req.reference || req.orderId) && (
                      <p className="text-[10.5px] font-mono text-[#14532d] bg-white/80 border border-[#dce6de] rounded-lg px-2 py-1 truncate">
                        {req.orderId ? `Order: ${req.orderId} · ` : ''}
                        {req.reference ? `Ref: ${req.reference}` : ''}
                      </p>
                    )}
                  </div>
                </div>

                {/* Big Clear Action Buttons */}
                <div className="flex sm:flex-col items-stretch gap-2 shrink-0 min-w-[160px]">
                  {isPending && (
                    <>
                      <button
                        type="button"
                        onClick={() => onApproveRequest(req.id)}
                        className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] border-b-[3px] border-[#052e16] active:border-b active:translate-y-[1px] text-white font-extrabold text-xs inline-flex items-center justify-center gap-1.5 shadow-xs transition"
                      >
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>{isDeposit ? 'Approve & Add RM' : 'Approve Payout'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRejectRequest(req.id)}
                        className="min-h-[38px] px-4 py-1.5 rounded-xl bg-white hover:bg-[#fef2f2] border border-[#fca5a5] text-[#b91c1c] font-extrabold text-xs inline-flex items-center justify-center gap-1.5 transition"
                      >
                        <XCircle className="w-4 h-4 shrink-0" />
                        <span>Reject</span>
                      </button>
                    </>
                  )}
                  {onDeleteRequest &&
                    (confirmDeleteReqId === req.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteRequest(req.id);
                            setConfirmDeleteReqId(null);
                          }}
                          className="flex-1 min-h-[34px] px-2.5 py-1 rounded-lg bg-[#dc2626] hover:bg-[#b91c1c] text-white font-extrabold text-[11px] transition"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteReqId(null)}
                          className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#f1f5f9] text-[#334155] font-bold text-[11px]"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteReqId(req.id)}
                        className="min-h-[34px] px-3 py-1 rounded-xl bg-[#fef2f2] hover:bg-[#fee2e2] border border-[#fecaca] text-[#b91c1c] font-bold text-[11px] inline-flex items-center justify-center gap-1 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Delete Record</span>
                      </button>
                    ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Receipt Zoom Lightbox */}
      {zoomReceipt && (
        <div
          className="fixed inset-0 z-[90] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setZoomReceipt(null)}
        >
          <div
            className="relative max-w-lg w-full bg-white rounded-2xl overflow-hidden shadow-2xl border border-[#cde0d1]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#e4ece6]">
              <p className="text-xs font-extrabold text-[#132a1c]">Payment Receipt Proof</p>
              <button
                type="button"
                onClick={() => setZoomReceipt(null)}
                className="w-8 h-8 rounded-full hover:bg-[#edf4ee] flex items-center justify-center text-[#4b6355]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={zoomReceipt}
              alt="Payment receipt full view"
              className="w-full max-h-[75vh] object-contain bg-[#f8faf8]"
            />
          </div>
        </div>
      )}
    </div>
  );
};
