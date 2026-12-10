import type { PoolClient } from 'pg';
import {
  DEMO_ADMIN_USER_ID,
  DEMO_SHOP_ID,
  RUMA_USER_ID,
  SECOND_SHOP_ID,
  TANVIR_USER_ID,
  hashPassword,
} from './security.js';
import { ROLE_PERMISSION_MATRIX } from '../../shared/domain.js';

const id = (group: string, num: number): string =>
  `11111111-${group}-4111-8111-${String(num).padStart(12, '0')}`;

export const PRODUCT_IDS = Array.from({ length: 12 }, (_, i) => id('1000', i + 1));
export const VARIANT_IDS = {
  jamdaniRed: id('2000', 1),
  jamdaniMaroon: id('2000', 2),
  threePieceMint: id('2000', 3),
  threePiecePeachLow: id('2000', 4),
  muslinEmerald: id('2000', 5),
  panjabiMOutOfStock: id('2000', 6),
  panjabiLWhite: id('2000', 7),
  hijabRose: id('2000', 8),
  kidsFrockPink: id('2000', 9),
  kurtiNavy: id('2000', 10),
  bedsheetOlive: id('2000', 11),
  tantMustard: id('2000', 12),
  chikankariIvory: id('2000', 13),
  kaftanTeal: id('2000', 14),
  ornaCrimson: id('2000', 15),
};

export const CUSTOMER_IDS = {
  nusrat: id('3000', 1),
  farhana: id('3000', 2),
  sadia: id('3000', 3),
  mahmudul: id('3000', 4),
  tasnim: id('3000', 5),
  rasheda: id('3000', 6),
  mehedi: id('3000', 7),
  shabnam: id('3000', 8),
};

export const CONV_IDS = {
  demoUnprocessed: id('4000', 1),
  pricePolicyQuestion: id('4000', 2),
  complaintReturn: id('4000', 3),
  completed1: id('4000', 4),
  completed2: id('4000', 5),
  completed3: id('4000', 6),
};

export async function seedDemoShop(client: PoolClient): Promise<void> {
  // Set session context for Ruma's shop during seeding
  await client.query("SELECT set_config('app.current_shop_id', $1, true)", [DEMO_SHOP_ID]);
  await client.query("SELECT set_config('app.auth_mode', 'auth_gateway', true)");

  // Clear existing demo shop data cleanly (idempotent re-seed)
  await client.query('DELETE FROM audit_events WHERE shop_id = $1', [DEMO_SHOP_ID]);
  await client.query('DELETE FROM memory_entries WHERE shop_id = $1', [DEMO_SHOP_ID]);
  await client.query('DELETE FROM kb_articles WHERE shop_id = $1', [DEMO_SHOP_ID]);
  await client.query('DELETE FROM agent_runs WHERE shop_id = $1', [DEMO_SHOP_ID]);
  await client.query('DELETE FROM content_drafts WHERE shop_id = $1', [DEMO_SHOP_ID]);
  await client.query('DELETE FROM shipments WHERE shop_id = $1', [DEMO_SHOP_ID]);
  await client.query('DELETE FROM payments WHERE shop_id = $1', [DEMO_SHOP_ID]);
  await client.query('DELETE FROM order_items WHERE shop_id = $1', [DEMO_SHOP_ID]);
  await client.query('DELETE FROM orders WHERE shop_id = $1', [DEMO_SHOP_ID]);
  await client.query('DELETE FROM messages WHERE shop_id = $1', [DEMO_SHOP_ID]);
  await client.query('DELETE FROM conversations WHERE shop_id = $1', [DEMO_SHOP_ID]);
  await client.query('DELETE FROM customers WHERE shop_id = $1', [DEMO_SHOP_ID]);
  await client.query('DELETE FROM variants WHERE shop_id = $1', [DEMO_SHOP_ID]);
  await client.query('DELETE FROM products WHERE shop_id = $1', [DEMO_SHOP_ID]);
  await client.query('DELETE FROM sessions WHERE shop_id = $1', [DEMO_SHOP_ID]);
  await client.query('DELETE FROM password_reset_tokens WHERE shop_id = $1', [DEMO_SHOP_ID]);
  await client.query('DELETE FROM auth_rate_limits WHERE shop_id = $1', [DEMO_SHOP_ID]);

  // Ensure shop row exists
  await client.query(
    `INSERT INTO shops (id, shop_id, name, owner_name, page_name, currency, delivery_zones)
     VALUES ($1, $1, $2, $3, $4, 'BDT', $5::jsonb)
     ON CONFLICT (id) DO UPDATE SET
       name = EXCLUDED.name,
       owner_name = EXCLUDED.owner_name,
       page_name = EXCLUDED.page_name,
       delivery_zones = EXCLUDED.delivery_zones`,
    [
      DEMO_SHOP_ID,
      "Ruma's Collection",
      'Ruma Akter',
      "Ruma's Collection BD",
      JSON.stringify({ inside_dhaka: 70, dhaka_suburb: 100, outside_dhaka: 130 }),
    ]
  );

  // Upsert demo users (salted scrypt hashes generated server-side, never exposed to client)
  const demoSecretSeed = process.env.DEMO_SEED_PASSWORD || 'RumaCollection!2026#BD';
  const users = [
    {
      id: RUMA_USER_ID,
      email: 'ruma@dokaansathi.demo',
      phone: '01700000101',
      role: 'owner',
      display_name: 'Ruma Akter',
      language: 'bn',
      permissions: Object.entries(ROLE_PERMISSION_MATRIX.owner).filter(([, v]) => v).map(([k]) => k),
    },
    {
      id: TANVIR_USER_ID,
      email: 'tanvir@dokaansathi.demo',
      phone: '01700000102',
      role: 'staff',
      display_name: 'Tanvir Hasan',
      language: 'bn',
      permissions: Object.entries(ROLE_PERMISSION_MATRIX.staff).filter(([, v]) => v).map(([k]) => k),
    },
    {
      id: DEMO_ADMIN_USER_ID,
      email: 'admin@dokaansathi.demo',
      phone: '01700000103',
      role: 'viewer',
      display_name: 'Demo Administrator',
      language: 'en',
      permissions: Object.entries(ROLE_PERMISSION_MATRIX.viewer).filter(([, v]) => v).map(([k]) => k),
    },
  ];

  for (const u of users) {
    await client.query(
      `INSERT INTO users (id, shop_id, email, phone, password_hash, role, display_name, language, permissions, failed_login_attempts, locked_until)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, 0, NULL)
       ON CONFLICT (id) DO UPDATE SET
         display_name = EXCLUDED.display_name,
         role = EXCLUDED.role,
         permissions = EXCLUDED.permissions,
         failed_login_attempts = 0,
         locked_until = NULL`,
      [
        u.id,
        DEMO_SHOP_ID,
        u.email,
        u.phone,
        hashPassword(demoSecretSeed),
        u.role,
        u.display_name,
        u.language,
        JSON.stringify(u.permissions),
      ]
    );
  }

  // 12 Products
  const products = [
    { id: PRODUCT_IDS[0], name_bn: 'লাল জামদানি শাড়ি', name_en: 'Red Jamdani Saree', category: 'Sarees', price_bdt: 2450, sku: 'DS-JAM-01' },
    { id: PRODUCT_IDS[1], name_bn: 'কটন থ্রি-পিস (প্যাস্টেল)', name_en: 'Cotton Three-Piece (Pastel)', category: 'Three-Piece', price_bdt: 1350, sku: 'DS-3PC-02' },
    { id: PRODUCT_IDS[2], name_bn: 'মসলিন প্রিন্ট শাড়ি', name_en: 'Muslin Print Saree', category: 'Sarees', price_bdt: 2850, sku: 'DS-MUS-03' },
    { id: PRODUCT_IDS[3], name_bn: 'এমব্রয়ডারি পাঞ্জাবি', name_en: 'Embroidered Panjabi', category: 'Panjabi', price_bdt: 1650, sku: 'DS-PAN-04' },
    { id: PRODUCT_IDS[4], name_bn: 'জর্জেট হিজাব সেট (৩ পিস)', name_en: 'Georgette Hijab Set (3-Pack)', category: 'Hijab', price_bdt: 680, sku: 'DS-HIJ-05' },
    { id: PRODUCT_IDS[5], name_bn: 'বেবি ফ্রক (কটন ফ্লোরাল)', name_en: 'Kids Cotton Floral Frock', category: 'Kids', price_bdt: 890, sku: 'DS-KID-06' },
    { id: PRODUCT_IDS[6], name_bn: 'লিনেন কুর্তি (নেভি)', name_en: 'Linen Kurti (Navy)', category: 'Kurti', price_bdt: 1150, sku: 'DS-KUR-07' },
    { id: PRODUCT_IDS[7], name_bn: 'হোমটেক্স কিং বেডশিট', name_en: 'Hometex King Bedsheet Set', category: 'Home Linen', price_bdt: 1790, sku: 'DS-BED-08' },
    { id: PRODUCT_IDS[8], name_bn: 'তাঁতের কটন শাড়ি', name_en: 'Tangail Tant Cotton Saree', category: 'Sarees', price_bdt: 1250, sku: 'DS-TAN-09' },
    { id: PRODUCT_IDS[9], name_bn: 'লন চিকেনকারি কুর্তি', name_en: 'Lawn Chikankari Kurti', category: 'Kurti', price_bdt: 1480, sku: 'DS-CHK-10' },
    { id: PRODUCT_IDS[10], name_bn: 'সেমি-পার্টি কাফতান', name_en: 'Semi-Party Kaftan', category: 'Kaftan', price_bdt: 1950, sku: 'DS-KAF-11' },
    { id: PRODUCT_IDS[11], name_bn: 'সফট কটন ওড়না', name_en: 'Soft Cotton Orna / Dupatta', category: 'Accessories', price_bdt: 520, sku: 'DS-ORN-12' },
  ];

  for (const p of products) {
    await client.query(
      `INSERT INTO products (id, shop_id, name_bn, name_en, category, price_bdt, sku, active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, true)`,
      [p.id, DEMO_SHOP_ID, p.name_bn, p.name_en, p.category, p.price_bdt, p.sku]
    );
  }

  // 15 Variants (including low-stock & out-of-stock)
  const variants = [
    { id: VARIANT_IDS.jamdaniRed, product_id: PRODUCT_IDS[0], size: 'Free Size', color: 'Red', stock: 6, low: 3 },
    { id: VARIANT_IDS.jamdaniMaroon, product_id: PRODUCT_IDS[0], size: 'Free Size', color: 'Maroon', stock: 4, low: 3 },
    { id: VARIANT_IDS.threePieceMint, product_id: PRODUCT_IDS[1], size: 'M', color: 'Mint', stock: 8, low: 3 },
    { id: VARIANT_IDS.threePiecePeachLow, product_id: PRODUCT_IDS[1], size: 'L', color: 'Peach', stock: 2, low: 4 },
    { id: VARIANT_IDS.muslinEmerald, product_id: PRODUCT_IDS[2], size: 'Free Size', color: 'Emerald', stock: 5, low: 2 },
    { id: VARIANT_IDS.panjabiMOutOfStock, product_id: PRODUCT_IDS[3], size: 'M', color: 'White', stock: 0, low: 3 },
    { id: VARIANT_IDS.panjabiLWhite, product_id: PRODUCT_IDS[3], size: 'L', color: 'White', stock: 5, low: 3 },
    { id: VARIANT_IDS.hijabRose, product_id: PRODUCT_IDS[4], size: 'Free Size', color: 'Dusty Rose', stock: 18, low: 5 },
    { id: VARIANT_IDS.kidsFrockPink, product_id: PRODUCT_IDS[5], size: '4-5Y', color: 'Pink', stock: 9, low: 3 },
    { id: VARIANT_IDS.kurtiNavy, product_id: PRODUCT_IDS[6], size: 'L', color: 'Navy', stock: 7, low: 3 },
    { id: VARIANT_IDS.bedsheetOlive, product_id: PRODUCT_IDS[7], size: 'King', color: 'Olive', stock: 4, low: 2 },
    { id: VARIANT_IDS.tantMustard, product_id: PRODUCT_IDS[8], size: 'Free Size', color: 'Mustard', stock: 11, low: 3 },
    { id: VARIANT_IDS.chikankariIvory, product_id: PRODUCT_IDS[9], size: 'M', color: 'Ivory', stock: 6, low: 3 },
    { id: VARIANT_IDS.kaftanTeal, product_id: PRODUCT_IDS[10], size: 'Free Size', color: 'Teal', stock: 3, low: 2 },
    { id: VARIANT_IDS.ornaCrimson, product_id: PRODUCT_IDS[11], size: 'Free Size', color: 'Crimson', stock: 14, low: 4 },
  ];

  for (const v of variants) {
    await client.query(
      `INSERT INTO variants (id, shop_id, product_id, size, color, stock, low_stock_threshold)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [v.id, DEMO_SHOP_ID, v.product_id, v.size, v.color, v.stock, v.low]
    );
  }

  // 8 Customers (synthetic fictional 01XXXXXXXXX Bangladeshi numbers & addresses)
  const customers = [
    { id: CUSTOMER_IDS.nusrat, name: 'Nusrat Jahan', phone: '01700001101', address: 'House 14, Road 6, Mirpur 10, Dhaka', zone: 'inside_dhaka', notes: 'Prefers COD and Red Jamdani collection', consent: true },
    { id: CUSTOMER_IDS.farhana, name: 'Farhana Kabir', phone: '01800001102', address: 'Flat 4B, Sector 7, Uttara, Dhaka', zone: 'inside_dhaka', notes: 'Repeat evening live buyer; size L Kurti', consent: true },
    { id: CUSTOMER_IDS.sadia, name: 'Sadia Rahman', phone: '01900001103', address: '22 Chawk Bazar, Kotwali, Chattogram', zone: 'outside_dhaka', notes: 'Opted out of promotional broadcasts', consent: false },
    { id: CUSTOMER_IDS.mahmudul, name: 'Mahmudul Hasan', phone: '01600001104', address: 'Road 12, Dhanmondi, Dhaka', zone: 'inside_dhaka', notes: 'Buys Panjabi & gift sarees', consent: true },
    { id: CUSTOMER_IDS.tasnim, name: 'Tasnim Tabassum', phone: '01500001105', address: 'Station Road, Bogura Sadar, Bogura', zone: 'outside_dhaka', notes: 'Asks delivery fee before confirming', consent: true },
    { id: CUSTOMER_IDS.rasheda, name: 'Rasheda Begum', phone: '01700001106', address: 'Block C, Banasree, Rampura, Dhaka', zone: 'inside_dhaka', notes: 'Returned bedsheet due to shade mismatch', consent: false },
    { id: CUSTOMER_IDS.mehedi, name: 'Mehedi Arif', phone: '01800001107', address: 'Savar Bus Stand, Savar, Dhaka', zone: 'dhaka_suburb', notes: 'Suburb delivery zone buyer', consent: true },
    { id: CUSTOMER_IDS.shabnam, name: 'Shabnam Chowdhury', phone: '01900001108', address: 'Zindabazar, Sylhet', zone: 'outside_dhaka', notes: 'Prefers bKash sandbox advance payment', consent: true },
  ];

  for (const c of customers) {
    await client.query(
      `INSERT INTO customers (id, shop_id, name, phone, address, zone, notes, consent_marketing)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [c.id, DEMO_SHOP_ID, c.name, c.phone, c.address, c.zone, c.notes, c.consent]
    );
  }

  // 6 Inbox Conversations + Messages
  const conversations = [
    { id: CONV_IDS.demoUnprocessed, customer_id: CUSTOMER_IDS.nusrat, channel: 'facebook_comment', status: 'open', unread: 1 },
    { id: CONV_IDS.pricePolicyQuestion, customer_id: CUSTOMER_IDS.tasnim, channel: 'facebook_message', status: 'open', unread: 1 },
    { id: CONV_IDS.complaintReturn, customer_id: CUSTOMER_IDS.rasheda, channel: 'whatsapp', status: 'open', unread: 1 },
    { id: CONV_IDS.completed1, customer_id: CUSTOMER_IDS.farhana, channel: 'whatsapp', status: 'resolved', unread: 0 },
    { id: CONV_IDS.completed2, customer_id: CUSTOMER_IDS.mahmudul, channel: 'facebook_message', status: 'resolved', unread: 0 },
    { id: CONV_IDS.completed3, customer_id: CUSTOMER_IDS.shabnam, channel: 'facebook_comment', status: 'resolved', unread: 0 },
  ];

  for (const conv of conversations) {
    await client.query(
      `INSERT INTO conversations (id, shop_id, customer_id, channel, status, unread_count)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [conv.id, DEMO_SHOP_ID, conv.customer_id, conv.channel, conv.status, conv.unread]
    );
  }

  const msgs = [
    // Exact demo loop message from section 13!
    {
      id: id('5000', 1),
      conv: CONV_IDS.demoUnprocessed,
      sender: 'buyer',
      body: 'আপু, লাল জামদানিটা আছে? দাম কত? ক্যাশ অন ডেলিভারি হবে? ঠিকানা: মিরপুর ১০, ঢাকা',
      minsAgo: 8,
    },
    {
      id: id('5000', 2),
      conv: CONV_IDS.pricePolicyQuestion,
      sender: 'buyer',
      body: 'আপু, ঢাকার বাইরে ডেলিভারি চার্জ কত আর সাইজ এক্সচেঞ্জ করা যাবে?',
      minsAgo: 35,
    },
    {
      id: id('5000', 3),
      conv: CONV_IDS.complaintReturn,
      sender: 'buyer',
      body: 'আগের বেডশিটটার কালার একটু আলাদা আসছে, রিটার্ন করতে চাই।',
      minsAgo: 90,
    },
    {
      id: id('5000', 4),
      conv: CONV_IDS.completed1,
      sender: 'buyer',
      body: 'L size Navy Linen Kurti 1 ta pathaben Uttara Sector 7 e.',
      minsAgo: 320,
    },
    {
      id: id('5000', 5),
      conv: CONV_IDS.completed1,
      sender: 'seller',
      body: '[SANDBOX] আপনার অর্ডার DS-1003 নিশ্চিত হয়েছে। ডেলিভারি ২৪-৪৮ ঘণ্টায়।',
      minsAgo: 300,
    },
    {
      id: id('5000', 6),
      conv: CONV_IDS.completed2,
      sender: 'buyer',
      body: 'White Panjabi L size 1 piece, Dhanmondi Road 12.',
      minsAgo: 620,
    },
    {
      id: id('5000', 7),
      conv: CONV_IDS.completed2,
      sender: 'seller',
      body: '[SANDBOX] অর্ডার DS-1004 প্যাকড হয়েছে এবং কুরিয়ারে পাঠানো হয়েছে।',
      minsAgo: 580,
    },
    {
      id: id('5000', 8),
      conv: CONV_IDS.completed3,
      sender: 'buyer',
      body: 'Sylhet Zindabazar e Muslin Saree lagbe, bKash advance korbo.',
      minsAgo: 1440,
    },
  ];

  for (const m of msgs) {
    await client.query(
      `INSERT INTO messages (id, shop_id, conversation_id, sender, body, simulated, created_at)
       VALUES ($1, $2, $3, $4, $5, true, now() - ($6 || ' minutes')::interval)`,
      [m.id, DEMO_SHOP_ID, m.conv, m.sender, m.body, String(m.minsAgo)]
    );
  }

  // 10 Orders covering ALL 8 statuses (DRAFT, PENDING_APPROVAL, CONFIRMED, PACKED, SHIPPED, DELIVERED, CANCELLED, RETURNED)
  // Includes 1 RETURNED and 1 PARTIAL payment with dues!
  const ordersSeed = [
    {
      id: id('6000', 1),
      code: 'DS-1001',
      customer_id: CUSTOMER_IDS.farhana,
      status: 'DELIVERED',
      variant_id: VARIANT_IDS.kurtiNavy,
      qty: 1,
      unit_price: 1150,
      delivery: 70,
      payment_method: 'cod',
      payment_amount: 1220,
      payment_status: 'PAID',
      payment_ref: 'COD-SETTLED-1001',
      courier: 'sandbox_pathao',
      ship_status: 'DELIVERED',
      daysAgo: 6,
    },
    {
      id: id('6000', 2),
      code: 'DS-1002',
      customer_id: CUSTOMER_IDS.sadia,
      status: 'DELIVERED',
      variant_id: VARIANT_IDS.threePieceMint,
      qty: 2,
      unit_price: 1350,
      delivery: 130,
      payment_method: 'bkash_sandbox',
      payment_amount: 1500,
      payment_status: 'PARTIAL', // Partial payment with ৳1,330 due!
      payment_ref: 'BKX-PARTIAL-1002',
      courier: 'sandbox_steadfast',
      ship_status: 'DELIVERED',
      daysAgo: 5,
    },
    {
      id: id('6000', 3),
      code: 'DS-1003',
      customer_id: CUSTOMER_IDS.mahmudul,
      status: 'SHIPPED',
      variant_id: VARIANT_IDS.panjabiLWhite,
      qty: 1,
      unit_price: 1650,
      delivery: 70,
      payment_method: 'cod',
      payment_amount: 0,
      payment_status: 'UNPAID',
      payment_ref: 'COD-OPEN-1003',
      courier: 'sandbox_pathao',
      ship_status: 'SHIPPED',
      daysAgo: 2,
    },
    {
      id: id('6000', 4),
      code: 'DS-1004',
      customer_id: CUSTOMER_IDS.shabnam,
      status: 'PACKED',
      variant_id: VARIANT_IDS.muslinEmerald,
      qty: 1,
      unit_price: 2850,
      delivery: 130,
      payment_method: 'bkash_sandbox',
      payment_amount: 2980,
      payment_status: 'PAID',
      payment_ref: 'BKX-9811420',
      courier: 'sandbox_steadfast',
      ship_status: 'PACKED',
      daysAgo: 2,
    },
    {
      id: id('6000', 5),
      code: 'DS-1005',
      customer_id: CUSTOMER_IDS.mehedi,
      status: 'CONFIRMED',
      variant_id: VARIANT_IDS.hijabRose,
      qty: 2,
      unit_price: 680,
      delivery: 100,
      payment_method: 'cod',
      payment_amount: 0,
      payment_status: 'UNPAID',
      payment_ref: 'COD-OPEN-1005',
      courier: 'sandbox_redx',
      ship_status: 'BOOKED',
      daysAgo: 1,
    },
    {
      id: id('6000', 6),
      code: 'DS-1006',
      customer_id: CUSTOMER_IDS.rasheda,
      status: 'RETURNED', // One RETURNED order!
      variant_id: VARIANT_IDS.bedsheetOlive,
      qty: 1,
      unit_price: 1790,
      delivery: 70,
      payment_method: 'bkash_sandbox',
      payment_amount: 1860,
      payment_status: 'REFUNDED',
      payment_ref: 'BKX-REFUND-1006',
      courier: 'sandbox_redx',
      ship_status: 'DELIVERED',
      daysAgo: 8,
    },
    {
      id: id('6000', 7),
      code: 'DS-1007',
      customer_id: CUSTOMER_IDS.tasnim,
      status: 'CANCELLED',
      variant_id: VARIANT_IDS.kidsFrockPink,
      qty: 1,
      unit_price: 890,
      delivery: 130,
      payment_method: 'cod',
      payment_amount: 0,
      payment_status: 'UNPAID',
      payment_ref: 'CANCELLED-1007',
      courier: 'sandbox_steadfast',
      ship_status: 'CANCELLED',
      daysAgo: 4,
    },
    {
      id: id('6000', 8),
      code: 'DS-1008',
      customer_id: CUSTOMER_IDS.farhana,
      status: 'PENDING_APPROVAL',
      variant_id: VARIANT_IDS.chikankariIvory,
      qty: 1,
      unit_price: 1480,
      delivery: 70,
      payment_method: 'cod',
      payment_amount: 0,
      payment_status: 'UNPAID',
      payment_ref: 'PENDING-1008',
      courier: 'sandbox_pathao',
      ship_status: 'PENDING',
      daysAgo: 0,
    },
    {
      id: id('6000', 9),
      code: 'DS-1009',
      customer_id: CUSTOMER_IDS.mehedi,
      status: 'DRAFT',
      variant_id: VARIANT_IDS.tantMustard,
      qty: 1,
      unit_price: 1250,
      delivery: 100,
      payment_method: 'cod',
      payment_amount: 0,
      payment_status: 'UNPAID',
      payment_ref: 'DRAFT-1009',
      courier: 'sandbox_redx',
      ship_status: 'PENDING',
      daysAgo: 0,
    },
    {
      id: id('6000', 10),
      code: 'DS-1010',
      customer_id: CUSTOMER_IDS.mahmudul,
      status: 'DELIVERED',
      variant_id: VARIANT_IDS.kaftanTeal,
      qty: 1,
      unit_price: 1950,
      delivery: 70,
      payment_method: 'bkash_sandbox',
      payment_amount: 2020,
      payment_status: 'PAID',
      payment_ref: 'BKX-7741201',
      courier: 'sandbox_pathao',
      ship_status: 'DELIVERED',
      daysAgo: 3,
    },
  ];

  for (let i = 0; i < ordersSeed.length; i++) {
    const o = ordersSeed[i];
    const subtotal = o.qty * o.unit_price;
    const total = subtotal + o.delivery;
    const approvedBy = ['CONFIRMED', 'PACKED', 'SHIPPED', 'DELIVERED', 'RETURNED'].includes(o.status)
      ? RUMA_USER_ID
      : null;

    await client.query(
      `INSERT INTO orders (id, shop_id, customer_id, order_code, status, subtotal_bdt, delivery_charge_bdt, total_bdt, approved_by, idempotency_key, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, now() - ($11 || ' days')::interval)`,
      [
        o.id,
        DEMO_SHOP_ID,
        o.customer_id,
        o.code,
        o.status,
        subtotal,
        o.delivery,
        total,
        approvedBy,
        `seed-${o.code.toLowerCase()}`,
        String(o.daysAgo),
      ]
    );

    await client.query(
      `INSERT INTO order_items (id, shop_id, order_id, variant_id, qty, unit_price_bdt)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [id('6100', i + 1), DEMO_SHOP_ID, o.id, o.variant_id, o.qty, o.unit_price]
    );

    await client.query(
      `INSERT INTO payments (id, shop_id, order_id, method, amount_bdt, status, reference, simulated)
       VALUES ($1, $2, $3, $4, $5, $6, $7, true)`,
      [id('6200', i + 1), DEMO_SHOP_ID, o.id, o.payment_method, o.payment_amount, o.payment_status, o.payment_ref]
    );

    await client.query(
      `INSERT INTO shipments (id, shop_id, order_id, courier, tracking_code, status, charge_bdt, simulated)
       VALUES ($1, $2, $3, $4, $5, $6, $7, true)`,
      [
        id('6300', i + 1),
        DEMO_SHOP_ID,
        o.id,
        o.courier,
        `SBX-${o.code.replace('DS-', '')}-BD`,
        o.ship_status,
        o.delivery,
      ]
    );
  }

  // 6 Knowledge Base articles (Section 9)
  const kbArticles = [
    {
      id: id('7000', 1),
      title: 'Delivery Charges & Zones (ডেলিভারি চার্জ ও জোন)',
      category: 'delivery',
      body: 'Inside Dhaka Metro: ৳70 flat rate. Dhaka Suburb (Savar, Gazipur, Keraniganj, Narayanganj): ৳100. Outside Dhaka (all other districts): ৳130.',
    },
    {
      id: id('7000', 2),
      title: 'Delivery Timeline (ডেলিভারি সময়সীমা)',
      category: 'delivery',
      body: 'Inside Dhaka deliveries arrive in 24 to 48 hours via Sandbox Pathao/RedX. Outside Dhaka deliveries take 3 to 5 working days via Sandbox Steadfast.',
    },
    {
      id: id('7000', 3),
      title: 'Return & Exchange Policy (রিটার্ন ও এক্সচেঞ্জ নিয়ম)',
      category: 'returns',
      body: 'Size exchange or return for defective/wrong-color items is accepted within 48 hours of delivery. An unboxing photo or video is required; return courier fee is waived for seller errors.',
    },
    {
      id: id('7000', 4),
      title: 'Payment Methods (পেমেন্ট ও ক্যাশ অন ডেলিভারি)',
      category: 'payments',
      body: 'Cash on Delivery (COD) is available across Bangladesh. Customers may also send full or partial advance via bKash (Sandbox simulation in DokaanSathi).',
    },
    {
      id: id('7000', 5),
      title: 'Size & Fabric Care Guide (সাইজ ও কাপড়ের যত্ন)',
      category: 'sizing',
      body: 'Kurti & Three-Piece chest sizing: M = 38", L = 40", XL = 42". Jamdani and Muslin sarees require dry-clean or gentle cold hand wash only.',
    },
    {
      id: id('7000', 6),
      title: 'Facebook Live Ordering FAQ (লাইভ সেশন অর্ডার নিয়ম)',
      category: 'faq',
      body: 'During evening Facebook Live sessions, comment the product name or SKU along with your delivery area, then confirm your 01XXXXXXXXX phone number and street address before dispatch.',
    },
  ];

  for (const kb of kbArticles) {
    await client.query(
      `INSERT INTO kb_articles (id, shop_id, title, body, category, active)
       VALUES ($1, $2, $3, $4, $5, true)`,
      [kb.id, DEMO_SHOP_ID, kb.title, kb.body, kb.category]
    );
  }

  // Persistent Memory entries with provenance
  const memories = [
    {
      id: id('7100', 1),
      customer_id: CUSTOMER_IDS.nusrat,
      kind: 'preference',
      content: 'Prefers traditional Red/Maroon Jamdani sarees and Cash on Delivery in Mirpur 10.',
      provenance: 'Extracted from historical order pattern + seller confirmation',
    },
    {
      id: id('7100', 2),
      customer_id: CUSTOMER_IDS.farhana,
      kind: 'sizing',
      content: 'Always orders size L (40" chest) for Kurtis and Three-Piece sets.',
      provenance: 'Confirmed during order DS-1001 & DS-1008',
    },
    {
      id: id('7100', 3),
      customer_id: CUSTOMER_IDS.sadia,
      kind: 'consent_note',
      content: 'Marketing consent disabled (consent_marketing = false); exclude from promo campaigns.',
      provenance: 'Customer preference flag recorded by Ruma Akter',
    },
    {
      id: id('7100', 4),
      customer_id: null,
      kind: 'shop_rule',
      content: 'Evening Live peak hours 8:00 PM - 10:30 PM BST; prioritize Pathao for Mirpur/Uttara.',
      provenance: 'Shop owner operational note',
    },
  ];

  for (const m of memories) {
    await client.query(
      `INSERT INTO memory_entries (id, shop_id, customer_id, kind, content, provenance)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [m.id, DEMO_SHOP_ID, m.customer_id, m.kind, m.content, m.provenance]
    );
  }

  // Seeded Content Drafts
  await client.query(
    `INSERT INTO content_drafts (id, shop_id, product_id, kind, body_bn, body_en, status)
     VALUES
     ($1, $2, $3, 'post', 'হাতে বোনা লাল জামদানি শাড়ি এখন স্টকে! মূল্য ৳২,৪৫০। ইনবক্স বা কমেন্টে আপনার ঠিকানা ও ফোন নম্বর দিন।', 'Handwoven Red Jamdani Saree back in stock! Price ৳2,450. Comment or inbox your phone and delivery area to order.', 'published_simulated'),
     ($4, $2, $5, 'caption', 'গরমে আরামদায়ক প্যাস্টেল কটন থ্রি-পিস — মাত্র ৳১,৩৫০! M ও L সাইজ সীমিত স্টকে আছে।', 'Breezy Pastel Cotton Three-Piece for summer — ৳1,350! Limited M & L stock.', 'draft')`,
    [id('7200', 1), DEMO_SHOP_ID, PRODUCT_IDS[0], id('7200', 2), PRODUCT_IDS[1]]
  );

  // Seeded Agent Run example
  await client.query(
    `INSERT INTO agent_runs (id, shop_id, agent, input_ref, output, confidence, validation_result, approved_by, status, mode)
     VALUES ($1, $2, 'OrderIntakeAgent', $3, $4::jsonb, 0.920, $5::jsonb, $6, 'approved', 'rule_based_fallback')`,
    [
      id('7300', 1),
      DEMO_SHOP_ID,
      `message:${id('5000', 4)}`,
      JSON.stringify({
        items: [{ variant_id: VARIANT_IDS.kurtiNavy, qty: 1 }],
        buyer: { name: 'Farhana Kabir', phone: '01800001102', address: 'Flat 4B, Sector 7, Uttara, Dhaka', zone: 'inside_dhaka' },
        confidence: 0.92,
        evidence: ['L size Navy Linen Kurti 1 ta pathaben Uttara Sector 7 e.'],
        missing_fields: [],
      }),
      JSON.stringify({ valid: true, errors: [] }),
      RUMA_USER_ID,
    ]
  );

  // 16 Seeded Audit Events (Section 13: >= 15 seeded audit events labelled SEEDED)
  const seededAudits = [
    ['Ruma Akter', 'owner', 'SHOP_INITIALIZED', 'shop', DEMO_SHOP_ID, { name: "Ruma's Collection" }],
    ['Ruma Akter', 'owner', 'PRODUCT_CREATED', 'product', PRODUCT_IDS[0], { sku: 'DS-JAM-01', price_bdt: 2450 }],
    ['Ruma Akter', 'owner', 'PRODUCT_CREATED', 'product', PRODUCT_IDS[1], { sku: 'DS-3PC-02', price_bdt: 1350 }],
    ['Ruma Akter', 'owner', 'PRODUCT_CREATED', 'product', PRODUCT_IDS[3], { sku: 'DS-PAN-04', price_bdt: 1650 }],
    ['Ruma Akter', 'owner', 'LOW_STOCK_ALERT_CONFIGURED', 'variant', VARIANT_IDS.threePiecePeachLow, { stock: 2, threshold: 4 }],
    ['Ruma Akter', 'owner', 'OUT_OF_STOCK_DETECTED', 'variant', VARIANT_IDS.panjabiMOutOfStock, { stock: 0 }],
    ['Ruma Akter', 'owner', 'ORDER_APPROVED', 'order', id('6000', 1), { order_code: 'DS-1001', total_bdt: 1220 }],
    ['Tanvir Hasan', 'staff', 'SHIPMENT_BOOKED', 'shipment', id('6300', 1), { courier: 'sandbox_pathao', tracking: 'SBX-1001-BD' }],
    ['Tanvir Hasan', 'staff', 'ORDER_DELIVERED', 'order', id('6000', 1), { status: 'DELIVERED' }],
    ['Ruma Akter', 'owner', 'PAYMENT_PARTIAL_RECORDED', 'payment', id('6200', 2), { amount_bdt: 1500, due_bdt: 1330 }],
    ['Ruma Akter', 'owner', 'ORDER_APPROVED', 'order', id('6000', 4), { order_code: 'DS-1004', total_bdt: 2980 }],
    ['Tanvir Hasan', 'staff', 'ORDER_PACKED', 'order', id('6000', 4), { status: 'PACKED' }],
    ['Ruma Akter', 'owner', 'ORDER_RETURNED', 'order', id('6000', 6), { order_code: 'DS-1006', refund_bdt: 1860 }],
    ['Ruma Akter', 'owner', 'ORDER_CANCELLED', 'order', id('6000', 7), { order_code: 'DS-1007' }],
    ['Ruma Akter', 'owner', 'CONTENT_PUBLISHED_SIMULATED', 'content_draft', id('7200', 1), { kind: 'post', sku: 'DS-JAM-01' }],
    ['Ruma Akter', 'owner', 'KB_ARTICLE_SEEDED', 'kb_article', id('7000', 1), { category: 'delivery', inside_dhaka: 70 }],
  ] as const;

  for (let i = 0; i < seededAudits.length; i++) {
    const [actor, role, action, entity, entityId, afterObj] = seededAudits[i];
    await client.query(
      `INSERT INTO audit_events (id, shop_id, actor, actor_role, action, entity, entity_id, before, after, source, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, NULL, $8::jsonb, 'SEEDED', now() - ($9 || ' hours')::interval)`,
      [
        id('8000', i + 1),
        DEMO_SHOP_ID,
        actor,
        role,
        action,
        entity,
        entityId,
        JSON.stringify(afterObj),
        String(120 - i * 5),
      ]
    );
  }

  // Seed hidden 2nd shop strictly for PostgreSQL RLS cross-tenant isolation verification
  await client.query("SELECT set_config('app.current_shop_id', $1, true)", [SECOND_SHOP_ID]);
  await client.query(
    `INSERT INTO shops (id, shop_id, name, owner_name, page_name, currency, delivery_zones)
     VALUES ($1, $1, 'Dhaka Crafts Test Shop', 'Private Owner', 'Dhaka Crafts Private', 'BDT', '{"inside_dhaka":80}'::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [SECOND_SHOP_ID]
  );
  await client.query(
    `INSERT INTO products (id, shop_id, name_bn, name_en, category, price_bdt, sku, active)
     VALUES ($1, $2, 'গোপন ক্রাফট টেস্ট পণ্য', 'Isolated Tenant Test Product', 'Crafts', 999, 'ISOLATED-01', true)
     ON CONFLICT (id) DO NOTHING`,
    ['22222222-1000-4222-8222-000000000001', SECOND_SHOP_ID]
  );

  // Restore session setting back to DEMO_SHOP_ID
  await client.query("SELECT set_config('app.current_shop_id', $1, true)", [DEMO_SHOP_ID]);
}
