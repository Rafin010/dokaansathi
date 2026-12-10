import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Lock,
  MessageSquare,
  PackageCheck,
  ShieldCheck,
  Store,
  Truck,
  UserCheck,
} from 'lucide-react';
import { PageLayout } from '../components/AppShell';
import { GlassBadge, GlassButton, GlassCard } from '../components/ui/GlassUI';
import { useApp } from '../contexts/AppContext';
import { bilingual, t } from '../lib/i18n';

export const LandingPage: React.FC = () => {
  const { lang } = useApp();

  const loopSteps = [
    { step: '1', label: bilingual(lang, 'ইনবক্স মেসেজ (স্যান্ডবক্স)', 'Buyer Message Arrives'), icon: <MessageSquare className="h-4 w-4 text-[#006A4E]" /> },
    { step: '2', label: bilingual(lang, 'অর্কেস্ট্রেটর প্রেক্ষাপট', 'Authorized Context'), icon: <Lock className="h-4 w-4 text-[#006A4E]" /> },
    { step: '3', label: bilingual(lang, 'ইনটেক এজেন্ট খসড়া', 'Structured Intake Draft'), icon: <Bot className="h-4 w-4 text-[#006A4E]" /> },
    { step: '4', label: bilingual(lang, 'ডিটারমিনিস্টিক যাচাই', 'Deterministic Validators'), icon: <ShieldCheck className="h-4 w-4 text-[#006A4E]" /> },
    { step: '5', label: bilingual(lang, 'বিক্রেতার অনুমোদন', 'Seller Reviews & Approves'), icon: <UserCheck className="h-4 w-4 text-[#006A4E]" /> },
    { step: '6', label: bilingual(lang, 'স্টক ও পেমেন্ট এন্ট্রি', 'Atomic Order & Stock'), icon: <PackageCheck className="h-4 w-4 text-[#006A4E]" /> },
    { step: '7', label: bilingual(lang, 'কুরিয়ার ও ট্র্যাকিং', 'Courier Booking & Transit'), icon: <Truck className="h-4 w-4 text-[#006A4E]" /> },
    { step: '8', label: bilingual(lang, 'স্যান্ডবক্স নিশ্চিতকরণ', 'SANDBOX Confirmation'), icon: <CheckCircle2 className="h-4 w-4 text-[#006A4E]" /> },
  ];

  const capabilities = [
    { item: 'Unified Inbox (FB Comments, Messenger, WhatsApp)', status: 'Sandbox-simulated', tone: 'amber' as const },
    { item: 'Comment-to-Courier AI Order Intake + Deterministic Validators', status: 'Implemented', tone: 'green' as const },
    { item: 'Strict Order & Payment State Machines + Idempotent Approval', status: 'Implemented', tone: 'green' as const },
    { item: 'PostgreSQL Multi-Tenant RLS + 4-Attempt Auth Lockout', status: 'Implemented', tone: 'green' as const },
    { item: 'bKash & Courier Adapters (Pathao / RedX / Steadfast)', status: 'Sandbox-simulated', tone: 'amber' as const },
    { item: 'Live Meta Webhook & Paid Multi-Page Tier Billing', status: 'Planned', tone: 'neutral' as const },
  ];

  return (
    <PageLayout title="DokaanSathi — From Comment to Courier">
      <div className="space-y-6">
        {/* Hero */}
        <GlassCard strong className="p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-2">
            <GlassBadge tone="green">Alpha v1.0</GlassBadge>
            <GlassBadge tone="amber">{t(lang, 'sandboxLabel')}</GlassBadge>
            <GlassBadge tone="neutral">Bangla + English</GlassBadge>
          </div>

          <h1 className="mt-4 max-w-3xl text-3xl font-extrabold tracking-tight text-[#17251E] sm:text-4xl">
            {bilingual(
              lang,
              'দোকানসাথী — ফেসবুক কমেন্ট ও হোয়াটসঅ্যাপ থেকে সরাসরি কুরিয়ার পর্যন্ত',
              'DokaanSathi — From Comment to Courier for Bangladeshi Home Sellers'
            )}
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-[#5B6B62]">
            {bilingual(
              lang,
              'বাংলা-ইংরেজি অগোছালো ক্রেতার মেসেজকে যাচাইকৃত ও বিক্রেতা-অনুমোদিত অর্ডারে রূপান্তর করুন, সাথে সাথে লাইভ স্টক, পেমেন্ট লেজার এবং কুরিয়ার ট্র্যাকিং রাখুন এক জায়গায়।',
              'Convert unstructured Bangla/English Facebook & WhatsApp buyer messages into deterministic, seller-approved orders while tracking inventory, dues, and sandbox courier delivery in one mobile-first workspace.'
            )}
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/demo-user">
              <GlassButton variant="primary" size="lg">
                <Store className="h-4 w-4" />
                {t(lang, 'demoUserBtn')}
                <ArrowRight className="h-4 w-4" />
              </GlassButton>
            </Link>
            <Link to="/demo-admin">
              <GlassButton variant="glass" size="lg">
                <ShieldCheck className="h-4 w-4 text-[#006A4E]" />
                {t(lang, 'demoAdminBtn')}
              </GlassButton>
            </Link>
            <Link to="/presentation">
              <GlassButton variant="glass" size="lg">
                {bilingual(lang, '৩-মিনিটের ডেমো গাইড', '3-Minute Demo Script')}
              </GlassButton>
            </Link>
          </div>
        </GlassCard>

        {/* Problem vs Solution */}
        <div className="grid gap-4 md:grid-cols-2">
          <GlassCard className="space-y-2 border-[#E63950]/25">
            <GlassBadge tone="crimson">{bilingual(lang, 'সমস্যা', 'The Daily Problem')}</GlassBadge>
            <h2 className="text-lg font-extrabold text-[#17251E]">
              {bilingual(
                lang,
                'কমেন্ট ও চ্যাটের ভিড়ে অর্ডার হারিয়ে যায়, খাতায় হিসাব ভুল হয়',
                'Revenue Leaks Daily Across Comments, Chats & Paper Notebooks'
              )}
            </h2>
            <p className="text-sm text-[#5B6B62]">
              {bilingual(
                lang,
                'হোম-বেসড বিক্রেতারা ফেসবুক লাইভের কমেন্ট ও ইনবক্সে অর্ডার হারান, স্টক শেষ হয়ে যাওয়া পণ্য ডাবল-সেল করেন, কে টাকা দিয়েছে ভুলে যান এবং পার্সেলের অবস্থা দেখতে পান না।',
                'Home sellers lose orders buried in live comments and chats, track stock and dues in paper notebooks, double-sell out-of-stock variants, forget partial payments, and lack parcel visibility.'
              )}
            </p>
          </GlassCard>

          <GlassCard className="space-y-2 border-[#006A4E]/25">
            <GlassBadge tone="green">{bilingual(lang, 'সমাধান', 'The DokaanSathi Solution')}</GlassBadge>
            <h2 className="text-lg font-extrabold text-[#17251E]">
              {bilingual(
                lang,
                'মানব-অনুমোদিত অর্ডার, কোডে নির্ধারিত হিসাব, শূন্য অন্ধকার অনুমান',
                'Human-Approved Proposals, Deterministic Math, Zero Silent AI Mutations'
              )}
            </h2>
            <p className="text-sm text-[#5B6B62]">
              {bilingual(
                lang,
                'একটি সিঙ্গেল গেটওয়ে দিয়ে ইনটেক খসড়া তৈরি হয়, তবে স্টক, টাকার হিসাব ও ফোন নম্বর যাচাই হয় নির্ধারিত কোডে। বিক্রেতা অনুমোদন না করা পর্যন্ত কোনো অর্ডার বা কুরিয়ার বুক হয় না।',
                'One single gateway drafts structured proposals from Bangla/English text, while stock, BDT arithmetic, and 01XXXXXXXXX validation run deterministically in code. Nothing commits without human approval.'
              )}
            </p>
          </GlassCard>
        </div>

        {/* 8-Step Comment-to-Courier Diagram */}
        <GlassCard strong className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-extrabold text-[#17251E]">
              {bilingual(lang, 'সিগনেচার লুপ: কমেন্ট থেকে কুরিয়ার', 'Signature Closed Loop: Comment to Courier')}
            </h2>
            <Link to="/architecture" className="text-xs font-bold text-[#006A4E] underline">
              {bilingual(lang, 'আর্কিটেকচার বিস্তারিত দেখুন', 'Inspect Full Architecture →')}
            </Link>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {loopSteps.map((s) => (
              <div
                key={s.step}
                className="flex items-center gap-3 rounded-2xl border border-white/70 bg-white/75 p-3"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#006A4E] text-xs font-extrabold text-white">
                  {s.step}
                </span>
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#17251E]">
                  {s.icon}
                  <span>{s.label}</span>
                </div>
              </div>
            ))}
          </div>
        </GlassCard>

        {/* Personas + Business Hypothesis */}
        <div className="grid gap-4 lg:grid-cols-3">
          <GlassCard className="space-y-1.5">
            <GlassBadge tone="green">Persona (a) · Owner</GlassBadge>
            <h3 className="font-extrabold text-[#17251E]">Ruma Akter, 32 (Dhaka)</h3>
            <p className="text-xs text-[#5B6B62]">
              Sells Jamdani, Three-Piece & Kurtis via Facebook Page and evening Live sessions. Phone-first, prefers Bangla UI, needs full approval & stock control.
            </p>
          </GlassCard>

          <GlassCard className="space-y-1.5">
            <GlassBadge tone="neutral">Persona (b) · Staff</GlassBadge>
            <h3 className="font-extrabold text-[#17251E]">Tanvir Hasan (Part-Time)</h3>
            <p className="text-xs text-[#5B6B62]">
              Packs orders and updates courier delivery status. Holds inbox/order/delivery permissions, blocked from shop settings or payment deletion.
            </p>
          </GlassCard>

          <GlassCard className="space-y-1.5">
            <GlassBadge tone="amber">Persona (c) · Governance</GlassBadge>
            <h3 className="font-extrabold text-[#17251E]">Demo Administrator</h3>
            <p className="text-xs text-[#5B6B62]">
              Read-only viewer reviewing RBAC, RLS isolation, security lockouts, prompt-injection logs, and audit evidence.
            </p>
          </GlassCard>
        </div>

        {/* Business Model Hypothesis & Capability Matrix */}
        <div className="grid gap-4 lg:grid-cols-2">
          <GlassCard className="space-y-2">
            <GlassBadge tone="amber">Business Model Hypothesis (Not Traction)</GlassBadge>
            <h2 className="text-base font-extrabold text-[#17251E]">
              Freemium Single-Shop → Paid Multi-Seat Tier
            </h2>
            <p className="text-xs text-[#5B6B62]">
              Free single-shop tier for solo sellers; paid tier with extra staff seats, multiple Facebook pages, and advanced insights only if validated by sellers.
            </p>
            <p className="text-xs font-semibold text-[#17251E]">
              Instrumented KPIs: order conversion, error rate, confirmation time, stock-outs prevented, dues collected.
            </p>
          </GlassCard>

          <GlassCard className="space-y-2">
            <h2 className="text-base font-extrabold text-[#17251E]">Capability Labels</h2>
            <ul className="space-y-1.5 text-xs">
              {capabilities.map((c) => (
                <li key={c.item} className="flex items-center justify-between gap-2 rounded-xl bg-white/70 px-3 py-1.5">
                  <span className="font-medium text-[#17251E]">{c.item}</span>
                  <GlassBadge tone={c.tone}>{c.status}</GlassBadge>
                </li>
              ))}
            </ul>
          </GlassCard>
        </div>
      </div>
    </PageLayout>
  );
};
