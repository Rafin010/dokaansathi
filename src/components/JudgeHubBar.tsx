import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Globe, ShieldCheck, Sparkles, UserCheck } from 'lucide-react';
import { DokaanSathiLogo } from './Logo';
import { useApp } from '../contexts/AppContext';
import { bilingual, t } from '../lib/i18n';
import { cn } from './ui/GlassUI';

export const JUDGE_HUB_ROUTES = [
  { path: '/', labelEn: 'Landing', labelBn: 'হোম' },
  { path: '/app', labelEn: 'App', labelBn: 'অ্যাপ' },
  { path: '/demo-user', labelEn: 'Demo Seller', labelBn: 'সেলার ডেমো' },
  { path: '/demo-admin', labelEn: 'Demo Admin', labelBn: 'অ্যাডমিন ডেমো' },
  { path: '/admin', labelEn: 'Admin', labelBn: 'অ্যাডমিন' },
  { path: '/data', labelEn: 'Data', labelBn: 'ডেটা' },
  { path: '/security', labelEn: 'Security', labelBn: 'নিরাপত্তা' },
  { path: '/architecture', labelEn: 'Architecture', labelBn: 'আর্কিটেকচার' },
  { path: '/presentation', labelEn: 'Presentation', labelBn: 'প্রেজেন্টেশন' },
  { path: '/pitchdeck', labelEn: 'Pitch Deck', labelBn: 'পিচ ডেক' },
  { path: '/audit', labelEn: 'Audit', labelBn: 'অডিট' },
  { path: '/prompt', labelEn: 'Prompt', labelBn: 'প্রম্পট' },
  { path: '/docs', labelEn: 'Docs', labelBn: 'ডক্স' },
] as const;

export const JudgeHubBar: React.FC = () => {
  const { pathname } = useLocation();
  const { lang, toggleLang, user } = useApp();

  return (
    <header className="sticky top-0 z-40 px-2 pt-2 sm:px-4 sm:pt-3">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-[#006A4E] focus:px-4 focus:py-2 focus:text-white"
      >
        {t(lang, 'skipToMain')}
      </a>

      <div className="glass-surface-strong mx-auto max-w-7xl px-3 py-2.5 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Link
              to="/"
              className="flex items-center gap-2 rounded-xl pr-2 focus-visible:outline-none"
              aria-label="DokaanSathi Home"
            >
              <DokaanSathiLogo size={32} />
              <div className="leading-tight">
                <span className="block text-sm font-extrabold tracking-tight text-[#17251E]">
                  {t(lang, 'brandName')}
                </span>
                <span className="block text-[11px] font-medium text-[#5B6B62]">
                  {t(lang, 'tagline')}
                </span>
              </div>
            </Link>

            <span className="hidden items-center gap-1 rounded-full border border-[#006A4E]/20 bg-[#006A4E]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#006A4E] md:inline-flex">
              <Sparkles className="h-3 w-3" />
              Alpha v1.0 · {t(lang, 'sandboxLabel')}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {user ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#006A4E]/25 bg-white/80 px-2.5 py-1 text-xs font-semibold text-[#17251E]">
                <UserCheck className="h-3.5 w-3.5 text-[#006A4E]" />
                <span className="max-w-[110px] truncate">{user.display_name}</span>
                <span className="rounded-md bg-[#006A4E] px-1.5 py-0.5 text-[10px] uppercase text-white">
                  {user.role}
                </span>
              </span>
            ) : (
              <span className="hidden items-center gap-1 rounded-full border border-[#17251E]/10 bg-white/70 px-2.5 py-1 text-xs font-medium text-[#5B6B62] sm:inline-flex">
                <ShieldCheck className="h-3.5 w-3.5 text-[#006A4E]" />
                {bilingual(lang, 'ডেমো শপ মোড', 'Demo Shop Scope')}
              </span>
            )}

            <button
              type="button"
              onClick={toggleLang}
              aria-label={bilingual(lang, 'ভাষা পরিবর্তন করুন (English)', 'Switch Language (বাংলা)')}
              className="glass-pill inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-[#17251E] hover:bg-white"
            >
              <Globe className="h-3.5 w-3.5 text-[#006A4E]" />
              <span>{lang === 'bn' ? 'EN' : 'বাংলা'}</span>
            </button>
          </div>
        </div>

        {/* Persistent Judge Hub Navigation linking all 13 public routes */}
        <nav aria-label="Judge Hub" className="mt-2 border-t border-[#17251E]/10 pt-2">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:flex-wrap md:overflow-visible md:pb-0">
            <span className="shrink-0 rounded-lg bg-[#17251E] px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
              {t(lang, 'judgeHub')}
            </span>
            {JUDGE_HUB_ROUTES.map((route) => {
              const active = pathname === route.path;
              return (
                <Link
                  key={route.path}
                  to={route.path}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'shrink-0 rounded-xl px-2.5 py-1 text-[11px] font-semibold ds-transition',
                    active
                      ? 'bg-[#006A4E] text-white shadow-sm'
                      : 'bg-white/55 text-[#17251E] hover:bg-white/90 border border-white/60'
                  )}
                >
                  {lang === 'bn' ? route.labelBn : route.labelEn}
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </header>
  );
};
