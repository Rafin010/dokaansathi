import type { Language } from '../../shared/domain';

const DICT = {
  brandName: { bn: 'দোকানসাথী', en: 'DokaanSathi' },
  tagline: { bn: 'কমেন্ট থেকে কুরিয়ার', en: 'From comment to courier' },
  judgeHub: { bn: 'জাজ হাব', en: 'Judge Hub' },
  skipToMain: { bn: 'মূল অংশে যান', en: 'Skip to main content' },
  demoUserBtn: { bn: 'রুমা (সেলার) ডেমো', en: 'Enter Ruma Demo' },
  demoAdminBtn: { bn: 'অ্যাডমিন ডেমো', en: 'Enter Admin Demo' },
  openWorkspace: { bn: 'ওয়ার্কস্পেস খুলুন', en: 'Open Workspace' },
  sandboxLabel: { bn: 'স্যান্ডবক্স সিমুলেশন', en: 'SANDBOX SIMULATION' },
  aiDisclaimer: {
    bn: 'এআই-তৈরি খসড়া — বিক্রেতা যাচাই ও অনুমোদন না করা পর্যন্ত কোনো বার্তা বা কুরিয়ার বুকিং পাঠানো হয় না।',
    en: 'AI-generated draft - the seller reviews and approves before anything is sent or booked.',
  },
  fallbackBanner: {
    bn: 'নিয়মভিত্তিক ফলব্যাক খসড়া — এআই মডেল দ্বারা তৈরি নয়',
    en: 'Rule-based fallback - not AI-generated',
  },
  navInbox: { bn: 'ইনবক্স', en: 'Inbox' },
  navOrders: { bn: 'অর্ডার', en: 'Orders' },
  navProducts: { bn: 'পণ্য', en: 'Products' },
  navMore: { bn: 'আরও', en: 'More' },
  navContent: { bn: 'কনটেন্ট স্টুডিও', en: 'Content Studio' },
  navCustomers: { bn: 'ক্রেতা ও মেমোরি', en: 'Customers' },
  navPayments: { bn: 'পেমেন্ট লেজার', en: 'Payments' },
  navDelivery: { bn: 'ডেলিভারি ডেস্ক', en: 'Delivery' },
  navInsights: { bn: 'ইনসাইটস', en: 'Insights' },
  navCare: { bn: 'কেয়ার এজেন্ট', en: 'Care Agent' },
  navAuth: { bn: 'অ্যাকাউন্ট / লগইন', en: 'Account / Auth' },
  parseOrderBtn: { bn: 'অর্ডার খসড়া তৈরি করুন', en: 'Extract Draft Order' },
  approveOrderBtn: { bn: 'অনুমোদন ও স্টক কমান', en: 'Approve & Confirm Order' },
  rejectBtn: { bn: 'বাতিল / এড়িয়ে যান', en: 'Reject Proposal' },
  bookCourierBtn: { bn: 'স্যান্ডবক্স কুরিয়ার প্রস্তাব', en: 'Propose Sandbox Courier' },
  approveBookingBtn: { bn: 'বুকিং অনুমোদন করুন', en: 'Approve Booking' },
  loadingText: { bn: 'লোড হচ্ছে...', en: 'Loading...' },
  emptyText: { bn: 'এখানে কোনো তথ্য পাওয়া যায়নি।', en: 'No records found here yet.' },
  confirmDestructive: { bn: 'আপনি কি নিশ্চিত?', en: 'Are you sure?' },
  cancel: { bn: 'বাতিল', en: 'Cancel' },
  confirm: { bn: 'নিশ্চিত করুন', en: 'Confirm' },
} as const;

export type DictKey = keyof typeof DICT;

export function t(lang: Language, key: DictKey): string {
  return DICT[key][lang];
}

export function bilingual(lang: Language, bn: string, en: string): string {
  return lang === 'bn' ? bn : en;
}
