import type {
  AuditSource,
  Channel,
  ContentKind,
  ContentStatus,
  CourierCode,
  DeliveryZone,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Sender,
  ShipmentStatus,
} from '../../shared/domain';

export interface ShopInfo {
  id: string;
  name: string;
  owner_name: string;
  page_name: string;
  currency: string;
  delivery_zones: Record<DeliveryZone, number>;
}

export interface Product {
  id: string;
  shop_id: string;
  name_bn: string;
  name_en: string;
  category: string;
  price_bdt: number;
  sku: string;
  active: boolean;
}

export interface Variant {
  id: string;
  shop_id: string;
  product_id: string;
  size: string;
  color: string;
  stock: number;
  low_stock_threshold: number;
}

export interface Customer {
  id: string;
  shop_id: string;
  name: string;
  phone: string;
  address: string;
  zone: DeliveryZone;
  notes: string;
  consent_marketing: boolean;
}

export interface Conversation {
  id: string;
  shop_id: string;
  customer_id: string;
  channel: Channel;
  status: string;
  unread_count: number;
  updated_at: string;
}

export interface Message {
  id: string;
  shop_id: string;
  conversation_id: string;
  sender: Sender;
  body: string;
  simulated: boolean;
  created_at: string;
}

export interface Order {
  id: string;
  shop_id: string;
  customer_id: string;
  order_code: string;
  status: OrderStatus;
  subtotal_bdt: number;
  delivery_charge_bdt: number;
  total_bdt: number;
  source_message_id: string | null;
  approved_by: string | null;
  idempotency_key: string;
  created_at: string;
  updated_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  variant_id: string;
  qty: number;
  unit_price_bdt: number;
}

export interface Payment {
  id: string;
  order_id: string;
  method: PaymentMethod;
  amount_bdt: number;
  status: PaymentStatus;
  reference: string | null;
  simulated: boolean;
  created_at: string;
}

export interface Shipment {
  id: string;
  order_id: string;
  courier: CourierCode;
  tracking_code: string;
  status: ShipmentStatus;
  charge_bdt: number;
  simulated: boolean;
  created_at: string;
}

export interface ContentDraft {
  id: string;
  product_id: string;
  kind: ContentKind;
  body_bn: string;
  body_en: string;
  status: ContentStatus;
  created_at: string;
}

export interface AgentRun {
  id: string;
  agent: string;
  input_ref: string;
  output: Record<string, unknown>;
  confidence: number | null;
  validation_result: Record<string, unknown>;
  approved_by: string | null;
  status: string;
  mode: string;
  created_at: string;
}

export interface MemoryEntry {
  id: string;
  customer_id: string | null;
  kind: string;
  content: string;
  provenance: string;
  expires_at: string | null;
  created_at: string;
}

export interface KbArticle {
  id: string;
  title: string;
  body: string;
  category: string;
  active: boolean;
}

export interface AuditEvent {
  id: string;
  actor: string;
  actor_role: string;
  action: string;
  entity: string;
  entity_id: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  source: AuditSource;
  created_at: string;
}

export interface InsightsData {
  today_sales_bdt: number;
  week_sales_bdt: number;
  pending_dues_bdt: number;
  repeat_buyers_count: number;
  total_orders_count: number;
  top_products: Array<{
    product_id: string;
    name_en: string;
    name_bn: string;
    units_sold: number;
    price_bdt: number;
  }>;
  stock_risks: Array<{
    variant_id: string;
    product_name_en: string;
    product_name_bn: string;
    size: string;
    color: string;
    stock: number;
    low_stock_threshold: number;
  }>;
}

export interface ShopState {
  shop: ShopInfo | null;
  products: Product[];
  variants: Variant[];
  customers: Customer[];
  conversations: Conversation[];
  messages: Message[];
  orders: Order[];
  order_items: OrderItem[];
  payments: Payment[];
  shipments: Shipment[];
  content_drafts: ContentDraft[];
  agent_runs: AgentRun[];
  memory_entries: MemoryEntry[];
  kb_articles: KbArticle[];
  audit_events: AuditEvent[];
  insights: InsightsData;
}

export interface IntakeProposalResponse {
  agent: string;
  mode: string;
  agent_run_id: string;
  conversation_id: string | null;
  customer_id: string | null;
  source_message_id: string | null;
  proposal: {
    items: Array<{ variant_id: string; qty: number }>;
    buyer: {
      name: string;
      phone: string;
      address: string;
      zone: DeliveryZone;
    };
    confidence: number;
    evidence: string[];
    missing_fields: string[];
  };
  resolved_items: Array<{
    variant_id: string;
    product_id: string;
    name_bn: string;
    name_en: string;
    size: string;
    color: string;
    qty: number;
    unit_price_bdt: number;
    available_stock: number;
  }>;
  totals: {
    subtotal_bdt: number;
    delivery_charge_bdt: number;
    total_bdt: number;
  };
  validation: {
    valid: boolean;
    errors: string[];
    duplicate_warning: string | null;
    clarification_needed: boolean;
    arithmetic_verified: boolean;
  };
  disclaimer: string;
  fallback_banner: string;
}
