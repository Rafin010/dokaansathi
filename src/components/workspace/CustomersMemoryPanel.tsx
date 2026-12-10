import React, { useState } from 'react';
import { Plus, ShieldCheck, Trash2, UserCheck } from 'lucide-react';
import { GlassBadge, GlassButton, GlassCard } from '../ui/GlassUI';
import { useApp } from '../../contexts/AppContext';
import { bilingual } from '../../lib/i18n';
import type { ShopState } from '../../lib/types';
import { formatBdt } from '../../../shared/domain';

export const CustomersMemoryPanel: React.FC<{
  state: ShopState;
  onRefresh: () => Promise<void>;
}> = ({ state, onRefresh }) => {
  const { lang, user, enterDemoRole } = useApp();
  const [selectedCustId, setSelectedCustId] = useState(state.customers[0]?.id || '');
  const [memKind, setMemKind] = useState('preference');
  const [memContent, setMemContent] = useState('');
  const [busy, setBusy] = useState(false);

  const selectedCustomer = state.customers.find((c) => c.id === selectedCustId) || state.customers[0];
  const custOrders = state.orders.filter((o) => o.customer_id === selectedCustomer?.id);
  const custMemories = state.memory_entries.filter(
    (m) => m.customer_id === selectedCustomer?.id || m.customer_id === null
  );

  const toggleConsent = async () => {
    if (!selectedCustomer) return;
    setBusy(true);
    try {
      if (!user || (user.role !== 'owner' && user.role !== 'staff')) await enterDemoRole('user');
      await fetch('/api/admin?action=customer_consent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          customer_id: selectedCustomer.id,
          consent_marketing: !selectedCustomer.consent_marketing,
        }),
      });
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const addMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memContent.trim() || !selectedCustomer) return;
    setBusy(true);
    try {
      if (!user || (user.role !== 'owner' && user.role !== 'staff')) await enterDemoRole('user');
      await fetch('/api/admin?action=memory_save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          customer_id: selectedCustomer.id,
          kind: memKind,
          content: memContent,
          provenance: 'Added manually by seller in Customer Memory',
        }),
      });
      setMemContent('');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const deleteMemory = async (id: string) => {
    setBusy(true);
    try {
      if (!user || (user.role !== 'owner' && user.role !== 'staff')) await enterDemoRole('user');
      await fetch('/api/admin?action=memory_delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ id }),
      });
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <GlassCard className="lg:col-span-5 space-y-2 p-3">
        <h2 className="px-2 text-xs font-extrabold uppercase tracking-wider text-[#5B6B62]">
          {bilingual(lang, `ক্রেতা তালিকা (${state.customers.length})`, `Customers (${state.customers.length})`)}
        </h2>
        <ul className="space-y-2">
          {state.customers.map((c) => {
            const count = state.orders.filter((o) => o.customer_id === c.id).length;
            return (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => setSelectedCustId(c.id)}
                  className={`w-full rounded-xl border p-3 text-left ds-transition ${
                    selectedCustomer?.id === c.id
                      ? 'border-[#006A4E] bg-white shadow-glassSm'
                      : 'border-white/60 bg-white/55 hover:bg-white/85'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-[#17251E]">{c.name}</span>
                    <GlassBadge tone={c.consent_marketing ? 'green' : 'red'}>
                      {c.consent_marketing ? 'Promo Opt-In' : 'Promo Blocked'}
                    </GlassBadge>
                  </div>
                  <p className="mt-1 text-xs text-[#5B6B62]">
                    {c.phone} · {c.zone} · {count} orders
                  </p>
                </button>
              </li>
            );
          })}
        </ul>
      </GlassCard>

      {selectedCustomer && (
        <div className="lg:col-span-7 space-y-4">
          <GlassCard strong className="space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-extrabold text-[#17251E] flex items-center gap-2">
                  <UserCheck className="h-5 w-5 text-[#006A4E]" />
                  {selectedCustomer.name}
                </h2>
                <p className="text-xs text-[#5B6B62]">
                  {selectedCustomer.phone} · {selectedCustomer.address} ({selectedCustomer.zone})
                </p>
              </div>
              <GlassButton size="sm" variant={selectedCustomer.consent_marketing ? 'glass' : 'primary'} disabled={busy} onClick={toggleConsent}>
                <ShieldCheck className="h-4 w-4" />
                {selectedCustomer.consent_marketing
                  ? bilingual(lang, 'প্রমোশনাল সম্মতি বন্ধ করুন', 'Revoke Promo Consent')
                  : bilingual(lang, 'প্রমোশনাল সম্মতি চালু করুন', 'Enable Promo Consent')}
              </GlassButton>
            </div>

            {!selectedCustomer.consent_marketing && (
              <div className="rounded-xl border border-[#B45309]/30 bg-[#FEF3C7] p-2.5 text-xs font-semibold text-[#78350F]">
                {bilingual(
                  lang,
                  'সম্মতি নীতি: এই ক্রেতার consent_marketing = false, তাই কোনো প্রমোশনাল ড্রাফট বা ব্রডকাস্ট তৈরি করা যাবে না।',
                  'Consent respected: consent_marketing is FALSE — promotional drafts and marketing outreach are blocked for this customer.'
                )}
              </div>
            )}

            <div>
              <h3 className="text-xs font-extrabold uppercase text-[#5B6B62]">
                {bilingual(lang, 'অর্ডার ইতিহাস', 'Order History')}
              </h3>
              <div className="mt-2 flex flex-wrap gap-2">
                {custOrders.map((o) => (
                  <GlassBadge key={o.id} tone="neutral">
                    {o.order_code} · {o.status} · {formatBdt(o.total_bdt)}
                  </GlassBadge>
                ))}
              </div>
            </div>
          </GlassCard>

          <GlassCard strong className="space-y-3">
            <h3 className="text-sm font-extrabold text-[#17251E]">
              {bilingual(lang, 'সংরক্ষিত মেমোরি (প্রমাণসহ)', 'Persistent Scoped Memory (View / Edit / Delete)')}
            </h3>
            <form onSubmit={addMemory} className="flex flex-wrap gap-2">
              <select
                value={memKind}
                onChange={(e) => setMemKind(e.target.value)}
                className="min-h-[42px] rounded-xl border border-[#17251E]/20 bg-white px-3 text-xs font-semibold"
              >
                <option value="preference">Preference</option>
                <option value="sizing">Sizing</option>
                <option value="seller_note">Seller Note</option>
              </select>
              <input
                type="text"
                value={memContent}
                onChange={(e) => setMemContent(e.target.value)}
                placeholder={bilingual(lang, 'যেমন: M সাইজ কুর্তি পছন্দ করেন...', 'e.g., Prefers Size L and evening delivery...')}
                className="min-h-[42px] flex-1 rounded-xl border border-[#17251E]/20 bg-white px-3 text-xs"
              />
              <GlassButton size="sm" type="submit" variant="primary" disabled={busy}>
                <Plus className="h-4 w-4" />
                {bilingual(lang, 'যোগ করুন', 'Save')}
              </GlassButton>
            </form>

            <div className="space-y-2">
              {custMemories.map((m) => (
                <div key={m.id} className="flex items-start justify-between gap-2 rounded-xl bg-white/80 p-3 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <GlassBadge tone="green">{m.kind}</GlassBadge>
                      <span className="text-[11px] text-[#5B6B62]">
                        {m.customer_id ? 'Customer-scoped' : 'Shop-wide'}
                      </span>
                    </div>
                    <p className="mt-1 font-medium text-[#17251E]">{m.content}</p>
                    <p className="mt-0.5 text-[11px] text-[#5B6B62]">
                      Provenance: {m.provenance} · {new Date(m.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Delete memory entry"
                    onClick={() => void deleteMemory(m.id)}
                    className="rounded-lg p-2 text-[#DC2626] hover:bg-[#FEE2E2]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </GlassCard>
        </div>
      )}
    </div>
  );
};
