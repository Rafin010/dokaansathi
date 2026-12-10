import React, { useState } from 'react';
import { ArrowRight, Bot, Truck } from 'lucide-react';
import { GlassBadge, GlassButton, GlassCard } from '../ui/GlassUI';
import { useApp } from '../../contexts/AppContext';
import { bilingual } from '../../lib/i18n';
import type { ShopState } from '../../lib/types';
import { ORDER_TRANSITIONS, formatBdt, type CourierCode, type OrderStatus } from '../../../shared/domain';

export const DeliveryDeskPanel: React.FC<{
  state: ShopState;
  onRefresh: () => Promise<void>;
}> = ({ state, onRefresh }) => {
  const { lang, user, enterDemoRole } = useApp();
  const [proposalByOrder, setProposalByOrder] = useState<
    Record<string, { courier: CourierCode; charge_bdt: number; eta_text: string }>
  >({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const activeShipments = state.shipments.filter((s) => {
    const ord = state.orders.find((o) => o.id === s.order_id);
    return ord && !['CANCELLED', 'DRAFT'].includes(ord.status);
  });

  const proposeCourier = async (orderId: string) => {
    setBusy(true);
    try {
      const res = await fetch('/api/gateway', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ intent: 'delivery', order_id: orderId }),
      });
      const data = await res.json();
      if (res.ok) {
        setProposalByOrder((prev) => ({ ...prev, [orderId]: data.output }));
      }
    } finally {
      setBusy(false);
    }
  };

  const approveCourier = async (orderId: string, courier: CourierCode) => {
    setBusy(true);
    try {
      if (!user || (user.role !== 'owner' && user.role !== 'staff')) await enterDemoRole('user');
      const res = await fetch('/api/orders?action=book_courier', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ order_id: orderId, courier }),
      });
      const data = await res.json();
      if (res.ok) {
        setMsg(`Sandbox courier booked: ${data.shipment.tracking_code}`);
        await onRefresh();
      }
    } finally {
      setBusy(false);
    }
  };

  const advanceOrder = async (orderId: string, nextStatus: OrderStatus) => {
    setBusy(true);
    try {
      if (!user || (user.role !== 'owner' && user.role !== 'staff')) await enterDemoRole('user');
      const res = await fetch('/api/orders?action=transition', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ order_id: orderId, next_status: nextStatus }),
      });
      if (res.ok) {
        setMsg(`Parcel status moved to ${nextStatus}`);
        await onRefresh();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <GlassCard className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <h2 className="text-lg font-extrabold text-[#17251E]">
            {bilingual(lang, 'ডেলিভারি ডেস্ক (স্যান্ডবক্স কুরিয়ার)', 'Delivery Desk (SANDBOX Couriers)')}
          </h2>
          <p className="text-xs text-[#5B6B62]">
            Inside Dhaka: ৳70 · Dhaka Suburb: ৳100 · Outside Dhaka: ৳130 (Pathao / RedX / Steadfast Sandbox Adapters)
          </p>
        </div>
        <GlassBadge tone="amber">SANDBOX ONLY</GlassBadge>
      </GlassCard>

      {msg && (
        <div className="rounded-xl bg-[#DCFCE7] p-3 text-xs font-bold text-[#14532D]">{msg}</div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {activeShipments.map((ship) => {
          const ord = state.orders.find((o) => o.id === ship.order_id);
          const cust = ord ? state.customers.find((c) => c.id === ord.customer_id) : null;
          if (!ord) return null;
          const prop = proposalByOrder[ord.id];
          const nextStates = ORDER_TRANSITIONS[ord.status].filter((s) => s !== 'CANCELLED' && s !== 'RETURNED');

          return (
            <GlassCard key={ship.id} strong className="space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <Truck className="h-4 w-4 text-[#006A4E]" />
                    <span className="font-extrabold text-sm">{ord.order_code}</span>
                    <GlassBadge tone="green">{ord.status}</GlassBadge>
                  </div>
                  <p className="mt-0.5 text-xs text-[#5B6B62]">
                    {cust?.name} · {cust?.address} ({cust?.zone})
                  </p>
                </div>
                <span className="font-mono text-xs font-bold text-[#17251E]">{ship.tracking_code}</span>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <GlassBadge tone="neutral">{ship.courier}</GlassBadge>
                <GlassBadge tone="neutral">Charge: {formatBdt(ship.charge_bdt)}</GlassBadge>
                <GlassBadge tone="amber">Parcel: {ship.status}</GlassBadge>
              </div>

              {prop && (
                <div className="rounded-xl bg-white/85 p-3 text-xs space-y-2">
                  <p>
                    Delivery Agent recommends <strong>{prop.courier}</strong> ({formatBdt(prop.charge_bdt)}) · {prop.eta_text}
                  </p>
                  <GlassButton size="sm" variant="primary" disabled={busy} onClick={() => void approveCourier(ord.id, prop.courier)}>
                    Approve Sandbox Booking
                  </GlassButton>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {ord.status === 'CONFIRMED' && ship.status === 'PENDING' && !prop && (
                  <GlassButton size="sm" variant="glass" disabled={busy} onClick={() => void proposeCourier(ord.id)}>
                    <Bot className="h-3.5 w-3.5 text-[#006A4E]" />
                    Propose Sandbox Courier
                  </GlassButton>
                )}
                {nextStates.map((ns) => (
                  <GlassButton key={ns} size="sm" variant="primary" disabled={busy} onClick={() => void advanceOrder(ord.id, ns)}>
                    <ArrowRight className="h-3.5 w-3.5" />
                    Mark {ns}
                  </GlassButton>
                ))}
              </div>
            </GlassCard>
          );
        })}
      </div>
    </div>
  );
};
