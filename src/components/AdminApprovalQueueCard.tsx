import React, { useMemo, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  Clock,
  Phone,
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
}

export const AdminApprovalQueueCard: React.FC<AdminApprovalQueueCardProps> = ({
  requests,
  managedUsers,
  onApproveRequest,
  onRejectRequest
}) => {
  const [filter, setFilter] = useState<'pending' | 'approved' | 'rejected' | 'all'>('pending');
  const [zoomReceipt, setZoomReceipt] = useState<string | null>(null);

  const userById = useMemo(() => {
    const map = new Map<string, ManagedUser>();
    for (const u of managedUsers) {
      map.set(u.id, u);
    }
    return map;
  }, [managedUsers]);

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    for (const r of requests) {
      if (r.status === 'pending') pending += 1;
      else if (r.status === 'approved') approved += 1;
      else if (r.status === 'rejected') rejected += 1;
    }
    return { pending, approved, rejected, all: requests.length };
  }, [requests]);

  const filteredRequests = useMemo(() => {
    if (filter === 'all') return requests;
    return requests.filter((r) => r.status === filter);
  }, [filter, requests]);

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

        {/* Filter Pills */}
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
                      <span>{member?.fullName || 'Member'}</span>
                      <span className="font-mono text-[11px] text-[#3f5949]">({req.userId})</span>
                      {member?.phone && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5c7264]">
                          <Phone className="w-3 h-3" />
                          {member.phone}
                        </span>
                      )}
                    </div>

                    <p className="text-[11px] text-[#4b6355]">
                      <strong>{req.method}</strong> · {req.date || 'Just now'}
                    </p>

                    {(req.reference || req.orderId) && (
                      <p className="text-[10.5px] font-mono text-[#14532d] bg-white/80 border border-[#dce6de] rounded-lg px-2 py-1 truncate">
                        {req.orderId ? `Order: ${req.orderId} · ` : ''}
                        {req.reference ? `Ref: ${req.reference}` : ''}
                      </p>
                    )}
                  </div>
                </div>

                {/* Big Clear Action Buttons */}
                {isPending && (
                  <div className="flex sm:flex-col items-stretch gap-2 shrink-0 min-w-[160px]">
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
                  </div>
                )}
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
