import React, { useState } from 'react';
import { Bot, CheckCircle2, CreditCard, ShieldAlert, Trash2 } from 'lucide-react';
import { GlassBadge, GlassButton, GlassCard } from '../ui/GlassUI';
import { useApp } from '../../contexts/AppContext';
import { bilingual, t } from '../../lib/i18n';
import type { ShopState } from '../../lib/types';
import { formatBdt } from '../../../shared/domain';

export const PaymentsLedgerPanel: React.FC<{
  state: ShopState;
  onRefresh: () => Promise<void>;
}> = ({ state, onRefresh }) => {
  const { lang, user, enterDemoRole } = useApp();
  const [phone, setPhone] = useState('01900001103'); // Sadia Rahman partial due
  const [amount, setAmount] = useState(1330);
  const [refCode, setRefCode] = useState('BKX-SBX-8821');
  const [proposal, setProposal] = useState<{
    matched_order_id: string | null;
    confidence: number;
    mismatch_reason: string | null;
    matched_order: { order_code: string; total_bdt: number; paid_so_far: number } | null;
    proposed_amount_bdt: number;
    proposed_reference: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const handleProposeMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      const res = await fetch('/api/gateway', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          intent: 'payments',
          phone,
          amount_bdt: Number(amount),
          reference: refCode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error);
        return;
      }
      setProposal({
        ...data.output,
        matched_order: data.matched_order,
        proposed_amount_bdt: data.proposed_amount_bdt,
        proposed_reference: data.proposed_reference,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleApproveMatch = async () => {
    if (!proposal?.matched_order_id || !proposal.matched_order) return;
    setBusy(true);
    setErr('');
    try {
      if (!user || (user.role !== 'owner' && user.role !== 'staff')) await enterDemoRole('user');
      const newPaid =
        Number(proposal.matched_order.paid_so_far || 0) + Number(proposal.proposed_amount_bdt);
      const total = Number(proposal.matched_order.total_bdt);
      const nextStatus = newPaid >= total ? 'PAID' : 'PARTIAL';

      const res = await fetch('/api/orders?action=payment_update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          order_id: proposal.matched_order_id,
          next_status: nextStatus,
          amount_bdt: Math.min(newPaid, total),
          reference: proposal.proposed_reference,
          method: 'bkash_sandbox',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error);
        return;
      }
      setMsg(
        `Payment reconciled atomically on ${proposal.matched_order.order_code}: status = ${data.payment.status} (${formatBdt(data.payment.amount_bdt)}).`
      );
      setProposal(null);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleDeletePayment = async (paymentId: string) => {
    setBusy(true);
    setErr('');
    try {
      const res = await fetch('/api/orders?action=delete_payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ payment_id: paymentId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error);
        await onRefresh();
        return;
      }
      setMsg('Payment deleted (Owner action).');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <GlassCard strong className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold text-[#17251E]">
              {bilingual(lang, 'স্যান্ডবক্স বিকাশ রিকনসিলিয়েশন লুপ', 'Payments Agent Reconciliation (SANDBOX bKash)')}
            </h2>
            <p className="text-xs text-[#5B6B62]">
              {bilingual(
                lang,
                'একটি স্যান্ডবক্স বিকাশ নোটিফিকেশন সিমুলেট করুন; এজেন্ট খোলা অর্ডারের সাথে মিল প্রস্তাব করবে এবং বিক্রেতার অনুমোদনের পরই পেমেন্ট আপডেট হবে।',
                'Simulate a sandbox bKash SMS notification; Payments Agent proposes a match by phone & due amount and waits for seller approval.'
              )}
            </p>
          </div>
          <GlassBadge tone="amber">{t(lang, 'fallbackBanner')}</GlassBadge>
        </div>

        <form onSubmit={handleProposeMatch} className="grid gap-3 sm:grid-cols-4">
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            aria-label="Sender phone"
            placeholder="01900001103"
            className="min-h-[44px] rounded-xl border border-[#17251E]/20 bg-white px-3 text-sm"
          />
          <input
            type="number"
            value={amount}
            onChange={(e) => setAmount(Number(e.target.value))}
            aria-label="Amount BDT"
            className="min-h-[44px] rounded-xl border border-[#17251E]/20 bg-white px-3 text-sm"
          />
          <input
            type="text"
            value={refCode}
            onChange={(e) => setRefCode(e.target.value)}
            aria-label="Sandbox reference"
            className="min-h-[44px] rounded-xl border border-[#17251E]/20 bg-white px-3 text-sm"
          />
          <GlassButton type="submit" variant="primary" disabled={busy}>
            <Bot className="h-4 w-4" />
            {bilingual(lang, 'ম্যাচ প্রস্তাব করুন', 'Propose Match')}
          </GlassButton>
        </form>

        {err && (
          <div role="alert" className="rounded-xl bg-[#FEE2E2] p-3 text-xs font-bold text-[#7F1D1D] flex items-center gap-2">
            <ShieldAlert className="h-4 w-4" />
            <span>{err}</span>
          </div>
        )}
        {msg && (
          <div role="status" className="rounded-xl bg-[#DCFCE7] p-3 text-xs font-bold text-[#14532D] flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" />
            <span>{msg}</span>
          </div>
        )}

        {proposal && (
          <div className="rounded-2xl border border-[#006A4E]/35 bg-white/85 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-extrabold text-[#17251E]">
                Matched Order: {proposal.matched_order?.order_code || 'None'}
              </span>
              <GlassBadge tone={proposal.matched_order_id ? 'green' : 'amber'}>
                Confidence {Math.round(proposal.confidence * 100)}%
              </GlassBadge>
            </div>
            {proposal.mismatch_reason && (
              <p className="text-xs font-semibold text-[#78350F]">{proposal.mismatch_reason}</p>
            )}
            <p className="text-xs text-[#5B6B62]">{t(lang, 'aiDisclaimer')}</p>
            {proposal.matched_order_id && (
              <GlassButton size="sm" variant="primary" disabled={busy} onClick={handleApproveMatch}>
                <CreditCard className="h-4 w-4" />
                {bilingual(lang, 'রিকনসিলিয়েশন অনুমোদন করুন', 'Approve Reconciliation')}
              </GlassButton>
            )}
          </div>
        )}
      </GlassCard>

      <GlassCard className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-[#17251E]/10 text-[#5B6B62]">
              <th className="py-2 pr-3">Order</th>
              <th className="py-2 pr-3">Buyer</th>
              <th className="py-2 pr-3">Method</th>
              <th className="py-2 pr-3">Total</th>
              <th className="py-2 pr-3">Paid</th>
              <th className="py-2 pr-3">Due</th>
              <th className="py-2 pr-3">Status</th>
              <th className="py-2">Ref / Actions</th>
            </tr>
          </thead>
          <tbody>
            {state.payments.map((pay) => {
              const ord = state.orders.find((o) => o.id === pay.order_id);
              const cust = ord ? state.customers.find((c) => c.id === ord.customer_id) : null;
              const due =
                ord && !['CANCELLED', 'RETURNED', 'DRAFT'].includes(ord.status) && pay.status !== 'REFUNDED'
                  ? Math.max(0, ord.total_bdt - pay.amount_bdt)
                  : 0;
              return (
                <tr key={pay.id} className="border-b border-[#17251E]/5">
                  <td className="py-2.5 pr-3 font-bold">{ord?.order_code}</td>
                  <td className="py-2.5 pr-3">{cust?.name}</td>
                  <td className="py-2.5 pr-3 uppercase">{pay.method}</td>
                  <td className="py-2.5 pr-3">{formatBdt(ord?.total_bdt || 0)}</td>
                  <td className="py-2.5 pr-3 font-bold text-[#006A4E]">{formatBdt(pay.amount_bdt)}</td>
                  <td className="py-2.5 pr-3 font-bold text-[#E63950]">{formatBdt(due)}</td>
                  <td className="py-2.5 pr-3">
                    <GlassBadge tone={pay.status === 'PAID' ? 'green' : pay.status === 'PARTIAL' ? 'amber' : 'neutral'}>
                      {pay.status}
                    </GlassBadge>
                  </td>
                  <td className="py-2.5 flex items-center gap-2">
                    <span className="font-mono text-[11px] text-[#5B6B62]">{pay.reference}</span>
                    <button
                      type="button"
                      title="Delete payment (Owner only — Staff gets 403)"
                      onClick={() => void handleDeletePayment(pay.id)}
                      className="rounded p-1 text-[#DC2626] hover:bg-[#FEE2E2]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </GlassCard>
    </div>
  );
};
