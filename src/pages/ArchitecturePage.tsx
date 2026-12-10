import React, { useState } from 'react';
import { ArrowRight, Cpu, Database, Globe, Layers, Lock, Server } from 'lucide-react';
import { PageLayout } from '../components/AppShell';
import { GlassBadge, GlassCard } from '../components/ui/GlassUI';

const LAYERS = [
  {
    id: 'frontend',
    title: '1. Glassmorphism React + Vite SPA',
    icon: <Globe className="h-5 w-5 text-[#006A4E]" />,
    summary: 'Mobile-first bilingual UI (Plus Jakarta Sans + Hind Siliguri), Judge Hub across 13 public routes, native <dialog> modals, zero client-side secrets.',
    endpoint: 'src/pages/*, src/components/workspace/*',
  },
  {
    id: 'gateway',
    title: '2. Single Serverless AI Gateway & Auth Guard',
    icon: <Lock className="h-5 w-5 text-[#006A4E]" />,
    summary: 'Validates HttpOnly session cookie, enforces RBAC permissions, checks session rate limits, and blocks prompt injection before invoking any agent role.',
    endpoint: 'POST /api/gateway · /api/auth',
  },
  {
    id: 'agents',
    title: '3. Orchestrator & 7 Logical Sub-Agents',
    icon: <Cpu className="h-5 w-5 text-[#006A4E]" />,
    summary: 'OrderIntake, Content, Care, Inventory, Payments, Delivery & Insights share one gateway, enforce Zod schemas, retry once, and fall back to deterministic drafts.',
    endpoint: 'api/gateway.ts (single logical runtime)',
  },
  {
    id: 'validators',
    title: '4. Deterministic Validators & State Machine',
    icon: <Layers className="h-5 w-5 text-[#006A4E]" />,
    summary: 'Integer BDT totals, stock-never-negative FOR UPDATE locks, 01XXXXXXXXX validation, idempotency_key deduplication, and strict Order/Payment state transitions.',
    endpoint: 'shared/domain.ts · api/orders.ts',
  },
  {
    id: 'database',
    title: '5. Neon PostgreSQL 17 + FORCE RLS',
    icon: <Database className="h-5 w-5 text-[#006A4E]" />,
    summary: '19 tenant tables scoped by shop_id using least-privilege role ds_rls_user (NOBYPASSRLS) and SET LOCAL app.current_shop_id per transaction.',
    endpoint: 'sql/001_schema_and_rls.sql',
  },
  {
    id: 'sandbox',
    title: '6. Labelled SANDBOX Channel & Courier Adapters',
    icon: <Server className="h-5 w-5 text-[#006A4E]" />,
    summary: 'Simulated adapters for Facebook Page/Live, WhatsApp, bKash, Pathao, RedX & Steadfast. Never presented as live integrations.',
    endpoint: 'api/shop.ts · api/orders.ts',
  },
];

export const ArchitecturePage: React.FC = () => {
  const [selectedId, setSelectedId] = useState('gateway');
  const active = LAYERS.find((l) => l.id === selectedId) || LAYERS[0];

  return (
    <PageLayout title="System Architecture & Request Lifecycle">
      <div className="space-y-5">
        <GlassCard strong className="space-y-2">
          <GlassBadge tone="green">Interactive Architecture Diagram</GlassBadge>
          <h1 className="text-2xl font-extrabold text-[#17251E]">
            Single-Gateway Agentic Architecture & Comment-to-Courier Lifecycle
          </h1>
          <p className="text-sm text-[#5B6B62]">
            All 7 agents run as logical roles inside one Edge/Serverless gateway (`api/gateway.ts`), never as separate autonomous microservices, and never write business state without human approval.
          </p>
        </GlassCard>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {LAYERS.map((layer) => (
            <button
              key={layer.id}
              type="button"
              onClick={() => setSelectedId(layer.id)}
              className={`glass-surface p-4 text-left ds-transition ${
                selectedId === layer.id ? 'border-2 border-[#006A4E] bg-white/90' : 'hover:bg-white/80'
              }`}
            >
              <div className="flex items-center gap-2 font-extrabold text-sm text-[#17251E]">
                {layer.icon}
                <span>{layer.title}</span>
              </div>
              <p className="mt-1.5 text-xs text-[#5B6B62] line-clamp-2">{layer.summary}</p>
            </button>
          ))}
        </div>

        <GlassCard strong className="border-2 border-[#006A4E]/30 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-extrabold text-[#17251E]">{active.title}</h2>
            <GlassBadge tone="neutral">{active.endpoint}</GlassBadge>
          </div>
          <p className="text-sm text-[#5B6B62]">{active.summary}</p>
        </GlassCard>

        <GlassCard className="space-y-3">
          <h2 className="text-base font-extrabold text-[#17251E]">
            Comment-to-Courier Request Lifecycle
          </h2>
          <ol className="grid gap-2 md:grid-cols-4 text-xs">
            {[
              '1. Inbox stores SANDBOX buyer comment → Seller clicks Extract Draft Order',
              '2. POST /api/gateway checks session, rate limit & prompt-injection guard',
              '3. OrderIntakeAgent assembles catalog/stock/customer context & outputs Zod JSON',
              '4. Deterministic validators compute BDT totals, check stock >= qty & 01XXXXXXXXX',
              '5. Seller reviews & edits proposal; clicks Approve with unique idempotency_key',
              '6. POST /api/orders runs single PostgreSQL tx: locks variant, decrements stock, inserts order/payment/shipment',
              '7. DeliveryAgent proposes courier + zone charge; seller books SANDBOX tracking code',
              '8. PACKED → SHIPPED → DELIVERED transitions log to audit_events & SANDBOX buyer message',
            ].map((step) => (
              <li key={step} className="rounded-xl bg-white/75 p-3 font-medium text-[#17251E] flex items-start gap-2">
                <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#006A4E]" />
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </GlassCard>
      </div>
    </PageLayout>
  );
};
