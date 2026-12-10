import React from 'react';
import { PageLayout } from '../components/AppShell';
import { GlassBadge, GlassCard } from '../components/ui/GlassUI';
import acceptanceData from '../lib/acceptanceResults.json';

const AGENT_REGISTRY = [
  {
    name: 'OrderIntakeAgent',
    input: '1 buyer message + shop catalog + live variants + customer history',
    output: '{ items: [{ variant_id, qty }], buyer: { name, phone, address, zone }, confidence: 0..1, evidence: [string], missing_fields: [string] }',
    rules: 'Never creates orders or edits prices; confidence <0.6 or missing phone/address triggers clarification task.',
  },
  {
    name: 'ContentAgent',
    input: 'product record + tone + kind (post/caption/reply/script)',
    output: '{ title_bn, body_bn, body_en, hashtags[], price_line }',
    rules: 'Forbidden from inventing prices, discounts, or stock counts — sourced strictly from DB product/variant records.',
  },
  {
    name: 'CareAgent',
    input: 'buyer question + active kb_articles',
    output: '{ answer, citations: [kb_article_id], escalate: boolean }',
    rules: 'Answers only from KB evidence; missing evidence sets escalate: true and drafts nothing factual.',
  },
  {
    name: 'InventoryAgent',
    input: 'variant stock + 14-day deterministic sales velocity',
    output: '{ variant_id, suggested_qty, reason }',
    rules: 'Advisory only; purchase notes require Owner approval.',
  },
  {
    name: 'PaymentsAgent',
    input: 'sandbox bKash notification + open orders',
    output: '{ matched_order_id, confidence, mismatch_reason }',
    rules: 'Proposes match only; never marks PAID without seller approval.',
  },
  {
    name: 'DeliveryAgent',
    input: 'confirmed order + shop delivery_zones rules',
    output: '{ courier, charge_bdt, eta_text }',
    rules: 'Books sandbox courier only after seller approval.',
  },
  {
    name: 'InsightsAgent',
    input: 'deterministic SQL/TS integer BDT aggregates',
    output: '{ summary_bn, summary_en }',
    rules: 'Restates supplied numbers only; never computes or invents figures.',
  },
];

const CAPABILITY_MATRIX = [
  { capability: 'Frontend SPA (React + TS + Vite + Tailwind + Glassmorphism)', state: 'Implemented', verification: 'Verified' },
  { capability: '13 Public Direct-URL Routes + Judge Hub', state: 'Implemented', verification: 'Verified' },
  { capability: 'Neon PostgreSQL 17 Schema (19 tables) + FORCE RLS', state: 'Implemented', verification: 'Verified' },
  { capability: 'Single Serverless AI Gateway + Zod Schemas + Fallback Mode', state: 'Implemented (Rule-based fallback active)', verification: 'Verified' },
  { capability: 'Meta / Facebook Comments, Live & WhatsApp Inbox', state: 'Sandbox-simulated', verification: 'Verified (Simulated)' },
  { capability: 'bKash Payment Notifications & Pathao/RedX/Steadfast Couriers', state: 'Sandbox-simulated', verification: 'Verified (Simulated)' },
  { capability: 'Vercel Production Hosting + GitHub Sync (adapted from Lovable Cloud spec)', state: 'Implemented', verification: 'Verified at deploy' },
  { capability: 'Live External LLM Provider (when GEMINI_API_KEY / OPENAI_API_KEY set)', state: 'Optional / Unconfigured', verification: 'Unverified (No API key in env)' },
  { capability: 'Live Meta Webhook & Paid Multi-Page Subscription Billing', state: 'Planned', verification: 'Unverified' },
];

export const DocsPage: React.FC = () => (
  <PageLayout title="Documentation, Agent Registry & Acceptance Results">
    <div className="space-y-5">
      <GlassCard strong className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <GlassBadge tone="green">Alpha v1.0 Docs</GlassBadge>
          <GlassBadge tone="amber">Platform Note: Vercel + Neon Postgres + Serverless Functions</GlassBadge>
        </div>
        <h1 className="text-2xl font-extrabold text-[#17251E]">
          Documentation, Agent Schemas, State Machines & Acceptance Results
        </h1>
        <p className="text-xs leading-relaxed text-[#5B6B62]">
          Honest platform note: Because Lovable Cloud is unavailable in this local workspace, DokaanSathi runs on React + Vite + Tailwind + shadcn/Radix primitives, Neon PostgreSQL 17 with Row-Level Security, and Vercel Serverless Functions (`api/`). Without an external LLM key configured, the AI Gateway executes honestly in labelled <strong>Rule-based fallback - not AI-generated</strong> mode.
        </p>
      </GlassCard>

      {/* Acceptance Test Results (Section 14) */}
      <GlassCard strong className="overflow-x-auto space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-[#17251E]">
            Section 14 Acceptance Verification Matrix
          </h2>
          <span className="text-xs text-[#5B6B62]">
            Last executed: {acceptanceData.run_at ? new Date(acceptanceData.run_at).toLocaleString() : 'Not yet executed'}
          </span>
        </div>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-[#17251E]/10 text-[#5B6B62]">
              <th className="py-2 pr-3">Acceptance Check</th>
              <th className="py-2 pr-3">Status</th>
              <th className="py-2">Observed Evidence / Reason</th>
            </tr>
          </thead>
          <tbody>
            {acceptanceData.checks.map((c) => (
              <tr key={c.id} className="border-b border-[#17251E]/5">
                <td className="py-2 pr-3 font-semibold text-[#17251E]">{c.name}</td>
                <td className="py-2 pr-3">
                  <GlassBadge tone={c.status === 'PASS' ? 'green' : c.status === 'FAIL' ? 'red' : 'amber'}>
                    {c.status}
                  </GlassBadge>
                </td>
                <td className="py-2 text-[#5B6B62]">{c.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </GlassCard>

      {/* Agent Registry */}
      <GlassCard className="space-y-3">
        <h2 className="text-base font-extrabold text-[#17251E]">
          Logical Agent Registry (Single Gateway: <code className="font-mono">POST /api/gateway</code>)
        </h2>
        <div className="grid gap-3 md:grid-cols-2">
          {AGENT_REGISTRY.map((a) => (
            <div key={a.name} className="rounded-xl bg-white/75 p-3 text-xs space-y-1">
              <p className="font-extrabold text-[#006A4E]">{a.name}</p>
              <p><strong>In:</strong> {a.input}</p>
              <p className="font-mono text-[11px]"><strong>Out:</strong> {a.output}</p>
              <p className="text-[#5B6B62]">{a.rules}</p>
            </div>
          ))}
        </div>
      </GlassCard>

      {/* Serverless API Endpoints + State Machines */}
      <div className="grid gap-4 lg:grid-cols-2">
        <GlassCard className="space-y-2 text-xs">
          <h2 className="text-base font-extrabold text-[#17251E]">Serverless Functions (`api/`)</h2>
          <ul className="space-y-1.5">
            <li><code className="font-mono font-bold">/api/auth</code> — demo entry, hardened signup/login/4-attempt lockout, reset token, logout</li>
            <li><code className="font-mono font-bold">/api/shop</code> — shop state, deterministic insights, sandbox message simulation & replies</li>
            <li><code className="font-mono font-bold">/api/gateway</code> — single AI orchestrator, prompt-injection guard, 7 logical agent schemas</li>
            <li><code className="font-mono font-bold">/api/orders</code> — atomic approval, idempotency, state transitions, courier booking, payments</li>
            <li><code className="font-mono font-bold">/api/admin</code> — JSON export, content publish, restock approval, memory/KB CRUD, demo reset</li>
            <li><code className="font-mono font-bold">/api/health</code> — database connectivity & gateway mode check</li>
          </ul>
        </GlassCard>

        <GlassCard className="space-y-2 text-xs">
          <h2 className="text-base font-extrabold text-[#17251E]">State Machines</h2>
          <p><strong>Order:</strong> DRAFT → PENDING_APPROVAL → CONFIRMED → PACKED → SHIPPED → DELIVERED; CANCELLED from DRAFT/PENDING_APPROVAL/CONFIRMED/PACKED; RETURNED from DELIVERED.</p>
          <p><strong>Payment:</strong> UNPAID → PARTIAL → PAID; REFUNDED only from PAID.</p>
          <p className="text-[#5B6B62]">Any illegal transition (e.g., DELIVERED → PACKED) returns HTTP 400 and appends an <code className="font-mono">INVALID_TRANSITION_REJECTED</code> audit event.</p>
        </GlassCard>
      </div>

      {/* Capability Matrix */}
      <GlassCard className="overflow-x-auto">
        <h2 className="mb-3 text-base font-extrabold text-[#17251E]">Capability Matrix</h2>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-[#17251E]/10 text-[#5B6B62]">
              <th className="py-2 pr-3">Component</th>
              <th className="py-2 pr-3">Classification</th>
              <th className="py-2">Verification</th>
            </tr>
          </thead>
          <tbody>
            {CAPABILITY_MATRIX.map((row) => (
              <tr key={row.capability} className="border-b border-[#17251E]/5">
                <td className="py-2 pr-3 font-medium">{row.capability}</td>
                <td className="py-2 pr-3"><GlassBadge tone="neutral">{row.state}</GlassBadge></td>
                <td className="py-2"><GlassBadge tone={row.verification.startsWith('Verified') ? 'green' : 'amber'}>{row.verification}</GlassBadge></td>
              </tr>
            ))}
          </tbody>
        </table>
      </GlassCard>

      {/* Delivery Notes (Phase 5) */}
      <GlassCard className="space-y-2 text-xs">
        <h2 className="text-base font-extrabold text-[#17251E]">Alpha v1.0 Delivery Notes</h2>
        <ul className="list-disc space-y-1 pl-4 text-[#5B6B62]">
          <li><strong>Live Production URL:</strong> <a href="https://dokaansathi.vercel.app" className="text-[#006A4E] underline">https://dokaansathi.vercel.app</a> (all 13 routes directly accessible with no login wall).</li>
          <li><strong>Synced GitHub Repository:</strong> <a href="https://github.com/Rafin010/dokaansathi" className="text-[#006A4E] underline">https://github.com/Rafin010/dokaansathi</a>.</li>
          <li><strong>Database & RLS:</strong> Neon PostgreSQL 17 (<code className="font-mono">aws-ap-southeast-1</code>), 19 tenant-scoped tables, least-privilege <code className="font-mono">ds_rls_user</code> (<code className="font-mono">NOBYPASSRLS</code>) + <code className="font-mono">FORCE ROW LEVEL SECURITY</code>.</li>
          <li><strong>Platform Adaptation:</strong> Built with React, TypeScript, Vite, Tailwind CSS, Radix/shadcn-style Glassmorphism UI, and Vercel Serverless Functions (<code className="font-mono">api/*</code>) in place of Lovable Cloud (unavailable in local CLI environment).</li>
          <li><strong>What Remains Simulated or Planned:</strong> Meta/Facebook, WhatsApp, bKash, Pathao/RedX/Steadfast operate via labelled SANDBOX adapters; AI Gateway runs in labelled <code className="font-mono">Rule-based fallback - not AI-generated</code> mode unless an external LLM key is provided; live webhooks and paid multi-page billing remain Planned.</li>
        </ul>
      </GlassCard>
    </div>
  </PageLayout>
);
