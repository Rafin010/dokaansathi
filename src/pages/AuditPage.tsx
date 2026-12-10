import React, { useEffect, useMemo, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { PageLayout } from '../components/AppShell';
import { GlassBadge, GlassButton, GlassCard, SkeletonBlock } from '../components/ui/GlassUI';
import type { AuditEvent } from '../lib/types';
import type { AuditSource } from '../../shared/domain';

export const AuditPage: React.FC = () => {
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [sourceFilter, setSourceFilter] = useState<'ALL' | AuditSource>('ALL');
  const [query, setQuery] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/shop?action=state', { credentials: 'include' });
      if (res.ok) {
        const d = await res.json();
        setEvents(d.audit_events || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return events.filter((ev) => {
      if (sourceFilter !== 'ALL' && ev.source !== sourceFilter) return false;
      if (!q) return true;
      return (
        ev.action.toLowerCase().includes(q) ||
        ev.actor.toLowerCase().includes(q) ||
        ev.entity.toLowerCase().includes(q) ||
        ev.entity_id.toLowerCase().includes(q)
      );
    });
  }, [events, sourceFilter, query]);

  const counts = useMemo(() => {
    return {
      total: events.length,
      seeded: events.filter((e) => e.source === 'SEEDED').length,
      demoOrLive: events.filter((e) => e.source === 'DEMO' || e.source === 'LIVE').length,
      approvals: events.filter((e) => e.action.includes('APPROVED')).length,
      rejectedTransitions: events.filter((e) => e.action.includes('INVALID_TRANSITION') || e.action.includes('INVALID_PAYMENT')).length,
      injections: events.filter((e) => e.action === 'PROMPT_INJECTION_BLOCKED').length,
      lockouts: events.filter((e) => e.action === 'ACCOUNT_LOCKED' || e.action === 'LOGIN_BLOCKED_LOCKED').length,
    };
  }, [events]);

  return (
    <PageLayout title="Searchable Audit Trail">
      <div className="space-y-4">
        <GlassCard strong className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <GlassBadge tone="green">Immutable Evidence Log</GlassBadge>
            <h1 className="mt-1.5 text-2xl font-extrabold text-[#17251E]">
              Audit Trail (SEEDED vs DEMO vs LIVE)
            </h1>
          </div>
          <GlassButton size="sm" variant="glass" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4" />
            Refresh
          </GlassButton>
        </GlassCard>

        {/* Summary Counters */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            ['Total Logged', counts.total, 'neutral'],
            ['SEEDED Events', counts.seeded, 'neutral'],
            ['New DEMO/LIVE', counts.demoOrLive, 'green'],
            ['Approvals', counts.approvals, 'green'],
            ['Rejected Transitions', counts.rejectedTransitions, 'amber'],
            ['Injections / Lockouts', counts.injections + counts.lockouts, 'red'],
          ].map(([label, val, tone]) => (
            <GlassCard key={String(label)} className="p-3.5">
              <p className="text-[11px] font-bold text-[#5B6B62]">{label}</p>
              <p className="mt-1 text-xl font-extrabold text-[#17251E]">{val}</p>
              <GlassBadge tone={tone as 'neutral' | 'green' | 'amber' | 'red'} className="mt-1">
                {label}
              </GlassBadge>
            </GlassCard>
          ))}
        </div>

        {/* Search & Source Filters */}
        <GlassCard className="flex flex-wrap items-center justify-between gap-3 p-3">
          <div className="flex flex-wrap gap-1.5">
            {(['ALL', 'SEEDED', 'DEMO', 'LIVE'] as const).map((src) => (
              <button
                key={src}
                type="button"
                onClick={() => setSourceFilter(src)}
                className={`min-h-[38px] rounded-xl px-3 text-xs font-bold ds-transition ${
                  sourceFilter === src ? 'bg-[#006A4E] text-white' : 'bg-white/75 text-[#17251E]'
                }`}
              >
                {src}
              </button>
            ))}
          </div>

          <search className="flex items-center gap-2 w-full sm:w-auto">
            <Search className="h-4 w-4 text-[#5B6B62]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search action, actor, entity..."
              aria-label="Search audit events"
              className="min-h-[40px] w-full sm:w-64 rounded-xl border border-[#17251E]/20 bg-white px-3 text-xs"
            />
          </search>
        </GlassCard>

        {loading ? (
          <GlassCard><SkeletonBlock className="h-32" /></GlassCard>
        ) : (
          <GlassCard className="overflow-x-auto">
            <table className="w-full table-auto text-left text-xs">
              <thead>
                <tr className="border-b border-[#17251E]/10 text-[#5B6B62]">
                  <th className="py-2 pr-2">Source</th>
                  <th className="py-2 pr-2">Action</th>
                  <th className="py-2 pr-2">Actor</th>
                  <th className="py-2 pr-2">Entity</th>
                  <th className="py-2 pr-2">Details</th>
                  <th className="py-2">Time</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((ev) => (
                  <tr key={ev.id} className="border-b border-[#17251E]/5 align-top">
                    <td className="py-2 pr-2 whitespace-nowrap">
                      <GlassBadge tone={ev.source === 'SEEDED' ? 'neutral' : ev.source === 'DEMO' ? 'amber' : 'green'}>
                        {ev.source}
                      </GlassBadge>
                    </td>
                    <td className="py-2 pr-2 font-mono font-bold text-[#17251E] break-all">{ev.action}</td>
                    <td className="py-2 pr-2 whitespace-nowrap">{ev.actor} ({ev.actor_role})</td>
                    <td className="py-2 pr-2 font-mono whitespace-nowrap">{ev.entity}</td>
                    <td className="py-2 pr-2 font-mono text-[11px] text-[#5B6B62] max-w-[180px] truncate">
                      {ev.after ? JSON.stringify(ev.after) : '—'}
                    </td>
                    <td className="py-2 text-[11px] text-[#5B6B62] whitespace-nowrap">{new Date(ev.created_at).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </GlassCard>
        )}
      </div>
    </PageLayout>
  );
};
