import React, { useCallback, useEffect, useState } from 'react';
import { Download, RotateCcw, ShieldCheck } from 'lucide-react';
import { PageLayout } from '../components/AppShell';
import { GlassBadge, GlassButton, GlassCard, NativeGlassDialog, SkeletonBlock } from '../components/ui/GlassUI';
import { useApp } from '../contexts/AppContext';
import { bilingual } from '../lib/i18n';
import type { ShopState } from '../lib/types';
import { ROLE_PERMISSION_MATRIX, type UserRole } from '../../shared/domain';

export const AdminPage: React.FC = () => {
  const { lang, user, enterDemoRole } = useApp();
  const [state, setState] = useState<ShopState | null>(null);
  const [health, setHealth] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, hRes] = await Promise.all([
        fetch('/api/shop?action=state', { credentials: 'include' }),
        fetch('/api/health'),
      ]);
      if (sRes.ok) setState(await sRes.json());
      if (hRes.ok) setHealth(await hRes.json());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleExportJson = async () => {
    setErr('');
    const res = await fetch('/api/admin?action=export', { credentials: 'include' });
    if (!res.ok) {
      setErr('Export failed');
      return;
    }
    const data = await res.json();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dokaansathi-demo-export-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMsg('JSON export downloaded and audit event recorded.');
    await load();
  };

  const handleResetDemo = async () => {
    setErr('');
    setMsg('');
    const res = await fetch('/api/admin?action=reset_demo_shop', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: '{}',
    });
    const data = await res.json();
    setConfirmResetOpen(false);
    if (!res.ok) {
      setErr(data.error || 'Only Shop Owner can delete/reset shop data.');
      return;
    }
    setMsg('Demo shop data cleanly deleted and re-seeded to initial state.');
    await load();
  };

  const roles: UserRole[] = ['owner', 'staff', 'viewer'];
  const permKeys = Object.keys(ROLE_PERMISSION_MATRIX.owner) as Array<
    keyof (typeof ROLE_PERMISSION_MATRIX)['owner']
  >;

  return (
    <PageLayout title="Demo Governance & RBAC Console">
      <div className="space-y-5">
        <GlassCard strong className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <GlassBadge tone="amber">DEMO GOVERNANCE SCOPE ONLY</GlassBadge>
              <GlassBadge tone={health?.db_connected ? 'green' : 'red'}>
                PostgreSQL + RLS: {health?.db_connected ? 'Connected' : 'Checking'}
              </GlassBadge>
              <GlassBadge tone="neutral">
                AI Gateway: {String(health?.ai_mode || 'rule_based_fallback')}
              </GlassBadge>
            </div>
            <h1 className="mt-2 text-2xl font-extrabold text-[#17251E]">
              {bilingual(lang, 'ডেমো গভর্নেন্স ও অ্যাক্সেস কন্ট্রোল', 'Demo Governance, RBAC & Data Controls')}
            </h1>
          </div>

          <div className="flex flex-wrap gap-2">
            <GlassButton size="sm" variant="glass" onClick={() => void enterDemoRole('admin')}>
              <ShieldCheck className="h-4 w-4 text-[#006A4E]" />
              View as Demo Admin (Read-Only)
            </GlassButton>
            <GlassButton size="sm" variant="primary" onClick={handleExportJson}>
              <Download className="h-4 w-4" />
              Export Shop JSON
            </GlassButton>
            <GlassButton size="sm" variant="danger" onClick={() => setConfirmResetOpen(true)}>
              <RotateCcw className="h-4 w-4" />
              Delete & Re-seed Demo Shop
            </GlassButton>
          </div>
        </GlassCard>

        {msg && <div className="rounded-xl bg-[#DCFCE7] p-3 text-xs font-bold text-[#14532D]">{msg}</div>}
        {err && <div className="rounded-xl bg-[#FEE2E2] p-3 text-xs font-bold text-[#7F1D1D]">{err}</div>}

        {/* RBAC Matrix */}
        <GlassCard className="overflow-x-auto">
          <h2 className="mb-3 text-base font-extrabold text-[#17251E]">
            Roles & Permissions Matrix (Active Role: {user?.role || 'viewer (anonymous)'})
          </h2>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#17251E]/10 text-[#5B6B62]">
                <th className="py-2 pr-4">Permission</th>
                {roles.map((r) => (
                  <th key={r} className="py-2 pr-4 uppercase">{r}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {permKeys.map((pk) => (
                <tr key={pk} className="border-b border-[#17251E]/5">
                  <td className="py-2 pr-4 font-mono font-semibold">{pk}</td>
                  {roles.map((r) => (
                    <td key={r} className="py-2 pr-4">
                      <GlassBadge tone={ROLE_PERMISSION_MATRIX[r][pk] ? 'green' : 'red'}>
                        {ROLE_PERMISSION_MATRIX[r][pk] ? 'ALLOW' : 'DENY'}
                      </GlassBadge>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </GlassCard>

        {/* Approval Queue & Sandbox Status */}
        {loading || !state ? (
          <GlassCard><SkeletonBlock className="h-24" /></GlassCard>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            <GlassCard className="space-y-3">
              <h2 className="text-base font-extrabold text-[#17251E]">
                Approval Queue ({state.agent_runs.filter((r) => r.status !== 'approved').length} pending / escalated)
              </h2>
              <ul className="space-y-2 text-xs">
                {state.agent_runs.slice(0, 8).map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-2 rounded-xl bg-white/75 p-2.5">
                    <div>
                      <span className="font-bold text-[#17251E]">{r.agent}</span>
                      <span className="ml-2 text-[#5B6B62]">{r.input_ref}</span>
                    </div>
                    <GlassBadge tone={r.status === 'approved' ? 'green' : r.status === 'blocked_injection' || r.status === 'escalated' ? 'red' : 'amber'}>
                      {r.status}
                    </GlassBadge>
                  </li>
                ))}
              </ul>
            </GlassCard>

            <GlassCard className="space-y-3">
              <h2 className="text-base font-extrabold text-[#17251E]">Sandbox Adapter Status</h2>
              <ul className="space-y-2 text-xs">
                {[
                  ['Meta / Facebook Pages & Live', 'SANDBOX — Simulated comments & replies'],
                  ['WhatsApp Business Channel', 'SANDBOX — Simulated message queue'],
                  ['bKash Merchant / Personal', 'SANDBOX — Simulated SMS reconciliation'],
                  ['Pathao / RedX / Steadfast', 'SANDBOX — Simulated booking & SBX tracking'],
                ].map(([name, desc]) => (
                  <li key={name} className="flex items-center justify-between rounded-xl bg-white/75 p-2.5">
                    <div>
                      <p className="font-bold text-[#17251E]">{name}</p>
                      <p className="text-[#5B6B62]">{desc}</p>
                    </div>
                    <GlassBadge tone="amber">SANDBOX</GlassBadge>
                  </li>
                ))}
              </ul>
            </GlassCard>
          </div>
        )}

        <NativeGlassDialog
          open={confirmResetOpen}
          onClose={() => setConfirmResetOpen(false)}
          title="Delete & Re-seed Demo Shop Data?"
          titleId="confirm-reset-title"
        >
          <p className="text-sm text-[#5B6B62]">
            This permanently clears current demo mutations in Ruma&apos;s Collection and restores the synthetic seed dataset. Only Shop Owner role is permitted.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <GlassButton variant="danger" onClick={() => void handleResetDemo()}>
              Delete & Re-seed
            </GlassButton>
            <GlassButton variant="glass" autoFocus onClick={() => setConfirmResetOpen(false)}>
              Cancel
            </GlassButton>
          </div>
        </NativeGlassDialog>
      </div>
    </PageLayout>
  );
};
