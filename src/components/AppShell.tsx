import React from 'react';
import { JudgeHubBar } from './JudgeHubBar';
import { useApp } from '../contexts/AppContext';
import { bilingual } from '../lib/i18n';

export const PageLayout: React.FC<{
  title: string;
  children: React.ReactNode;
  hideFooter?: boolean;
  bottomSlot?: React.ReactNode;
}> = ({ title, children, hideFooter = false, bottomSlot }) => {
  const { lang } = useApp();

  React.useEffect(() => {
    document.title = `${title} | DokaanSathi`;
  }, [title]);

  return (
    <div className="min-h-screen bg-[#EDF2EE] text-[#17251E] flex flex-col">
      <JudgeHubBar />
      <main id="main-content" className="ds-fade-rise mx-auto w-full max-w-7xl flex-1 px-3 py-4 sm:px-4 sm:py-6">
        {children}
      </main>
      {bottomSlot}
      {!hideFooter && (
        <footer className="mx-auto w-full max-w-7xl px-3 pb-6 pt-2 sm:px-4">
          <div className="glass-surface px-4 py-3 text-xs text-[#5B6B62] flex flex-wrap items-center justify-between gap-2">
            <span>
              DokaanSathi Alpha v1.0 —{' '}
              {bilingual(
                lang,
                'বাংলাদেশি সোশ্যাল-কমার্স বিক্রেতাদের জন্য স্যান্ডবক্স অপারেটিং সিস্টম।',
                'Sandbox social-commerce OS for Bangladeshi home-based sellers.'
              )}
            </span>
            <span>
              {bilingual(
                lang,
                'Facebook, WhatsApp, bKash ও কুরিয়ার অ্যাডাপ্টারগুলো এখানে স্যান্ডবক্স সিমুলেটেড।',
                'Meta/Facebook, WhatsApp, bKash & courier adapters run in labelled SANDBOX simulation.'
              )}
            </span>
          </div>
        </footer>
      )}
    </div>
  );
};
