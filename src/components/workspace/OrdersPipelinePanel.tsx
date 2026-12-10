import React, { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Package, ShieldAlert, Truck } from 'lucide-react';
import { GlassBadge, GlassButton, GlassCard } from '../ui/GlassUI';
import { useApp } from '../../contexts/AppContext';
import { bilingual } from '../../lib/i18n';
import type { ShopState } from '../../lib/types';
import { ORDER_TRANSITIONS, formatBdt, type OrderStatus } from '../../../shared/domain';

const ALL_STATUSES: Array<'ALL' | OrderStatus> = [
  'ALL',
  'DRAFT',
  'PENDING_APPROVAL',
  'CONFIRMED',
  'PACKED',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
  'RETURNED',
];

function toneForStatus(status: OrderStatus) {
  if (status === 'DELIVERED') return 'green' as const;
  if (status === 'CANCELLED' || status === 'RETURNED') return 'red' as const;
  if (status === 'DRAFT' || status === 'PENDING_APPROVAL') return 'amber' as const;
  return 'neutral' as const;
}

export const OrdersPipelinePanel: React.FC<{
  state: ShopState;
  onRefresh: () => Promise<void>;
}> = ({ state, onRefresh }) => {
  const { lang, user, enterDemoRole } = useApp();
  const [filter, setFilter] = useState<'ALL' | OrderStatus>('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const filtered = useMemo(
    () => state.orders.filter((o) => (filter === 'ALL' ? true : o.status === filter)),
    [state.orders, filter]
  );

  const handleTransition = async (orderId: string, nextStatus: OrderStatus) => {
    setErrorMsg('');
    setStatusMsg('');
    setBusyId(orderId);
    try {
      if (!user || (user.role !== 'owner' && user.role !== 'staff')) {
        await enterDemoRole('user');
      }
      const res = await fetch('/api/orders?action=transition', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ order_id: orderId, next_status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(lang === 'bn' ? data.errorBn || data.error : data.error);
        await onRefresh();
        return;
      }
      setStatusMsg(`Order ${data.order.order_code} moved to ${data.order.status}.`);
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <GlassCard className="flex flex-wrap items-center gap-2 p-3">
        {ALL_STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setFilter(s)}
            className={`min-h-[36px] rounded-xl px-3 py-1 text-xs font-bold ds-transition ${
              filter === s
                ? 'bg-[#006A4E] text-white'
                : 'bg-white/75 text-[#17251E] border border-white/60 hover:bg-white'
            }`}
          >
            {s}
          </button>
        ))}
      </GlassCard>

      {errorMsg && (
        <div role="alert" className="glass-surface border-[#DC2626]/40 bg-[#FEE2E2]/90 p-3 text-sm font-semibold text-[#7F1D1D] flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {statusMsg && (
        <div role="status" className="glass-surface border-[#15803D]/35 bg-[#DCFCE7]/90 p-3 text-sm font-semibold text-[#14532D] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {filtered.map((order) => {
          const customer = state.customers.find((c) => c.id === order.customer_id);
          const items = state.order_items.filter((it) => it.order_id === order.id);
          const payment = state.payments.find((p) => p.order_id === order.id);
          const shipment = state.shipments.find((s) => s.order_id === order.id);
          const nextStates = ORDER_TRANSITIONS[order.status] || [];

          return (
            <GlassCard key={order.id} strong className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-extrabold text-[#17251E]">{order.order_code}</h3>
                    <GlassBadge tone={toneForStatus(order.status)}>{order.status}</GlassBadge>
                  </div>
                  <p className="mt-0.5 text-xs text-[#5B6B62]">
                    {customer?.name} · {customer?.phone} · {customer?.zone}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-lg font-extrabold text-[#006A4E]">{formatBdt(order.total_bdt)}</p>
                  <p className="text-[11px] text-[#5B6B62]">
                    Sub {formatBdt(order.subtotal_bdt)} + Del {formatBdt(order.delivery_charge_bdt)}
                  </p>
                </div>
              </div>

              <ul className="space-y-1 rounded-xl bg-white/75 p-2.5 text-xs">
                {items.map((it) => {
                  const v = state.variants.find((vr) => vr.id === it.variant_id);
                  const p = v ? state.products.find((pr) => pr.id === v.product_id) : null;
                  return (
                    <li key={it.id} className="flex items-center justify-between">
                      <span>
                        <Package className="mr-1 inline h-3.5 w-3.5 text-[#006A4E]" />
                        {p?.name_en} ({v?.color} {v?.size}) × {it.qty}
                      </span>
                      <span className="font-bold">{formatBdt(it.qty * it.unit_price_bdt)}</span>
                    </li>
                  );
                })}
              </ul>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap gap-1.5">
                  <GlassBadge tone={payment?.status === 'PAID' ? 'green' : payment?.status === 'PARTIAL' ? 'amber' : 'neutral'}>
                    Pay: {payment?.status || 'UNPAID'} ({formatBdt(payment?.amount_bdt || 0)})
                  </GlassBadge>
                  <GlassBadge tone="neutral">
                    <Truck className="h-3 w-3" />
                    {shipment?.courier.replace('sandbox_', 'SBX ')} · {shipment?.tracking_code}
                  </GlassBadge>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 border-t border-[#17251E]/10 pt-2">
                {nextStates.map((ns) => (
                  <GlassButton
                    key={ns}
                    size="sm"
                    variant={ns === 'CANCELLED' ? 'danger' : 'primary'}
                    disabled={busyId === order.id}
                    onClick={() => void handleTransition(order.id, ns)}
                  >
                    <ArrowRight className="h-3.5 w-3.5" />
                    {ns}
                  </GlassButton>
                ))}
                {order.status === 'DELIVERED' && (
                  <GlassButton
                    size="sm"
                    variant="glass"
                    disabled={busyId === order.id}
                    onClick={() => void handleTransition(order.id, 'PACKED')}
                    title="Demonstrate state machine rejection for DELIVERED → PACKED"
                  >
                    {bilingual(lang, 'অবৈধ ধাপ পরীক্ষা (→ PACKED)', 'Test Invalid (→ PACKED)')}
                  </GlassButton>
                )}
              </div>
            </GlassCard>
          );
        })}
      </div>
    </div>
  );
};
