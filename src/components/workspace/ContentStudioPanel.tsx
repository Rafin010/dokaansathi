import React, { useState } from 'react';
import { CheckCircle2, Sparkles } from 'lucide-react';
import { GlassBadge, GlassButton, GlassCard } from '../ui/GlassUI';
import { useApp } from '../../contexts/AppContext';
import { bilingual, t } from '../../lib/i18n';
import type { ContentDraft, ShopState } from '../../lib/types';
import { formatBdt, type ContentKind } from '../../../shared/domain';

export const ContentStudioPanel: React.FC<{
  state: ShopState;
  onRefresh: () => Promise<void>;
}> = ({ state, onRefresh }) => {
  const { lang, user, enterDemoRole } = useApp();
  const [productId, setProductId] = useState(state.products[0]?.id || '');
  const [kind, setKind] = useState<ContentKind>('post');
  const [tone, setTone] = useState('warm_festive');
  const [activeDraft, setActiveDraft] = useState<ContentDraft | null>(null);
  const [editBn, setEditBn] = useState('');
  const [editEn, setEditEn] = useState('');
  const [hashtags, setHashtags] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const handleGenerate = async () => {
    setBusy(true);
    setMsg('');
    setErr('');
    try {
      if (!user || user.role !== 'owner') {
        await enterDemoRole('user');
      }
      const res = await fetch('/api/gateway', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ intent: 'content', product_id: productId, kind, tone }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error || 'Failed to generate draft.');
        return;
      }
      setActiveDraft(data.draft);
      setEditBn(data.draft.body_bn);
      setEditEn(data.draft.body_en);
      setHashtags(data.output?.hashtags || []);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handlePublish = async () => {
    if (!activeDraft) return;
    setBusy(true);
    setErr('');
    try {
      const res = await fetch('/api/admin?action=publish_content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          draft_id: activeDraft.id,
          body_bn: editBn,
          body_en: editEn,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error);
        return;
      }
      setMsg(
        bilingual(
          lang,
          'কনটেন্টটি PUBLISHED (SIMULATED) হিসেবে সংরক্ষিত এবং অডিট লগ হয়েছে।',
          'Content saved as PUBLISHED (simulated) and logged in audit trail.'
        )
      );
      setActiveDraft(data.draft);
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
            <h2 className="text-lg font-extrabold text-[#17251E]">{t(lang, 'navContent')}</h2>
            <p className="text-xs text-[#5B6B62]">
              {bilingual(
                lang,
                'প্রোডাক্ট রেকর্ড থেকে সঠিক মূল্য ও স্টক নিয়ে দ্বিভাষিক পোস্ট, ক্যাপশন বা লাইভ স্ক্রিপ্ট তৈরি করুন।',
                'Drafts bilingual posts, captions, price replies, and live-selling scripts strictly grounded in product pricing and stock.'
              )}
            </p>
          </div>
          <GlassBadge tone="amber">{t(lang, 'fallbackBanner')}</GlassBadge>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="cs-prod" className="mb-1 block text-xs font-bold">
              {bilingual(lang, 'পণ্য নির্বাচন', 'Select Product')}
            </label>
            <select
              id="cs-prod"
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#17251E]/20 bg-white/90 px-3 text-sm"
            >
              {state.products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name_bn} / {p.name_en} ({formatBdt(p.price_bdt)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="cs-kind" className="mb-1 block text-xs font-bold">
              {bilingual(lang, 'ধরন', 'Format')}
            </label>
            <select
              id="cs-kind"
              value={kind}
              onChange={(e) => setKind(e.target.value as ContentKind)}
              className="min-h-[44px] w-full rounded-xl border border-[#17251E]/20 bg-white/90 px-3 text-sm"
            >
              <option value="post">Facebook Post</option>
              <option value="caption">Photo Caption</option>
              <option value="reply">Price-Reply Draft</option>
              <option value="script">Facebook Live Script</option>
            </select>
          </div>

          <div>
            <label htmlFor="cs-tone" className="mb-1 block text-xs font-bold">
              {bilingual(lang, 'টোন', 'Tone')}
            </label>
            <select
              id="cs-tone"
              value={tone}
              onChange={(e) => setTone(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#17251E]/20 bg-white/90 px-3 text-sm"
            >
              <option value="warm_festive">Warm Boutique</option>
              <option value="urgent_limited">Limited Stock Alert</option>
              <option value="polite_reply">Polite Price Reply</option>
            </select>
          </div>
        </div>

        <GlassButton variant="primary" disabled={busy} onClick={handleGenerate}>
          <Sparkles className="h-4 w-4" />
          {bilingual(lang, 'দ্বিভাষিক খসড়া তৈরি করুন', 'Generate Bilingual Draft')}
        </GlassButton>

        {err && <p className="text-xs font-bold text-[#7F1D1D]">{err}</p>}
        {msg && (
          <div className="rounded-xl bg-[#DCFCE7] p-3 text-xs font-semibold text-[#14532D] flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" />
            <span>{msg}</span>
          </div>
        )}

        {activeDraft && (
          <div className="space-y-3 rounded-2xl border border-[#006A4E]/30 bg-white/75 p-4">
            <p className="text-xs font-semibold text-[#5B6B62]">{t(lang, 'aiDisclaimer')}</p>
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label htmlFor="cs-bn" className="mb-1 block text-xs font-bold">
                  Bangla Draft
                </label>
                <textarea
                  id="cs-bn"
                  rows={4}
                  value={editBn}
                  onChange={(e) => setEditBn(e.target.value)}
                  className="w-full rounded-xl border border-[#17251E]/20 bg-white p-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="cs-en" className="mb-1 block text-xs font-bold">
                  English Draft
                </label>
                <textarea
                  id="cs-en"
                  rows={4}
                  value={editEn}
                  onChange={(e) => setEditEn(e.target.value)}
                  className="w-full rounded-xl border border-[#17251E]/20 bg-white p-3 text-sm"
                />
              </div>
            </div>
            {hashtags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {hashtags.map((h) => (
                  <GlassBadge key={h} tone="neutral">{h}</GlassBadge>
                ))}
              </div>
            )}
            <GlassButton variant="primary" disabled={busy} onClick={handlePublish}>
              <CheckCircle2 className="h-4 w-4" />
              {bilingual(lang, 'অনুমোদন ও পাবলিশ (সিমুলেটেড)', 'Approve & Publish (Simulated)')}
            </GlassButton>
          </div>
        )}
      </GlassCard>

      <GlassCard className="space-y-3">
        <h3 className="text-sm font-extrabold text-[#17251E]">
          {bilingual(lang, 'সংরক্ষিত কনটেন্ট তালিকা', 'Content History (Simulated)')}
        </h3>
        <div className="grid gap-3 md:grid-cols-2">
          {state.content_drafts.map((d) => {
            const p = state.products.find((pr) => pr.id === d.product_id);
            return (
              <div key={d.id} className="rounded-xl border border-white/70 bg-white/70 p-3 text-xs space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#17251E]">{p?.name_en || 'Product'} · {d.kind}</span>
                  <GlassBadge tone={d.status === 'published_simulated' ? 'green' : 'amber'}>
                    {d.status}
                  </GlassBadge>
                </div>
                <p className="text-[#17251E]">{d.body_bn}</p>
                <p className="text-[#5B6B62]">{d.body_en}</p>
              </div>
            );
          })}
        </div>
      </GlassCard>
    </div>
  );
};
