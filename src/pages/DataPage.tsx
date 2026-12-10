import React, { useEffect, useState } from 'react';
import { BookOpen, Database, Info } from 'lucide-react';
import { PageLayout } from '../components/AppShell';
import { GlassBadge, GlassCard } from '../components/ui/GlassUI';
import type { KbArticle } from '../lib/types';

const TABLE_DICTIONARY = [
  { name: 'shops', cols: 'id, shop_id, name, owner_name, page_name, currency (BDT), delivery_zones (jsonb), created_at, updated_at', rls: 'Strict shop_id isolation' },
  { name: 'users', cols: 'id, shop_id, email (unique), phone, password_hash (salted scrypt), role (owner/staff/viewer), display_name, language, failed_login_attempts, locked_until', rls: 'shop_id or auth_gateway login lookup' },
  { name: 'sessions', cols: 'id, shop_id, user_id, token_hash (HMAC-SHA256), role, is_demo, expires_at, last_active_at, revoked_at', rls: 'shop_id or auth_gateway' },
  { name: 'password_reset_tokens', cols: 'id, shop_id, user_id, token_hash, expires_at (15m), used_at', rls: 'shop_id or auth_gateway' },
  { name: 'auth_rate_limits', cols: 'id, shop_id, bucket_key (unique), attempts, window_start', rls: 'shop_id or auth_gateway' },
  { name: 'products', cols: 'id, shop_id, name_bn, name_en, category, price_bdt (int >= 0), sku (unique/shop), active', rls: 'Strict shop_id isolation' },
  { name: 'variants', cols: 'id, shop_id, product_id, size, color, stock (int >= 0), low_stock_threshold', rls: 'Strict shop_id isolation' },
  { name: 'customers', cols: 'id, shop_id, name, phone (unique/shop), address, zone, notes, consent_marketing (bool)', rls: 'Strict shop_id isolation' },
  { name: 'conversations', cols: 'id, shop_id, customer_id, channel (facebook_comment/facebook_message/whatsapp), status, unread_count', rls: 'Strict shop_id isolation' },
  { name: 'messages', cols: 'id, shop_id, conversation_id, sender (buyer/seller/system), body, simulated (bool)', rls: 'Strict shop_id isolation' },
  { name: 'orders', cols: 'id, shop_id, customer_id, order_code, status, subtotal_bdt, delivery_charge_bdt, total_bdt (= sub+del), source_message_id, approved_by, idempotency_key (unique/shop)', rls: 'Strict shop_id isolation' },
  { name: 'order_items', cols: 'id, shop_id, order_id, variant_id, qty (>0), unit_price_bdt (snapshot >=0)', rls: 'Strict shop_id isolation' },
  { name: 'payments', cols: 'id, shop_id, order_id, method (cod/bkash_sandbox), amount_bdt (>=0), status, reference, simulated', rls: 'Strict shop_id isolation' },
  { name: 'shipments', cols: 'id, shop_id, order_id, courier (sandbox_pathao/redx/steadfast), tracking_code, status, charge_bdt, simulated', rls: 'Strict shop_id isolation' },
  { name: 'content_drafts', cols: 'id, shop_id, product_id, kind (post/caption/reply/script), body_bn, body_en, status', rls: 'Strict shop_id isolation' },
  { name: 'agent_runs', cols: 'id, shop_id, agent, input_ref, output (jsonb), confidence, validation_result, approved_by, status, mode', rls: 'Strict shop_id isolation' },
  { name: 'memory_entries', cols: 'id, shop_id, customer_id (nullable), kind, content, provenance, expires_at (nullable)', rls: 'Strict shop_id isolation' },
  { name: 'kb_articles', cols: 'id, shop_id, title, body, category, active', rls: 'Strict shop_id isolation' },
  { name: 'audit_events', cols: 'id, shop_id, actor, actor_role, action, entity, entity_id, before (jsonb), after (jsonb), source (SEEDED/DEMO/LIVE)', rls: 'Strict shop_id isolation' },
];

export const DataPage: React.FC = () => {
  const [kbArticles, setKbArticles] = useState<KbArticle[]>([]);

  useEffect(() => {
    fetch('/api/shop?action=state')
      .then((r) => r.json())
      .then((d) => setKbArticles(d.kb_articles || []))
      .catch(() => {});
  }, []);

  return (
    <PageLayout title="Data Dictionary, ER Diagram & Knowledge Base">
      <div className="space-y-5">
        <GlassCard strong className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <GlassBadge tone="green">PostgreSQL 17 (Neon)</GlassBadge>
            <GlassBadge tone="amber">SYNTHETIC DATA NOTICE</GlassBadge>
          </div>
          <h1 className="text-2xl font-extrabold text-[#17251E]">
            Data Dictionary, ER Model, Governance & Read-Only Knowledge Base
          </h1>
          <p className="text-sm text-[#5B6B62]">
            All names, fictional <code className="rounded bg-white/80 px-1">01XXXXXXXXX</code> Bangladeshi mobile numbers, and Dhaka / outside-Dhaka addresses in &ldquo;Ruma&apos;s Collection&rdquo; are synthetic and invented strictly for demonstration.
          </p>
        </GlassCard>

        {/* ER Diagram */}
        <GlassCard className="space-y-3">
          <h2 className="text-base font-extrabold text-[#17251E] flex items-center gap-2">
            <Database className="h-4 w-4 text-[#006A4E]" />
            Entity-Relationship Overview (Every Table Scoped by <code className="font-mono">shop_id</code>)
          </h2>
          <div className="grid gap-3 md:grid-cols-4 text-xs">
            <div className="rounded-xl border border-[#006A4E]/30 bg-white/80 p-3">
              <p className="font-extrabold text-[#006A4E]">Tenant Core</p>
              <p className="mt-1 text-[#17251E]">shops (1) ──&lt; users (N)</p>
              <p className="text-[#5B6B62]">users (1) ──&lt; sessions, password_reset_tokens</p>
            </div>
            <div className="rounded-xl border border-[#006A4E]/30 bg-white/80 p-3">
              <p className="font-extrabold text-[#006A4E]">Catalog & Stock</p>
              <p className="mt-1 text-[#17251E]">products (1) ──&lt; variants (N)</p>
              <p className="text-[#5B6B62]">products (1) ──&lt; content_drafts (N)</p>
            </div>
            <div className="rounded-xl border border-[#006A4E]/30 bg-white/80 p-3">
              <p className="font-extrabold text-[#006A4E]">Inbox & Memory</p>
              <p className="mt-1 text-[#17251E]">customers (1) ──&lt; conversations ──&lt; messages</p>
              <p className="text-[#5B6B62]">customers (1) ──&lt; memory_entries (N)</p>
            </div>
            <div className="rounded-xl border border-[#006A4E]/30 bg-white/80 p-3">
              <p className="font-extrabold text-[#006A4E]">Commerce & Audit</p>
              <p className="mt-1 text-[#17251E]">orders ──&lt; order_items &gt;── variants</p>
              <p className="text-[#5B6B62]">orders ── payments, shipments; agent_runs; audit_events</p>
            </div>
          </div>
        </GlassCard>

        {/* Data Dictionary */}
        <GlassCard className="overflow-x-auto">
          <h2 className="mb-3 text-base font-extrabold text-[#17251E]">PostgreSQL Table Dictionary (19 Tables)</h2>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#17251E]/10 text-[#5B6B62]">
                <th className="py-2 pr-3">Table</th>
                <th className="py-2 pr-3">Columns & Constraints</th>
                <th className="py-2">RLS Policy</th>
              </tr>
            </thead>
            <tbody>
              {TABLE_DICTIONARY.map((t) => (
                <tr key={t.name} className="border-b border-[#17251E]/5">
                  <td className="py-2 pr-3 font-mono font-bold text-[#006A4E]">{t.name}</td>
                  <td className="py-2 pr-3 text-[#17251E]">{t.cols}</td>
                  <td className="py-2"><GlassBadge tone="green">{t.rls}</GlassBadge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </GlassCard>

        {/* Governance & Retention + Read-only KB */}
        <div className="grid gap-4 lg:grid-cols-2">
          <GlassCard className="space-y-2 text-xs">
            <h2 className="text-base font-extrabold text-[#17251E] flex items-center gap-2">
              <Info className="h-4 w-4 text-[#006A4E]" />
              Governance, Data Minimization & Retention
            </h2>
            <p className="text-[#5B6B62]">Only operational buyer fields (name, 01XXXXXXXXX phone, delivery address, zone, marketing consent) are collected. Marketing drafts respect <code className="font-mono">consent_marketing = false</code>.</p>
            <p className="text-[#5B6B62]">Sessions expire after 24h absolute or 60m idle timeout; password reset tokens expire in 15m and are single-use. Full JSON export and shop deletion controls live in <code className="font-mono">/admin</code>.</p>
          </GlassCard>

          <GlassCard className="space-y-2">
            <h2 className="text-base font-extrabold text-[#17251E] flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-[#006A4E]" />
              Shop Knowledge Base (Read-Only View)
            </h2>
            <ul className="space-y-2 text-xs">
              {kbArticles.map((k) => (
                <li key={k.id} className="rounded-xl bg-white/75 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#17251E]">{k.title}</span>
                    <GlassBadge tone="neutral">{k.category}</GlassBadge>
                  </div>
                  <p className="mt-1 text-[#5B6B62]">{k.body}</p>
                </li>
              ))}
            </ul>
          </GlassCard>
        </div>
      </div>
    </PageLayout>
  );
};
