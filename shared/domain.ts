export type Language = 'bn' | 'en';
export type UserRole = 'owner' | 'staff' | 'viewer';
export type Channel = 'facebook_comment' | 'facebook_message' | 'whatsapp';
export type Sender = 'buyer' | 'seller' | 'system';

export type OrderStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'CONFIRMED'
  | 'PACKED'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'RETURNED';

export type PaymentMethod = 'cod' | 'bkash_sandbox';
export type PaymentStatus = 'UNPAID' | 'PARTIAL' | 'PAID' | 'REFUNDED';

export type CourierCode = 'sandbox_pathao' | 'sandbox_redx' | 'sandbox_steadfast';
export type ShipmentStatus = 'PENDING' | 'BOOKED' | 'PACKED' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';

export type ContentKind = 'post' | 'caption' | 'reply' | 'script';
export type ContentStatus = 'draft' | 'approved' | 'published_simulated';
export type AuditSource = 'SEEDED' | 'DEMO' | 'LIVE';

export type DeliveryZone = 'inside_dhaka' | 'dhaka_suburb' | 'outside_dhaka';

export const DELIVERY_ZONE_CHARGES_BDT: Record<DeliveryZone, number> = {
  inside_dhaka: 70,
  dhaka_suburb: 100,
  outside_dhaka: 130,
};

export const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  DRAFT: ['PENDING_APPROVAL', 'CANCELLED'],
  PENDING_APPROVAL: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PACKED', 'CANCELLED'],
  PACKED: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: ['RETURNED'],
  CANCELLED: [],
  RETURNED: [],
};

export const PAYMENT_TRANSITIONS: Record<PaymentStatus, PaymentStatus[]> = {
  UNPAID: ['PARTIAL', 'PAID'],
  PARTIAL: ['PAID'],
  PAID: ['REFUNDED'],
  REFUNDED: [],
};

export function isValidOrderTransition(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_TRANSITIONS[from]?.includes(to) ?? false;
}

export function isValidPaymentTransition(from: PaymentStatus, to: PaymentStatus): boolean {
  return PAYMENT_TRANSITIONS[from]?.includes(to) ?? false;
}

export function isValidBdMobile(phone: string): boolean {
  return /^01[3-9]\d{8}$/.test(phone.trim());
}

export function computeOrderTotalBdt(
  items: Array<{ qty: number; unit_price_bdt: number }>,
  deliveryChargeBdt: number
): { subtotal_bdt: number; delivery_charge_bdt: number; total_bdt: number } {
  const subtotal_bdt = items.reduce((sum, item) => {
    const qty = Math.trunc(item.qty);
    const price = Math.trunc(item.unit_price_bdt);
    return sum + qty * price;
  }, 0);
  const delivery = Math.trunc(deliveryChargeBdt);
  return {
    subtotal_bdt,
    delivery_charge_bdt: delivery,
    total_bdt: subtotal_bdt + delivery,
  };
}

export function formatBdt(amount: number): string {
  return `৳${Math.trunc(amount).toLocaleString('en-US')}`;
}

export const AI_DISCLAIMER_EN =
  'AI-generated draft - the seller reviews and approves before anything is sent or booked.';
export const AI_DISCLAIMER_BN =
  'এআই-তৈরি খসড়া — বিক্রেতা যাচাই ও অনুমোদন না করা পর্যন্ত কোনো বার্তা বা কুরিয়ার বুকিং পাঠানো হয় না।';
export const FALLBACK_BANNER_EN =
  'Rule-based fallback - not AI-generated';
export const FALLBACK_BANNER_BN =
  'নিয়মভিত্তিক ফলব্যাক খসড়া — এআই মডেল দ্বারা তৈরি নয়';

export interface RolePermissions {
  canViewInbox: boolean;
  canReplyInbox: boolean;
  canApproveOrders: boolean;
  canManageDelivery: boolean;
  canManagePayments: boolean;
  canDeletePayments: boolean;
  canEditProducts: boolean;
  canEditSettings: boolean;
  canExportOrDeleteShop: boolean;
  canRunContentStudio: boolean;
}

export const ROLE_PERMISSION_MATRIX: Record<UserRole, RolePermissions> = {
  owner: {
    canViewInbox: true,
    canReplyInbox: true,
    canApproveOrders: true,
    canManageDelivery: true,
    canManagePayments: true,
    canDeletePayments: true,
    canEditProducts: true,
    canEditSettings: true,
    canExportOrDeleteShop: true,
    canRunContentStudio: true,
  },
  staff: {
    canViewInbox: true,
    canReplyInbox: true,
    canApproveOrders: true,
    canManageDelivery: true,
    canManagePayments: true,
    canDeletePayments: false,
    canEditProducts: false,
    canEditSettings: false,
    canExportOrDeleteShop: false,
    canRunContentStudio: false,
  },
  viewer: {
    canViewInbox: true,
    canReplyInbox: false,
    canApproveOrders: false,
    canManageDelivery: false,
    canManagePayments: false,
    canDeletePayments: false,
    canEditProducts: false,
    canEditSettings: false,
    canExportOrDeleteShop: false,
    canRunContentStudio: false,
  },
};

export function validatePasswordStrength(
  password: string,
  context?: { displayName?: string; phone?: string; email?: string }
): { valid: boolean; messageEn: string; messageBn: string } {
  const trimmed = password;
  if (trimmed.length < 8) {
    return {
      valid: false,
      messageEn: 'Password must be at least 8 characters long.',
      messageBn: 'পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।',
    };
  }

  const lower = trimmed.toLowerCase();
  const banned = new Set([
    '1234',
    '123456',
    '12345678',
    '123456789',
    '1234567890',
    'password',
    'password123',
    'qwerty',
    'qwerty123',
    'admin123',
    'letmein',
    'welcome1',
    'dokaansathi',
    'abc12345',
  ]);
  if (banned.has(lower)) {
    return {
      valid: false,
      messageEn: 'Password is too common or weak. Choose a stronger passphrase.',
      messageBn: 'এই পাসওয়ার্ডটি খুবই সাধারণ বা দুর্বল। আরও শক্তিশালী পাসওয়ার্ড দিন।',
    };
  }

  // Repeated single character e.g. aaaaaaaa or 11111111
  if (/^(.)\1+$/.test(trimmed)) {
    return {
      valid: false,
      messageEn: 'Password cannot consist of repeated identical characters.',
      messageBn: 'একই অক্ষর বারবার ব্যবহার করে পাসওয়ার্ড দেওয়া যাবে না।',
    };
  }

  // Sequential ascending/descending characters of length >= 6
  const isSequential = (s: string) => {
    if (s.length < 8) return false;
    let asc = true;
    let desc = true;
    for (let i = 1; i < s.length; i++) {
      const diff = s.charCodeAt(i) - s.charCodeAt(i - 1);
      if (diff !== 1) asc = false;
      if (diff !== -1) desc = false;
    }
    return asc || desc;
  };
  if (isSequential(lower)) {
    return {
      valid: false,
      messageEn: 'Sequential character passwords are not allowed.',
      messageBn: 'ধারাবাহিক অক্ষর বা সংখ্যার পাসওয়ার্ড গ্রহণযোগ্য নয়।',
    };
  }

  if (context?.displayName) {
    const normName = context.displayName.trim().toLowerCase();
    if (normName.length >= 3 && (lower === normName || lower.includes(normName.replace(/\s+/g, '')))) {
      return {
        valid: false,
        messageEn: 'Password must not match your display name.',
        messageBn: 'পাসওয়ার্ড আপনার নামের সাথে মিলতে পারবে না।',
      };
    }
  }

  if (context?.phone) {
    const cleanPhone = context.phone.trim();
    if (cleanPhone.length >= 6 && lower.includes(cleanPhone.toLowerCase())) {
      return {
        valid: false,
        messageEn: 'Password must not contain your phone number.',
        messageBn: 'পাসওয়ার্ডে আপনার ফোন নম্বর থাকতে পারবে না।',
      };
    }
  }

  if (context?.email) {
    const emailLocal = context.email.split('@')[0]?.toLowerCase();
    if (emailLocal && emailLocal.length >= 3 && lower === emailLocal) {
      return {
        valid: false,
        messageEn: 'Password must not match your email handle.',
        messageBn: 'পাসওয়ার্ড আপনার ইমেইল নামের সমান হতে পারবে না।',
      };
    }
  }

  return {
    valid: true,
    messageEn: 'Password meets security policy.',
    messageBn: 'পাসওয়ার্ড নিরাপত্তা নীতিমালা পূরণ করেছে।',
  };
}
