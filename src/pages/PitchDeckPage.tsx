import React, { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PageLayout } from '../components/AppShell';
import { GlassBadge, GlassButton, GlassCard } from '../components/ui/GlassUI';

const SLIDES = [
  {
    num: 1,
    tag: 'Title',
    title: 'DokaanSathi — From Comment to Courier',
    bullets: [
      'AI-native social-commerce operating system for Bangladeshi home-based sellers.',
      'Turns unstructured Bangla/English Facebook comments, Live chats & WhatsApp messages into deterministic, seller-approved orders.',
      'Tagline: "From comment to courier" — built mobile-first with glassmorphism clarity.',
    ],
  },
  {
    num: 2,
    tag: 'Problem',
    title: 'Daily Revenue Leaks in Informal Social Commerce',
    bullets: [
      'Orders get buried under hundreds of Facebook Live comments and Messenger/WhatsApp threads.',
      'Paper notebooks cause double-selling of out-of-stock variants and forgotten bKash/COD dues.',
      'Sellers lack real-time parcel status across Pathao, RedX & Steadfast.',
    ],
  },
  {
    num: 3,
    tag: 'Solution',
    title: 'Human-Approved AI + Deterministic Guardrails',
    bullets: [
      'One unified bilingual workspace (Bangla / English toggle stored per user).',
      'AI proposes structured draft orders with verbatim quotes & confidence; deterministic code validates stock, integer BDT math & 01XXXXXXXXX phones.',
      'Zero silent mutations: no order, payment, or courier booking occurs without seller approval.',
    ],
  },
  {
    num: 4,
    tag: 'Users & Personas',
    title: 'Built Around Three Real Operational Roles',
    bullets: [
      'Ruma Akter (32, Dhaka Owner): Sells apparel via FB Page & evening Live; phone-first Bangla UI; full approval control.',
      'Tanvir Hasan (Part-Time Staff): Packs & ships orders; restricted from shop settings, KB policy edits & payment deletion.',
      'Demo Administrator (Read-Only Reviewer): Inspects RBAC, RLS isolation, lockouts & audit logs.',
    ],
  },
  {
    num: 5,
    tag: 'Core Product',
    title: 'Signature Closed Loop: Comment to Courier',
    bullets: [
      'Unified Inbox → Order Intake Agent → Deterministic Validators → Seller Edit/Approve.',
      'Atomic transaction: CONFIRMED order + stock decrement + payment record + SANDBOX confirmation.',
      'Delivery Agent proposes zone-priced courier → PACKED → SHIPPED → DELIVERED.',
    ],
  },
  {
    num: 6,
    tag: 'Secondary Loops',
    title: 'Content, bKash Reconciliation, Restock & KB Care',
    bullets: [
      'Content Studio drafts bilingual posts & Live scripts grounded strictly in DB prices & stock.',
      'Payments Agent matches sandbox bKash notifications to open dues; Care Agent cites KB or escalates when evidence is missing.',
      'Inventory Agent calculates 14-day sales velocity to suggest restock quantities; customer memory respects consent_marketing.',
    ],
  },
  {
    num: 7,
    tag: 'Security & Trust',
    title: 'PostgreSQL RLS, Hardened Auth & Injection Defense',
    bullets: [
      'Multi-tenant isolation enforced via PostgreSQL FORCE ROW LEVEL SECURITY and least-privilege role ds_rls_user.',
      'Passwords reject common/sequential/personal strings; 4 failed logins trigger a 15-minute lockout + audit event.',
      'Prompt-injection strings are isolated, change zero state, and log PROMPT_INJECTION_BLOCKED.',
    ],
  },
  {
    num: 8,
    tag: 'Business Model (HYPOTHESIS — NOT TRACTION)',
    title: 'Freemium Hypothesis & Success Instrumentation',
    bullets: [
      'Hypothesis: Free single-shop tier lowers onboarding friction for solo home sellers.',
      'Paid tier hypothesis: Monthly subscription for additional staff seats, multi-page sync & advanced insights — only if validated by sellers.',
      'Instrumented metrics: order conversion, error rate, confirmation time, stock-outs prevented, dues collected.',
    ],
  },
  {
    num: 9,
    tag: 'Roadmap',
    title: 'Honest Status: Implemented vs Simulated vs Planned',
    bullets: [
      'Implemented: Full React+TS SPA, Neon Postgres + RLS, single gateway, state machines, auth lockout, audit & 13 public routes.',
      'Sandbox-simulated: Meta/FB comments, WhatsApp, bKash notifications, Pathao/RedX/Steadfast tracking.',
      'Planned: Official Meta Graph/WhatsApp Cloud webhooks, live bKash merchant API, multi-page paid billing.',
    ],
  },
  {
    num: 10,
    tag: 'Risks & Ask',
    title: 'Risks, Mitigations & Hackathon Ask',
    bullets: [
      'Risk: LLM downtime or hallucination → Mitigated via rule-based deterministic fallback & integer BDT validation in code.',
      'Risk: Accidental staff overreach or cross-tenant leaks → Mitigated via RBAC + PostgreSQL RLS.',
      'Ask: Pilot feedback with 10–20 Dhaka social-commerce sellers to validate confirmation-time & stock-out reduction.',
    ],
  },
];

export const PitchDeckPage: React.FC = () => {
  const [idx, setIdx] = useState(0);
  const slide = SLIDES[idx];

  return (
    <PageLayout title="DokaanSathi 10-Slide Pitch Deck">
      <div className="mx-auto max-w-4xl space-y-4">
        <GlassCard strong className="min-h-[340px] flex flex-col justify-between p-6 sm:p-8">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <GlassBadge tone={slide.num === 8 ? 'amber' : 'green'}>
                Slide {slide.num} / {SLIDES.length} · {slide.tag}
              </GlassBadge>
              <span className="text-xs font-bold text-[#5B6B62]">DokaanSathi Alpha v1.0</span>
            </div>
            <h1 className="text-2xl font-extrabold text-[#17251E] sm:text-3xl">{slide.title}</h1>
            <ul className="space-y-3 pt-2 text-sm sm:text-base text-[#17251E]">
              {slide.bullets.map((b) => (
                <li key={b} className="flex items-start gap-2.5 rounded-xl bg-white/70 p-3">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#006A4E]" />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-6 flex items-center justify-between border-t border-[#17251E]/10 pt-4">
            <GlassButton
              variant="glass"
              disabled={idx === 0}
              onClick={() => setIdx((i) => Math.max(0, i - 1))}
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </GlassButton>
            <div className="flex flex-wrap justify-center gap-1.5">
              {SLIDES.map((s, i) => (
                <button
                  key={s.num}
                  type="button"
                  onClick={() => setIdx(i)}
                  aria-label={`Go to slide ${s.num}`}
                  className={`h-8 w-8 rounded-lg text-xs font-bold ds-transition ${
                    i === idx ? 'bg-[#006A4E] text-white' : 'bg-white/70 text-[#17251E]'
                  }`}
                >
                  {s.num}
                </button>
              ))}
            </div>
            <GlassButton
              variant="primary"
              disabled={idx === SLIDES.length - 1}
              onClick={() => setIdx((i) => Math.min(SLIDES.length - 1, i + 1))}
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </GlassButton>
          </div>
        </GlassCard>
      </div>
    </PageLayout>
  );
};
