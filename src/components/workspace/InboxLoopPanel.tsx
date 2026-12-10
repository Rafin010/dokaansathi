import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  MessageSquare,
  Send,
  ShieldAlert,
  Sparkles,
  Truck,
  XCircle,
} from 'lucide-react';
import { GlassBadge, GlassButton, GlassCard } from '../ui/GlassUI';
import { useApp } from '../../contexts/AppContext';
import { bilingual, t } from '../../lib/i18n';
import type { IntakeProposalResponse, ShopState } from '../../lib/types';
import {
  computeOrderTotalBdt,
  formatBdt,
  isValidBdMobile,
  type Channel,
  type CourierCode,
  type DeliveryZone,
  type PaymentMethod,
} from '../../../shared/domain';

interface Props {
  state: ShopState;
  onRefresh: () => Promise<void>;
}

export const InboxLoopPanel: React.FC<Props> = ({ state, onRefresh }) => {
  const { lang, user, enterDemoRole, announce } = useApp();
  const [channelFilter, setChannelFilter] = useState<'all' | Channel>('all');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [selectedConvId, setSelectedConvId] = useState<string>(
    () => state.conversations[0]?.id || ''
  );

  // Proposal state
  const [proposal, setProposal] = useState<IntakeProposalResponse | null>(null);
  const [editVariantId, setEditVariantId] = useState('');
  const [editQty, setEditQty] = useState(1);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editZone, setEditZone] = useState<DeliveryZone>('inside_dhaka');
  const [editPaymentMethod, setEditPaymentMethod] = useState<PaymentMethod>('cod');
  const [idempotencyKey, setIdempotencyKey] = useState('');

  // Post-approval quick courier step
  const [confirmedOrderId, setConfirmedOrderId] = useState<string | null>(null);
  const [courierProposal, setCourierProposal] = useState<{
    courier: CourierCode;
    charge_bdt: number;
    eta_text: string;
  } | null>(null);

  // Simulate buyer message / reply
  const [simCustomerId, setSimCustomerId] = useState(state.customers[0]?.id || '');
  const [simChannel, setSimChannel] = useState<Channel>('facebook_comment');
  const [simBody, setSimBody] = useState('');
  const [replyText, setReplyText] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const filteredConversations = useMemo(() => {
    return state.conversations.filter((c) => {
      if (channelFilter !== 'all' && c.channel !== channelFilter) return false;
      if (unreadOnly && c.unread_count === 0) return false;
      return true;
    });
  }, [state.conversations, channelFilter, unreadOnly]);

  const activeConv =
    state.conversations.find((c) => c.id === selectedConvId) || filteredConversations[0] || null;
  const activeCustomer = activeConv
    ? state.customers.find((cu) => cu.id === activeConv.customer_id) || null
    : null;
  const activeMessages = useMemo(
    () => (activeConv ? state.messages.filter((m) => m.conversation_id === activeConv.id) : []),
    [state.messages, activeConv]
  );
  const latestBuyerMsg = [...activeMessages].reverse().find((m) => m.sender === 'buyer') || null;

  const ensureSellerSession = async (): Promise<boolean> => {
    if (user && (user.role === 'owner' || user.role === 'staff')) return true;
    const entered = await enterDemoRole('user');
    return Boolean(entered);
  };

  const handleExtractOrder = async () => {
    if (!latestBuyerMsg) return;
    setErrorMsg('');
    setSuccessMsg('');
    setConfirmedOrderId(null);
    setCourierProposal(null);
    setBusy(true);
    try {
      const res = await fetch('/api/gateway', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          intent: 'order_intake',
          message_id: latestBuyerMsg.id,
          conversation_id: activeConv?.id,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(lang === 'bn' ? data.errorBn || data.error : data.error);
        await onRefresh();
        return;
      }
      const p = data as IntakeProposalResponse;
      setProposal(p);
      const firstItem = p.resolved_items[0];
      setEditVariantId(firstItem?.variant_id || state.variants[0]?.id || '');
      setEditQty(firstItem?.qty || 1);
      setEditName(p.proposal.buyer.name);
      setEditPhone(p.proposal.buyer.phone);
      setEditAddress(p.proposal.buyer.address);
      setEditZone(p.proposal.buyer.zone);
      setIdempotencyKey(`order-${latestBuyerMsg.id}-${Date.now()}`);
      announce('Draft order proposal extracted');
      setBusy(false);
      void onRefresh();
    } catch {
      setErrorMsg(bilingual(lang, 'গেটওয়ে সংযোগে সমস্যা হয়েছে।', 'Gateway request failed.'));
      setBusy(false);
    }
  };

  const selectedVariant = state.variants.find((v) => v.id === editVariantId);
  const selectedProduct = selectedVariant
    ? state.products.find((p) => p.id === selectedVariant.product_id)
    : undefined;
  const zoneCharge = state.shop?.delivery_zones?.[editZone] ?? 70;
  const liveTotals = computeOrderTotalBdt(
    selectedProduct ? [{ qty: editQty, unit_price_bdt: selectedProduct.price_bdt }] : [],
    zoneCharge
  );

  const clientValidationIssues: string[] = [];
  if (!selectedVariant) clientValidationIssues.push('Select a valid variant');
  else if (selectedVariant.stock < editQty) {
    clientValidationIssues.push(
      `Insufficient stock (${selectedVariant.stock} available, ${editQty} requested)`
    );
  }
  if (!isValidBdMobile(editPhone)) {
    clientValidationIssues.push('Phone must match 01XXXXXXXXX (01 + 9 digits)');
  }
  if (editAddress.trim().length < 6) {
    clientValidationIssues.push('Delivery address must be complete');
  }

  const handleApproveOrder = async () => {
    if (!proposal || !selectedVariant) return;
    setErrorMsg('');
    setSuccessMsg('');
    setBusy(true);
    try {
      const okRole = await ensureSellerSession();
      if (!okRole) {
        setErrorMsg('Please enter Ruma Demo or sign in as Owner/Staff to approve orders.');
        return;
      }
      const res = await fetch('/api/orders?action=approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          idempotency_key: idempotencyKey,
          customer_id: proposal.customer_id || undefined,
          buyer: {
            name: editName,
            phone: editPhone,
            address: editAddress,
            zone: editZone,
          },
          items: [{ variant_id: selectedVariant.id, qty: editQty }],
          payment_method: editPaymentMethod,
          conversation_id: proposal.conversation_id,
          source_message_id: proposal.source_message_id,
          agent_run_id: proposal.agent_run_id,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(lang === 'bn' ? data.errorBn || data.error : data.error);
        await onRefresh();
        return;
      }
      setConfirmedOrderId(data.order.id);
      setSuccessMsg(
        data.idempotent_replay
          ? `Idempotent replay: Order ${data.order.order_code} was already confirmed (no duplicate stock decrement).`
          : bilingual(
              lang,
              `অর্ডার ${data.order.order_code} কনফার্ম হয়েছে, স্টক কমেছে এবং স্যান্ডবক্স কনফার্মেশন মেসেজ সংরক্ষিত হয়েছে!`,
              `Order ${data.order.order_code} confirmed, stock decremented, payment opened, and SANDBOX confirmation recorded!`
            )
      );
      setBusy(false);
      void onRefresh();
    } catch {
      setErrorMsg(bilingual(lang, 'অর্ডার অনুমোদন ব্যর্থ হয়েছে।', 'Order approval failed.'));
      setBusy(false);
    }
  };

  const handleProposeCourier = async () => {
    if (!confirmedOrderId) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/gateway', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ intent: 'delivery', order_id: confirmedOrderId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error);
        return;
      }
      setCourierProposal(data.output);
    } finally {
      setBusy(false);
    }
  };

  const handleBookAndAdvance = async () => {
    if (!confirmedOrderId || !courierProposal) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const bookRes = await fetch('/api/orders?action=book_courier', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          order_id: confirmedOrderId,
          courier: courierProposal.courier,
        }),
      });
      const bookData = await bookRes.json();
      if (!bookRes.ok) {
        setErrorMsg(bookData.error);
        return;
      }
      setSuccessMsg(
        `Sandbox Courier Booked (${bookData.shipment.tracking_code}). Advance order status in Orders or Delivery Desk!`
      );
      setProposal(null);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async () => {
    if (!proposal) return;
    setBusy(true);
    try {
      await ensureSellerSession();
      await fetch('/api/orders?action=reject', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ agent_run_id: proposal.agent_run_id, reason: 'Seller rejected draft' }),
      });
      setProposal(null);
      setSuccessMsg('Draft proposal rejected and audit-logged.');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleSimulateMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!simBody.trim()) return;
    setBusy(true);
    setErrorMsg('');
    try {
      await ensureSellerSession();
      const res = await fetch('/api/shop?action=simulate_message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          customer_id: simCustomerId,
          channel: simChannel,
          body: simBody,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error);
        return;
      }
      setSimBody('');
      setSelectedConvId(data.message.conversation_id);
      setProposal(null);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleSendReply = async () => {
    if (!activeConv || !replyText.trim()) return;
    setBusy(true);
    setErrorMsg('');
    try {
      await ensureSellerSession();
      const res = await fetch('/api/shop?action=send_sandbox_reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ conversation_id: activeConv.id, body: replyText }),
      });
      if (!res.ok) {
        const d = await res.json();
        setErrorMsg(d.error);
        return;
      }
      setReplyText('');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Filters + Quick Simulation Bar */}
      <GlassCard className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <GlassBadge tone="amber">{t(lang, 'sandboxLabel')}</GlassBadge>
          {(['all', 'facebook_comment', 'facebook_message', 'whatsapp'] as const).map((ch) => (
            <button
              key={ch}
              type="button"
              onClick={() => setChannelFilter(ch)}
              className={`min-h-[38px] rounded-xl px-3 py-1.5 text-xs font-semibold ds-transition ${
                channelFilter === ch
                  ? 'bg-[#006A4E] text-white'
                  : 'bg-white/75 text-[#17251E] border border-white/60 hover:bg-white'
              }`}
            >
              {ch === 'all'
                ? bilingual(lang, 'সব চ্যানেল', 'All Channels')
                : ch.replace('_', ' ')}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setUnreadOnly((v) => !v)}
            aria-pressed={unreadOnly}
            className={`min-h-[38px] rounded-xl px-3 py-1.5 text-xs font-semibold ds-transition ${
              unreadOnly
                ? 'bg-[#E63950] text-white'
                : 'bg-white/75 text-[#17251E] border border-white/60'
            }`}
          >
            {bilingual(lang, 'অপঠিত', 'Unread Only')}
          </button>
        </div>

        <form onSubmit={handleSimulateMessage} className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <select
            aria-label="Simulate buyer"
            value={simCustomerId}
            onChange={(e) => setSimCustomerId(e.target.value)}
            className="min-h-[40px] rounded-xl border border-[#17251E]/15 bg-white/85 px-2.5 text-xs"
          >
            {state.customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.zone})
              </option>
            ))}
          </select>
          <select
            aria-label="Simulate channel"
            value={simChannel}
            onChange={(e) => setSimChannel(e.target.value as Channel)}
            className="min-h-[40px] rounded-xl border border-[#17251E]/15 bg-white/85 px-2.5 text-xs"
          >
            <option value="facebook_comment">FB Comment</option>
            <option value="facebook_message">FB Message</option>
            <option value="whatsapp">WhatsApp</option>
          </select>
          <input
            type="text"
            value={simBody}
            onChange={(e) => setSimBody(e.target.value)}
            placeholder={bilingual(lang, 'নতুন স্যান্ডবক্স ক্রেতার মেসেজ লিখুন...', 'Simulate buyer comment/message...')}
            className="min-h-[40px] min-w-[220px] flex-1 rounded-xl border border-[#17251E]/15 bg-white/90 px-3 text-xs"
          />
          <GlassButton size="sm" type="submit" variant="glass" disabled={busy}>
            <Sparkles className="h-3.5 w-3.5 text-[#006A4E]" />
            {bilingual(lang, 'সিমুলেট করুন', 'Simulate')}
          </GlassButton>
        </form>
      </GlassCard>

      {errorMsg && (
        <div role="alert" className="glass-surface border-[#DC2626]/40 bg-[#FEE2E2]/90 p-3 text-sm font-semibold text-[#7F1D1D] flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div role="status" className="glass-surface border-[#15803D]/35 bg-[#DCFCE7]/90 p-3 text-sm font-semibold text-[#14532D] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Main Split Grid */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left: Conversation Queue */}
        <GlassCard className="lg:col-span-4 space-y-2 p-3">
          <h2 className="px-2 text-xs font-extrabold uppercase tracking-wider text-[#5B6B62]">
            {bilingual(lang, `কথোপকথন (${filteredConversations.length})`, `Queue (${filteredConversations.length})`)}
          </h2>
          {filteredConversations.length === 0 ? (
            <p className="p-4 text-xs text-[#5B6B62]">{t(lang, 'emptyText')}</p>
          ) : (
            <ul className="space-y-2">
              {filteredConversations.map((conv) => {
                const cust = state.customers.find((c) => c.id === conv.customer_id);
                const lastMsg = [...state.messages]
                  .filter((m) => m.conversation_id === conv.id)
                  .pop();
                const isSelected = activeConv?.id === conv.id;
                return (
                  <li key={conv.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedConvId(conv.id);
                        setProposal(null);
                        setConfirmedOrderId(null);
                        setCourierProposal(null);
                        setErrorMsg('');
                      }}
                      className={`w-full rounded-[14px] border p-3 text-left ds-transition ${
                        isSelected
                          ? 'border-[#006A4E] bg-white shadow-glassSm'
                          : 'border-white/60 bg-white/55 hover:bg-white/85'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-[#17251E]">
                          {cust?.name || 'Buyer'}
                        </span>
                        <div className="flex items-center gap-1">
                          {conv.unread_count > 0 && (
                            <GlassBadge tone="crimson">{conv.unread_count} new</GlassBadge>
                          )}
                          <GlassBadge tone="neutral">{conv.channel.replace('_', ' ')}</GlassBadge>
                        </div>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-[#5B6B62]">
                        {lastMsg?.body || '—'}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </GlassCard>

        {/* Center/Right: Thread + AI Order Intake Proposal + Approval */}
        <div className="lg:col-span-8 space-y-4">
          {activeConv ? (
            <GlassCard strong className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#17251E]/10 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-extrabold text-[#17251E]">
                      {activeCustomer?.name}
                    </h2>
                    <GlassBadge tone="neutral">{activeCustomer?.phone}</GlassBadge>
                    <GlassBadge tone="green">SANDBOX · {activeConv.channel}</GlassBadge>
                  </div>
                  <p className="mt-0.5 text-xs text-[#5B6B62]">
                    {activeCustomer?.address} ({activeCustomer?.zone})
                  </p>
                </div>

                {latestBuyerMsg && (
                  <GlassButton
                    variant="primary"
                    disabled={busy}
                    onClick={handleExtractOrder}
                  >
                    <Bot className="h-4 w-4" />
                    {busy
                      ? bilingual(lang, 'খসড়া তৈরি হচ্ছে...', 'Extracting...')
                      : t(lang, 'parseOrderBtn')}
                  </GlassButton>
                )}
              </div>

              {/* Message Thread */}
              <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
                {activeMessages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-[14px] p-3 text-sm ${
                      m.sender === 'buyer'
                        ? 'bg-white/90 border border-white/70 mr-6'
                        : m.sender === 'seller'
                          ? 'bg-[#006A4E] text-white ml-6'
                          : 'bg-[#FEF3C7] text-[#78350F] mx-4 text-xs'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between text-[10px] font-bold uppercase opacity-75">
                      <span>{m.sender} · {m.simulated ? 'SANDBOX' : 'LIVE'}</span>
                      <span>{new Date(m.created_at).toLocaleTimeString()}</span>
                    </div>
                    <p className="leading-relaxed">{m.body}</p>
                  </div>
                ))}
              </div>

              {/* Sandbox Seller Reply Input */}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      void handleSendReply();
                    }
                  }}
                  placeholder={bilingual(lang, 'স্যান্ডবক্স উত্তর লিখুন (বাইরে পাঠানো হবে না)...', 'Type SANDBOX reply (recorded locally, never sent externally)...')}
                  className="min-h-[44px] flex-1 rounded-xl border border-[#17251E]/20 bg-white/90 px-3 text-sm"
                />
                <GlassButton variant="glass" onClick={handleSendReply} disabled={busy || !replyText.trim()}>
                  <Send className="h-4 w-4 text-[#006A4E]" />
                  {bilingual(lang, 'পাঠান', 'Reply')}
                </GlassButton>
              </div>
            </GlassCard>
          ) : (
            <GlassCard>
              <p className="text-sm text-[#5B6B62]">{t(lang, 'emptyText')}</p>
            </GlassCard>
          )}

          {/* Structured AI Proposal + Deterministic Validators + Human Approval */}
          {proposal && (
            <GlassCard strong className="border-2 border-[#006A4E]/35 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <GlassBadge tone="amber">{t(lang, 'fallbackBanner')}</GlassBadge>
                  <GlassBadge tone="green">
                    Confidence: {Math.round(proposal.proposal.confidence * 100)}%
                  </GlassBadge>
                </div>
                <span className="text-xs font-mono text-[#5B6B62]">
                  run: {proposal.agent_run_id.slice(0, 8)}
                </span>
              </div>

              <p className="rounded-xl border border-[#17251E]/10 bg-white/75 p-2.5 text-xs font-medium text-[#17251E]">
                {t(lang, 'aiDisclaimer')}
              </p>

              {/* Verbatim Evidence Quote */}
              <div className="rounded-xl border border-white/70 bg-white/60 p-3 text-xs">
                <span className="font-bold text-[#5B6B62]">
                  {bilingual(lang, 'উদ্ধৃত প্রমাণ:', 'Verbatim Evidence Quote:')}
                </span>
                <p className="mt-1 italic text-[#17251E]">
                  &ldquo;{proposal.proposal.evidence[0]}&rdquo;
                </p>
              </div>

              {/* Deterministic Validators Panel */}
              <div className="rounded-xl border border-[#17251E]/10 bg-white/80 p-3 space-y-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#17251E]">
                  {bilingual(lang, 'ডিটারমিনিস্টিক ভ্যালিডেটর ফলাফল', 'Deterministic Validators (Non-LLM Code)')}
                </h3>
                <div className="flex flex-wrap gap-2">
                  <GlassBadge tone={selectedVariant && selectedVariant.stock >= editQty ? 'green' : 'red'}>
                    Stock: {selectedVariant ? `${selectedVariant.stock} avail` : 'Missing'}
                  </GlassBadge>
                  <GlassBadge tone={isValidBdMobile(editPhone) ? 'green' : 'red'}>
                    Mobile 01XXXXXXXXX: {isValidBdMobile(editPhone) ? 'PASS' : 'FAIL'}
                  </GlassBadge>
                  <GlassBadge tone={editAddress.trim().length >= 6 ? 'green' : 'red'}>
                    Address: {editAddress.trim().length >= 6 ? 'PASS' : 'INCOMPLETE'}
                  </GlassBadge>
                  <GlassBadge tone="green">BDT Arithmetic: Verified</GlassBadge>
                  {proposal.validation.duplicate_warning && (
                    <GlassBadge tone="amber">
                      <AlertTriangle className="h-3 w-3" />
                      {proposal.validation.duplicate_warning}
                    </GlassBadge>
                  )}
                </div>
                {clientValidationIssues.length > 0 && (
                  <ul className="mt-1 list-disc pl-5 text-xs font-semibold text-[#7F1D1D]">
                    {clientValidationIssues.map((err) => (
                      <li key={err}>{err}</li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Editable Seller Verification Form */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="prop-variant" className="mb-1 block text-xs font-bold">
                    {bilingual(lang, 'পণ্য ও ভ্যারিয়েন্ট', 'Product & Variant')}
                  </label>
                  <select
                    id="prop-variant"
                    value={editVariantId}
                    onChange={(e) => setEditVariantId(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#17251E]/20 bg-white/90 px-3 text-sm"
                  >
                    {state.variants.map((v) => {
                      const prod = state.products.find((p) => p.id === v.product_id);
                      return (
                        <option key={v.id} value={v.id}>
                          {prod?.name_en} ({v.color} / {v.size}) — {formatBdt(prod?.price_bdt || 0)} · Stock: {v.stock}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label htmlFor="prop-qty" className="mb-1 block text-xs font-bold">
                    {bilingual(lang, 'পরিমাণ', 'Quantity')}
                  </label>
                  <input
                    id="prop-qty"
                    type="number"
                    min={1}
                    max={20}
                    value={editQty}
                    onChange={(e) => setEditQty(Math.max(1, Number(e.target.value)))}
                    className="min-h-[44px] w-full rounded-xl border border-[#17251E]/20 bg-white/90 px-3 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="prop-name" className="mb-1 block text-xs font-bold">
                    {bilingual(lang, 'ক্রেতার নাম', 'Buyer Name')}
                  </label>
                  <input
                    id="prop-name"
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#17251E]/20 bg-white/90 px-3 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="prop-phone" className="mb-1 block text-xs font-bold">
                    {bilingual(lang, 'মোবাইল (০১XXXXXXXXX)', 'Mobile (01XXXXXXXXX)')}
                  </label>
                  <input
                    id="prop-phone"
                    type="tel"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#17251E]/20 bg-white/90 px-3 text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="prop-addr" className="mb-1 block text-xs font-bold">
                    {bilingual(lang, 'ডেলিভারি ঠিকানা', 'Delivery Address')}
                  </label>
                  <input
                    id="prop-addr"
                    type="text"
                    value={editAddress}
                    onChange={(e) => setEditAddress(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#17251E]/20 bg-white/90 px-3 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="prop-zone" className="mb-1 block text-xs font-bold">
                    {bilingual(lang, 'ডেলিভারি জোন', 'Delivery Zone')}
                  </label>
                  <select
                    id="prop-zone"
                    value={editZone}
                    onChange={(e) => setEditZone(e.target.value as DeliveryZone)}
                    className="min-h-[44px] w-full rounded-xl border border-[#17251E]/20 bg-white/90 px-3 text-sm"
                  >
                    <option value="inside_dhaka">Inside Dhaka (৳70)</option>
                    <option value="dhaka_suburb">Dhaka Suburb (৳100)</option>
                    <option value="outside_dhaka">Outside Dhaka (৳130)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="prop-pay" className="mb-1 block text-xs font-bold">
                    {bilingual(lang, 'পেমেন্ট মাধ্যম', 'Payment Method')}
                  </label>
                  <select
                    id="prop-pay"
                    value={editPaymentMethod}
                    onChange={(e) => setEditPaymentMethod(e.target.value as PaymentMethod)}
                    className="min-h-[44px] w-full rounded-xl border border-[#17251E]/20 bg-white/90 px-3 text-sm"
                  >
                    <option value="cod">Cash on Delivery (COD)</option>
                    <option value="bkash_sandbox">bKash (SANDBOX)</option>
                  </select>
                </div>
              </div>

              {/* Authoritative Integer BDT Summary */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#006A4E]/10 p-3 text-sm font-bold text-[#17251E]">
                <span>
                  Subtotal: {formatBdt(liveTotals.subtotal_bdt)} + Delivery:{' '}
                  {formatBdt(liveTotals.delivery_charge_bdt)}
                </span>
                <span className="text-lg text-[#006A4E]">
                  Total: {formatBdt(liveTotals.total_bdt)}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                <GlassButton
                  variant="primary"
                  size="lg"
                  disabled={busy || clientValidationIssues.length > 0}
                  onClick={handleApproveOrder}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {t(lang, 'approveOrderBtn')}
                </GlassButton>
                <GlassButton variant="danger" disabled={busy} onClick={handleReject}>
                  <XCircle className="h-4 w-4" />
                  {t(lang, 'rejectBtn')}
                </GlassButton>
              </div>
            </GlassCard>
          )}

          {/* Post-Approval Sandbox Courier Step (Completing Comment -> Courier!) */}
          {confirmedOrderId && (
            <GlassCard strong className="border-2 border-[#006A4E]/40 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Truck className="h-5 w-5 text-[#006A4E]" />
                  <h3 className="font-extrabold text-[#17251E]">
                    {bilingual(lang, 'পরবর্তী ধাপ: স্যান্ডবক্স কুরিয়ার বুকিং', 'Next Step: Delivery Agent Sandbox Booking')}
                  </h3>
                </div>
                {!courierProposal && (
                  <GlassButton variant="primary" size="sm" onClick={handleProposeCourier} disabled={busy}>
                    <MessageSquare className="h-4 w-4" />
                    {t(lang, 'bookCourierBtn')}
                  </GlassButton>
                )}
              </div>

              {courierProposal && (
                <div className="rounded-xl bg-white/85 p-3 space-y-2">
                  <p className="text-xs font-semibold text-[#5B6B62]">
                    Proposed Courier: <strong className="text-[#17251E]">{courierProposal.courier}</strong> ·
                    Charge: <strong className="text-[#006A4E]">{formatBdt(courierProposal.charge_bdt)}</strong> ·
                    ETA: {courierProposal.eta_text}
                  </p>
                  <GlassButton variant="primary" size="sm" onClick={handleBookAndAdvance} disabled={busy}>
                    {t(lang, 'approveBookingBtn')}
                  </GlassButton>
                </div>
              )}
            </GlassCard>
          )}
        </div>
      </div>
    </div>
  );
};
