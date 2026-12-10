import React, { useState } from 'react';
import { AlertTriangle, BarChart3, Bot } from 'lucide-react';
import { GlassBadge, GlassButton, GlassCard } from '../ui/GlassUI';
import { useApp } from '../../contexts/AppContext';
import { bilingual, t } from '../../lib/i18n';
import type { ShopState } from '../../lib/types';
import { formatBdt } from '../../../shared/domain';

export const InsightsPanel: React.FC<{ state: ShopState }> = ({ state }) => {
  const { lang } = useApp();
  const [narrative, setNarrative] = useState<{ summary_bn: string; summary_en: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const { insights } = state;
  const maxUnits = Math.max(1, ...insights.top_products.map((p) => p.units_sold));

  const generateNarrative = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/gateway', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ intent: 'insights', aggregates: insights }),
      });
      const data = await res.json();
      if (res.ok) setNarrative(data.output);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <GlassCard>
          <p className="text-xs font-bold text-[#5B6B62]">
            {bilingual(lang, 'আজকের বিক্রয় (ডিটারমিনিস্টিক)', "Today's Sales (Deterministic)")}
          </p>
          <p className="mt-2 text-2xl font-extrabold text-[#006A4E]">{formatBdt(insights.today_sales_bdt)}</p>
        </GlassCard>
        <GlassCard>
          <p className="text-xs font-bold text-[#5B6B62]">
            {bilingual(lang, '৭ দিনের বিক্রয়', '7-Day Sales')}
          </p>
          <p className="mt-2 text-2xl font-extrabold text-[#17251E]">{formatBdt(insights.week_sales_bdt)}</p>
        </GlassCard>
        <GlassCard>
          <p className="text-xs font-bold text-[#5B6B62]">
            {bilingual(lang, 'বকেয়া পাওনা', 'Pending Dues')}
          </p>
          <p className="mt-2 text-2xl font-extrabold text-[#E63950]">{formatBdt(insights.pending_dues_bdt)}</p>
        </GlassCard>
        <GlassCard>
          <p className="text-xs font-bold text-[#5B6B62]">
            {bilingual(lang, 'পুনরায় ক্রেতা', 'Repeat Buyers')}
          </p>
          <p className="mt-2 text-2xl font-extrabold text-[#17251E]">{insights.repeat_buyers_count}</p>
        </GlassCard>
      </div>

      <GlassCard strong className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-[#006A4E]" />
            <h2 className="text-base font-extrabold text-[#17251E]">
              {bilingual(lang, 'ইনসাইটস এজেন্ট সারাংশ (সংখ্যা কোড থেকে গণনা করা)', 'Insights Agent Narrative (Figures Computed Strictly in Code)')}
            </h2>
          </div>
          <GlassButton size="sm" variant="primary" disabled={busy} onClick={generateNarrative}>
            <Bot className="h-4 w-4" />
            {bilingual(lang, 'সারাংশ তৈরি করুন', 'Summarize Figures')}
          </GlassButton>
        </div>

        {narrative && (
          <div className="rounded-xl border border-[#006A4E]/25 bg-white/80 p-3 space-y-1.5 text-sm">
            <GlassBadge tone="amber">{t(lang, 'fallbackBanner')}</GlassBadge>
            <p className="font-semibold text-[#17251E]">{narrative.summary_bn}</p>
            <p className="text-xs text-[#5B6B62]">{narrative.summary_en}</p>
          </div>
        )}
      </GlassCard>

      <div className="grid gap-4 lg:grid-cols-2">
        <GlassCard className="space-y-3">
          <h3 className="text-sm font-extrabold text-[#17251E]">
            {bilingual(lang, 'সর্বাধিক বিক্রিত পণ্য', 'Top Products (Deterministic Units)')}
          </h3>
          <div className="space-y-2.5">
            {insights.top_products.map((tp) => (
              <div key={tp.product_id} className="space-y-1">
                <div className="flex justify-between text-xs font-semibold">
                  <span>{tp.name_en}</span>
                  <span>{tp.units_sold} sold · {formatBdt(tp.price_bdt)}</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-white/80 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#006A4E]"
                    style={{ width: `${Math.round((tp.units_sold / maxUnits) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </GlassCard>

        <GlassCard className="space-y-3">
          <h3 className="text-sm font-extrabold text-[#17251E] flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-[#B45309]" />
            {bilingual(lang, 'স্টক ঝুঁকি সতর্কতা', 'Low-Stock & Out-of-Stock Risks')}
          </h3>
          <ul className="space-y-2">
            {insights.stock_risks.map((r) => (
              <li key={r.variant_id} className="flex items-center justify-between rounded-xl bg-white/75 p-2.5 text-xs">
                <span className="font-bold">
                  {r.product_name_en} ({r.color} / {r.size})
                </span>
                <GlassBadge tone={r.stock === 0 ? 'red' : 'amber'}>
                  Stock {r.stock} / Min {r.low_stock_threshold}
                </GlassBadge>
              </li>
            ))}
          </ul>
        </GlassCard>
      </div>
    </div>
  );
};
