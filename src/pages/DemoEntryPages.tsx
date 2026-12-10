import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, ShieldCheck, Store, UserCheck } from 'lucide-react';
import { PageLayout } from '../components/AppShell';
import { GlassBadge, GlassButton, GlassCard, SkeletonBlock } from '../components/ui/GlassUI';
import { useApp } from '../contexts/AppContext';
import { bilingual } from '../lib/i18n';

export const DemoUserPage: React.FC = () => {
  const navigate = useNavigate();
  const { lang, user, enterDemoRole } = useApp();
  const [entering, setEntering] = useState(false);

  const launch = async (persona: 'user' | 'staff') => {
    setEntering(true);
    const desiredRole = persona === 'staff' ? 'staff' : 'owner';
    if (user?.is_demo && user.role === desiredRole) {
      setEntering(false);
      navigate('/app?tab=inbox&demo=loop');
      return;
    }
    const u = await enterDemoRole(persona);
    setEntering(false);
    if (u) {
      navigate('/app?tab=inbox&demo=loop');
    }
  };

  useEffect(() => {
    if (!user) {
      void enterDemoRole('user');
    }
  }, [enterDemoRole, user]);

  return (
    <PageLayout title="Demo Seller Entry — Ruma's Collection">
      <div className="mx-auto max-w-3xl space-y-5">
        <GlassCard strong className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <GlassBadge tone="green">ONE-CLICK DEMO ENTRY</GlassBadge>
            <GlassBadge tone="neutral">Shop: Ruma&apos;s Collection (Dhaka)</GlassBadge>
          </div>
          <h1 className="text-2xl font-extrabold text-[#17251E]">
            {bilingual(
              lang,
              'রুমা আক্তারের লাইভ ওয়ার্কস্পেসে প্রবেশ করুন',
              "Enter Ruma Akter's Seller Workspace"
            )}
          </h1>
          <p className="text-sm leading-relaxed text-[#5B6B62]">
            {bilingual(
              lang,
              'সেশনটি স্বয়ংক্রিয়ভাবে "Ruma\'s Collection" ডেমো শপে সীমাবদ্ধ। ইনবক্সে একটি অপ্রক্রিয়াজাত বাংলা-ইংরেজি ক্রেতার মেসেজ ("আপু, লাল জামদানিটা আছে?...") অপেক্ষা করছে — ৩ মিনিটের কম সময়ে Comment-to-Courier লুপটি চালিয়ে দেখুন।',
              'This anonymous demo session is strictly isolated to "Ruma\'s Collection" via PostgreSQL RLS. An unprocessed Bangla-English buyer comment waits in the Inbox so you can run the full Comment-to-Courier loop in under 3 minutes.'
            )}
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            <GlassCard className="bg-white/80">
              <div className="flex items-center gap-2">
                <Store className="h-5 w-5 text-[#006A4E]" />
                <h2 className="font-bold text-[#17251E]">Ruma Akter (Owner)</h2>
              </div>
              <p className="mt-1 text-xs text-[#5B6B62]">
                {bilingual(
                  lang,
                  'পূর্ণ নিয়ন্ত্রণ: অর্ডার অনুমোদন, স্টক ও কুরিয়ার, কনটেন্ট স্টুডিও, পেমেন্ট।',
                  'Full shop control: order approvals, stock, courier booking, content & payments.'
                )}
              </p>
              <GlassButton
                variant="primary"
                className="mt-4 w-full"
                disabled={entering}
                onClick={() => void launch('user')}
              >
                {entering ? <SkeletonBlock className="h-4 w-20" /> : bilingual(lang, 'রুমার ইনবক্স খুলুন', "Open Ruma's Inbox")}
                <ArrowRight className="h-4 w-4" />
              </GlassButton>
            </GlassCard>

            <GlassCard className="bg-white/75">
              <div className="flex items-center gap-2">
                <UserCheck className="h-5 w-5 text-[#006A4E]" />
                <h2 className="font-bold text-[#17251E]">Tanvir Hasan (Staff)</h2>
              </div>
              <p className="mt-1 text-xs text-[#5B6B62]">
                {bilingual(
                  lang,
                  'সীমিত স্টাফ পারমিশন: ইনবক্স, অর্ডার অনুমোদন ও ডেলিভারি (সেটিংস বা পেমেন্ট ডিলিট নয়)।',
                  'Limited staff permissions: inbox, order approvals & delivery (no settings, no payment delete).'
                )}
              </p>
              <GlassButton
                variant="glass"
                className="mt-4 w-full"
                disabled={entering}
                onClick={() => void launch('staff')}
              >
                {bilingual(lang, 'তানভীর হিসেবে প্রবেশ করুন', 'Enter as Staff Tanvir')}
                <ArrowRight className="h-4 w-4" />
              </GlassButton>
            </GlassCard>
          </div>
        </GlassCard>
      </div>
    </PageLayout>
  );
};

export const DemoAdminPage: React.FC = () => {
  const navigate = useNavigate();
  const { lang, enterDemoRole } = useApp();
  const [entering, setEntering] = useState(false);

  const launchAdmin = async () => {
    setEntering(true);
    const u = await enterDemoRole('admin');
    setEntering(false);
    if (u) navigate('/admin');
  };

  useEffect(() => {
    void enterDemoRole('admin');
  }, [enterDemoRole]);

  return (
    <PageLayout title="Demo Administrator Entry">
      <div className="mx-auto max-w-2xl space-y-5">
        <GlassCard strong className="space-y-4">
          <GlassBadge tone="amber">READ-ONLY GOVERNANCE REVIEWER</GlassBadge>
          <h1 className="text-2xl font-extrabold text-[#17251E]">
            {bilingual(
              lang,
              'ডেমো অ্যাডমিনিস্ট্রেটর গভর্নেন্স ভিউ',
              'Demo Administrator Governance Entry'
            )}
          </h1>
          <p className="text-sm text-[#5B6B62]">
            {bilingual(
              lang,
              'অ্যাডমিনিস্ট্রেটর ভূমিকা শুধুমাত্র ডেমো শপের রোল ম্যাট্রিক্স, অনুমোদন কিউ, স্যান্ডবক্স স্ট্যাটাস এবং অডিট প্রমাণ রিভিউ করার জন্য (রিড-অনলি ভিউয়ার)।',
              'Demo Administrator operates as a read-only governance reviewer scoped strictly to the seeded demo shop — inspecting RBAC matrices, approval queues, sandbox status, and audit evidence.'
            )}
          </p>
          <GlassButton variant="primary" size="lg" disabled={entering} onClick={() => void launchAdmin()}>
            <ShieldCheck className="h-5 w-5" />
            {bilingual(lang, '/admin গভর্নেন্স কনসোল খুলুন', 'Open /admin Governance Console')}
            <ArrowRight className="h-4 w-4" />
          </GlassButton>
        </GlassCard>
      </div>
    </PageLayout>
  );
};
