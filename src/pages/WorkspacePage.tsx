import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BarChart3,
  Bot,
  CreditCard,
  Inbox,
  LayoutGrid,
  Lock,
  Package,
  ShoppingBag,
  Sparkles,
  Truck,
  Users,
} from 'lucide-react';
import { PageLayout } from '../components/AppShell';
import { GlassBadge, GlassButton, GlassCard, SkeletonBlock } from '../components/ui/GlassUI';
import { AuthDialog } from '../components/AuthDialog';
import { useApp } from '../contexts/AppContext';
import { bilingual, t } from '../lib/i18n';
import type { ShopState } from '../lib/types';
import { InboxLoopPanel } from '../components/workspace/InboxLoopPanel';
import { OrdersPipelinePanel } from '../components/workspace/OrdersPipelinePanel';
import { ProductsCatalogPanel } from '../components/workspace/ProductsCatalogPanel';
import { ContentStudioPanel } from '../components/workspace/ContentStudioPanel';
import { CustomersMemoryPanel } from '../components/workspace/CustomersMemoryPanel';
import { PaymentsLedgerPanel } from '../components/workspace/PaymentsLedgerPanel';
import { DeliveryDeskPanel } from '../components/workspace/DeliveryDeskPanel';
import { InsightsPanel } from '../components/workspace/InsightsPanel';
import { CareAgentPanel } from '../components/workspace/CareAgentPanel';

type WorkspaceTab =
  | 'inbox'
  | 'orders'
  | 'products'
  | 'content'
  | 'customers'
  | 'payments'
  | 'delivery'
  | 'insights'
  | 'care';

export const WorkspacePage: React.FC = () => {
  const { lang, user, enterDemoRole } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as WorkspaceTab) || 'inbox';
  const [tab, setTab] = useState<WorkspaceTab>(initialTab);
  const [state, setState] = useState<ShopState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [authOpen, setAuthOpen] = useState(false);

  const loadState = useCallback(async () => {
    try {
      const res = await fetch('/api/shop?action=state', { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to load shop state');
      const data = (await res.json()) as ShopState;
      setState(data);
      setError('');
    } catch {
      setError(bilingual(lang, 'ডেটা লোড করতে সমস্যা হয়েছে।', 'Could not load workspace data.'));
    } finally {
      setLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    void loadState();
  }, [loadState, user?.id]);

  const selectTab = (next: WorkspaceTab) => {
    setTab(next);
    setSearchParams({ tab: next });
  };

  const tabs: Array<{ id: WorkspaceTab; label: string; icon: React.ReactNode }> = [
    { id: 'inbox', label: t(lang, 'navInbox'), icon: <Inbox className="h-4 w-4" /> },
    { id: 'orders', label: t(lang, 'navOrders'), icon: <ShoppingBag className="h-4 w-4" /> },
    { id: 'products', label: t(lang, 'navProducts'), icon: <Package className="h-4 w-4" /> },
    { id: 'content', label: t(lang, 'navContent'), icon: <Sparkles className="h-4 w-4" /> },
    { id: 'customers', label: t(lang, 'navCustomers'), icon: <Users className="h-4 w-4" /> },
    { id: 'payments', label: t(lang, 'navPayments'), icon: <CreditCard className="h-4 w-4" /> },
    { id: 'delivery', label: t(lang, 'navDelivery'), icon: <Truck className="h-4 w-4" /> },
    { id: 'insights', label: t(lang, 'navInsights'), icon: <BarChart3 className="h-4 w-4" /> },
    { id: 'care', label: t(lang, 'navCare'), icon: <Bot className="h-4 w-4" /> },
  ];

  const isMoreTab = ['content', 'customers', 'payments', 'delivery', 'insights', 'care'].includes(tab);

  return (
    <PageLayout title={state?.shop?.name || "Ruma's Collection Workspace"} hideFooter>
      <div className="space-y-4 pb-24 md:pb-6">
        {/* Top Shop Status & Persona Controls */}
        <GlassCard strong className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-extrabold text-[#17251E]">
                {state?.shop?.name || "Ruma's Collection"}
              </h1>
              <GlassBadge tone="green">{state?.shop?.currency || 'BDT'}</GlassBadge>
              <GlassBadge tone="amber">{t(lang, 'sandboxLabel')}</GlassBadge>
            </div>
            <p className="mt-0.5 text-xs text-[#5B6B62]">
              {bilingual(
                lang,
                `ফেসবুক পেজ: ${state?.shop?.page_name || "Ruma's Collection BD"} · প্রতি ক্লিকে অনুমোদন ও অডিট লগ সক্রিয়`,
                `Page: ${state?.shop?.page_name || "Ruma's Collection BD"} · Human approval & audit trail active`
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(!user || user.role === 'viewer') && (
              <GlassButton size="sm" variant="primary" onClick={() => void enterDemoRole('user')}>
                {t(lang, 'demoUserBtn')}
              </GlassButton>
            )}
            <GlassButton size="sm" variant="glass" onClick={() => void enterDemoRole('staff')}>
              {bilingual(lang, 'তানভীর (স্টাফ)', 'Staff Tanvir')}
            </GlassButton>
            <GlassButton size="sm" variant="glass" onClick={() => setAuthOpen(true)}>
              <Lock className="h-3.5 w-3.5 text-[#006A4E]" />
              {t(lang, 'navAuth')}
            </GlassButton>
          </div>
        </GlassCard>

        {/* Desktop / Tablet Tab Bar */}
        <nav aria-label="Workspace Sections" className="hidden md:flex flex-wrap gap-2">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => selectTab(item.id)}
              aria-current={tab === item.id ? 'page' : undefined}
              className={`inline-flex min-h-[42px] items-center gap-2 rounded-2xl px-3.5 py-2 text-xs font-bold ds-transition ${
                tab === item.id
                  ? 'bg-[#006A4E] text-white shadow-glassSm'
                  : 'glass-pill text-[#17251E] hover:bg-white'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        {/* Mobile "More" Secondary Tabs Switcher */}
        {isMoreTab && (
          <div className="flex md:hidden gap-1.5 overflow-x-auto pb-1">
            {tabs
              .filter((x) => !['inbox', 'orders', 'products'].includes(x.id))
              .map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => selectTab(m.id)}
                  className={`inline-flex shrink-0 min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold ${
                    tab === m.id ? 'bg-[#006A4E] text-white' : 'glass-pill text-[#17251E]'
                  }`}
                >
                  {m.icon}
                  <span>{m.label}</span>
                </button>
              ))}
          </div>
        )}

        {error && (
          <GlassCard className="border-[#DC2626]/40 bg-[#FEE2E2]/80 text-sm font-semibold text-[#7F1D1D]">
            {error}
          </GlassCard>
        )}

        {loading || !state ? (
          <GlassCard className="space-y-3">
            <SkeletonBlock className="h-6 w-48" />
            <SkeletonBlock className="h-24 w-full" />
            <SkeletonBlock className="h-24 w-full" />
          </GlassCard>
        ) : (
          <>
            {tab === 'inbox' && <InboxLoopPanel state={state} onRefresh={loadState} />}
            {tab === 'orders' && <OrdersPipelinePanel state={state} onRefresh={loadState} />}
            {tab === 'products' && <ProductsCatalogPanel state={state} onRefresh={loadState} />}
            {tab === 'content' && <ContentStudioPanel state={state} onRefresh={loadState} />}
            {tab === 'customers' && <CustomersMemoryPanel state={state} onRefresh={loadState} />}
            {tab === 'payments' && <PaymentsLedgerPanel state={state} onRefresh={loadState} />}
            {tab === 'delivery' && <DeliveryDeskPanel state={state} onRefresh={loadState} />}
            {tab === 'insights' && <InsightsPanel state={state} />}
            {tab === 'care' && <CareAgentPanel state={state} onRefresh={loadState} />}
          </>
        )}
      </div>

      {/* Mobile-first Bottom Navigation (Inbox, Orders, Products, More) */}
      <nav
        aria-label="Mobile Workspace Navigation"
        className="fixed bottom-2 left-2 right-2 z-40 md:hidden glass-surface-strong px-2 py-1.5"
      >
        <div className="grid grid-cols-4 gap-1">
          {[
            { id: 'inbox' as const, label: t(lang, 'navInbox'), icon: <Inbox className="h-4 w-4" /> },
            { id: 'orders' as const, label: t(lang, 'navOrders'), icon: <ShoppingBag className="h-4 w-4" /> },
            { id: 'products' as const, label: t(lang, 'navProducts'), icon: <Package className="h-4 w-4" /> },
            { id: 'content' as const, label: t(lang, 'navMore'), icon: <LayoutGrid className="h-4 w-4" /> },
          ].map((b) => {
            const active = b.id === 'content' ? isMoreTab : tab === b.id;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => selectTab(b.id)}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-bold ds-transition ${
                  active ? 'bg-[#006A4E] text-white' : 'text-[#17251E]'
                }`}
              >
                {b.icon}
                <span>{b.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <AuthDialog open={authOpen} onClose={() => setAuthOpen(false)} />
    </PageLayout>
  );
};
