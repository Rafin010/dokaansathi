import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, PackagePlus } from 'lucide-react';
import { GlassBadge, GlassButton, GlassCard } from '../ui/GlassUI';
import { useApp } from '../../contexts/AppContext';
import { bilingual, t } from '../../lib/i18n';
import type { ShopState } from '../../lib/types';
import { formatBdt } from '../../../shared/domain';

export const ProductsCatalogPanel: React.FC<{
  state: ShopState;
  onRefresh: () => Promise<void>;
}> = ({ state, onRefresh }) => {
  const { lang, user, enterDemoRole } = useApp();
  const [restockProposal, setRestockProposal] = useState<{
    agent_run_id: string;
    variant_id: string;
    suggested_qty: number;
    reason: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const requestRestockProposal = async (variantId: string) => {
    setBusy(true);
    setMsg('');
    try {
      const res = await fetch('/api/gateway', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ intent: 'inventory', variant_id: variantId }),
      });
      const data = await res.json();
      if (res.ok) {
        setRestockProposal({ agent_run_id: data.agent_run_id, ...data.output });
      }
    } finally {
      setBusy(false);
    }
  };

  const approveRestock = async () => {
    if (!restockProposal) return;
    setBusy(true);
    try {
      if (!user || user.role !== 'owner') await enterDemoRole('user');
      const res = await fetch('/api/admin?action=approve_restock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          variant_id: restockProposal.variant_id,
          qty: restockProposal.suggested_qty,
          agent_run_id: restockProposal.agent_run_id,
        }),
      });
      if (res.ok) {
        setMsg(
          bilingual(
            lang,
            `রিস্টক ক্রয় নোট অনুমোদিত হয়েছে (+${restockProposal.suggested_qty} পিস স্টকে যোগ হয়েছে)।`,
            `Restock purchase note approved (+${restockProposal.suggested_qty} units added to stock).`
          )
        );
        setRestockProposal(null);
        await onRefresh();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {msg && (
        <div role="status" className="glass-surface border-[#15803D]/35 bg-[#DCFCE7]/90 p-3 text-sm font-semibold text-[#14532D] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" />
          <span>{msg}</span>
        </div>
      )}

      {restockProposal && (
        <GlassCard strong className="border-2 border-[#006A4E]/40 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <GlassBadge tone="amber">{t(lang, 'fallbackBanner')}</GlassBadge>
            <span className="text-xs text-[#5B6B62]">Inventory Agent Advisory</span>
          </div>
          <p className="text-sm font-semibold text-[#17251E]">{restockProposal.reason}</p>
          <p className="text-xs text-[#5B6B62]">{t(lang, 'aiDisclaimer')}</p>
          <div className="flex gap-2">
            <GlassButton size="sm" variant="primary" onClick={approveRestock} disabled={busy}>
              <PackagePlus className="h-4 w-4" />
              {bilingual(lang, `রিস্টক অনুমোদন (+${restockProposal.suggested_qty})`, `Approve Restock (+${restockProposal.suggested_qty})`)}
            </GlassButton>
            <GlassButton size="sm" variant="ghost" onClick={() => setRestockProposal(null)}>
              {t(lang, 'cancel')}
            </GlassButton>
          </div>
        </GlassCard>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {state.products.map((product) => {
          const pVariants = state.variants.filter((v) => v.product_id === product.id);
          return (
            <GlassCard key={product.id} className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#5B6B62]">
                    {product.sku} · {product.category}
                  </span>
                  <h3 className="text-base font-extrabold text-[#17251E]">{product.name_bn}</h3>
                  <p className="text-xs font-medium text-[#5B6B62]">{product.name_en}</p>
                </div>
                <span className="rounded-xl bg-[#006A4E]/10 px-2.5 py-1 text-sm font-extrabold text-[#006A4E]">
                  {formatBdt(product.price_bdt)}
                </span>
              </div>

              <div className="space-y-2 border-t border-[#17251E]/10 pt-2">
                {pVariants.map((v) => {
                  const isOos = v.stock === 0;
                  const isLow = v.stock > 0 && v.stock <= v.low_stock_threshold;
                  return (
                    <div
                      key={v.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/75 px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-bold text-[#17251E]">
                          {v.color} / {v.size}
                        </span>
                        <span className="ml-2 text-[#5B6B62]">
                          Min: {v.low_stock_threshold}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <GlassBadge tone={isOos ? 'red' : isLow ? 'amber' : 'green'}>
                          {(isOos || isLow) && <AlertTriangle className="h-3 w-3" />}
                          {isOos ? 'OUT OF STOCK (0)' : isLow ? `LOW (${v.stock})` : `Stock: ${v.stock}`}
                        </GlassBadge>
                        {(isOos || isLow) && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void requestRestockProposal(v.id)}
                            className="rounded-lg bg-[#006A4E] px-2 py-1 text-[11px] font-bold text-white hover:bg-[#00563F]"
                          >
                            {bilingual(lang, 'রিস্টক', 'Restock')}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </GlassCard>
          );
        })}
      </div>
    </div>
  );
};
