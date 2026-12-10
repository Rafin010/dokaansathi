import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, LogOut, ShieldAlert, UserPlus } from 'lucide-react';
import { GlassBadge, GlassButton, GlassCard, NativeGlassDialog } from './ui/GlassUI';
import { useApp } from '../contexts/AppContext';
import { bilingual } from '../lib/i18n';
import { validatePasswordStrength } from '../../shared/domain';

export const AuthDialog: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const { lang, user, refreshSession, logout, announce } = useApp();
  const [mode, setMode] = useState<'login' | 'signup' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [shopName, setShopName] = useState('');
  const [phone, setPhone] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [sandboxIssuedToken, setSandboxIssuedToken] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');
    setBusy(true);
    try {
      const res = await fetch('/api/auth?action=login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(lang === 'bn' ? data.errorBn || data.error : data.error);
        return;
      }
      await refreshSession();
      announce('Logged in successfully');
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');
    const check = validatePasswordStrength(password, { displayName, phone, email });
    if (!check.valid) {
      setErrorMsg(lang === 'bn' ? check.messageBn : check.messageEn);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/auth?action=signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          display_name: displayName,
          shop_name: shopName,
          email,
          phone,
          password,
          language: lang,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(lang === 'bn' ? data.errorBn || data.error : data.error);
        return;
      }
      await refreshSession();
      announce('Account created');
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleRequestReset = async () => {
    setErrorMsg('');
    setStatusMsg('');
    setBusy(true);
    try {
      const res = await fetch('/api/auth?action=request_reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      setStatusMsg(lang === 'bn' ? data.messageBn || data.message : data.message);
      if (data.sandbox_reset_token) {
        setSandboxIssuedToken(data.sandbox_reset_token);
        setResetToken(data.sandbox_reset_token);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      const res = await fetch('/api/auth?action=confirm_reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: resetToken, new_password: password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(lang === 'bn' ? data.errorBn || data.error : data.error);
        return;
      }
      setStatusMsg(bilingual(lang, 'পাসওয়ার্ড আপডেট হয়েছে। এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।', 'Password reset complete. Sign in with your new password.'));
      setMode('login');
      setPassword('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <NativeGlassDialog
      open={open}
      onClose={onClose}
      title={bilingual(lang, 'সুরক্ষিত অ্যাকাউন্ট ও অথেনটিকেশন', 'Hardened Shop Authentication')}
      titleId="auth-dialog-title"
    >
      {user && (
        <GlassCard className="mb-4 bg-white/80 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[#5B6B62]">
                {bilingual(lang, 'বর্তমান সেশন', 'Current Session')}
              </p>
              <p className="text-sm font-bold text-[#17251E]">
                {user.display_name} ({user.role}) — {user.shop_name}
              </p>
            </div>
            <GlassButton
              size="sm"
              variant="danger"
              onClick={async () => {
                await logout();
                onClose();
              }}
            >
              <LogOut className="h-3.5 w-3.5" />
              {bilingual(lang, 'লগআউট', 'Logout')}
            </GlassButton>
          </div>
        </GlassCard>
      )}

      <div className="mb-4 flex gap-2">
        <GlassButton
          size="sm"
          variant={mode === 'login' ? 'primary' : 'glass'}
          onClick={() => {
            setMode('login');
            setErrorMsg('');
          }}
        >
          <Lock className="h-3.5 w-3.5" />
          {bilingual(lang, 'সাইন ইন', 'Sign In')}
        </GlassButton>
        <GlassButton
          size="sm"
          variant={mode === 'signup' ? 'primary' : 'glass'}
          onClick={() => {
            setMode('signup');
            setErrorMsg('');
          }}
        >
          <UserPlus className="h-3.5 w-3.5" />
          {bilingual(lang, 'নতুন শপ খুলুন', 'Sign Up')}
        </GlassButton>
        <GlassButton
          size="sm"
          variant={mode === 'reset' ? 'primary' : 'glass'}
          onClick={() => {
            setMode('reset');
            setErrorMsg('');
          }}
        >
          <KeyRound className="h-3.5 w-3.5" />
          {bilingual(lang, 'পাসওয়ার্ড রিসেট', 'Reset')}
        </GlassButton>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="mb-3 flex items-start gap-2 rounded-xl border border-[#DC2626]/30 bg-[#FEE2E2] p-3 text-xs font-semibold text-[#7F1D1D]"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {statusMsg && (
        <div
          role="status"
          className="mb-3 rounded-xl border border-[#15803D]/30 bg-[#DCFCE7] p-3 text-xs font-semibold text-[#14532D]"
        >
          {statusMsg}
        </div>
      )}

      {mode === 'login' && (
        <form onSubmit={handleLogin} className="space-y-3">
          <div>
            <label htmlFor="auth-email" className="mb-1 block text-xs font-bold text-[#17251E]">
              {bilingual(lang, 'ইমেইল', 'Email')}
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-[#17251E]/20 bg-white/90 px-3 py-2.5 text-sm"
            />
          </div>
          <div>
            <label htmlFor="auth-pw" className="mb-1 block text-xs font-bold text-[#17251E]">
              {bilingual(lang, 'পাসওয়ার্ড', 'Password')}
            </label>
            <div className="flex gap-2">
              <input
                id="auth-pw"
                type={showPw ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-[#17251E]/20 bg-white/90 px-3 py-2.5 text-sm"
              />
              <button
                type="button"
                aria-pressed={showPw}
                aria-label={showPw ? 'Hide password' : 'Show password'}
                onClick={() => setShowPw((s) => !s)}
                className="glass-pill rounded-xl px-3"
              >
                {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <p className="mt-1 text-[11px] text-[#5B6B62]">
              {bilingual(
                lang,
                'পরপর ৪ বার ভুল পাসওয়ার্ড দিলে অ্যাকাউন্ট ১৫ মিনিটের জন্য লক হয় ও অডিট লগ হয়।',
                '4 consecutive failed attempts lock the account for 15 minutes and write an audit event.'
              )}
            </p>
          </div>
          <GlassButton type="submit" variant="primary" className="w-full" disabled={busy}>
            {bilingual(lang, 'সাইন ইন করুন', 'Sign In')}
          </GlassButton>
        </form>
      )}

      {mode === 'signup' && (
        <form onSubmit={handleSignup} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="su-name" className="mb-1 block text-xs font-bold">
                {bilingual(lang, 'বিক্রেতার নাম', 'Display Name')}
              </label>
              <input
                id="su-name"
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-xl border border-[#17251E]/20 bg-white/90 px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="su-shop" className="mb-1 block text-xs font-bold">
                {bilingual(lang, 'দোকানের নাম', 'Shop Name')}
              </label>
              <input
                id="su-shop"
                type="text"
                required
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                className="w-full rounded-xl border border-[#17251E]/20 bg-white/90 px-3 py-2.5 text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="su-email" className="mb-1 block text-xs font-bold">
                {bilingual(lang, 'ইমেইল', 'Email')}
              </label>
              <input
                id="su-email"
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-[#17251E]/20 bg-white/90 px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="su-phone" className="mb-1 block text-xs font-bold">
                {bilingual(lang, 'মোবাইল (০১XXXXXXXXX)', 'Mobile (01XXXXXXXXX)')}
              </label>
              <input
                id="su-phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-xl border border-[#17251E]/20 bg-white/90 px-3 py-2.5 text-sm"
              />
            </div>
          </div>
          <div>
            <label htmlFor="su-pw" className="mb-1 block text-xs font-bold">
              {bilingual(lang, 'শক্তিশালী পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)', 'Strong Password (min 8 chars)')}
            </label>
            <input
              id="su-pw"
              type={showPw ? 'text' : 'password'}
              required
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-describedby="su-pw-rules"
              className="w-full rounded-xl border border-[#17251E]/20 bg-white/90 px-3 py-2.5 text-sm"
            />
            <p id="su-pw-rules" className="mt-1 text-[11px] text-[#5B6B62]">
              {bilingual(
                lang,
                'দুর্বল/সাধারণ পাসওয়ার্ড (1234, 12345678, password, qwerty, পুনরাবৃত্তি, নাম বা ফোন নম্বর) বাতিল হবে।',
                'Rejects weak/common strings (1234, 12345678, password, qwerty, repeated/sequential chars, name or phone).'
              )}
            </p>
          </div>
          <GlassButton type="submit" variant="primary" className="w-full" disabled={busy}>
            {bilingual(lang, 'নিরাপদ শপ তৈরি করুন', 'Create Isolated Shop')}
          </GlassButton>
        </form>
      )}

      {mode === 'reset' && (
        <form onSubmit={handleConfirmReset} className="space-y-3">
          <div>
            <label htmlFor="rst-email" className="mb-1 block text-xs font-bold">
              {bilingual(lang, 'অ্যাকাউন্ট ইমেইল', 'Account Email')}
            </label>
            <div className="flex gap-2">
              <input
                id="rst-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-[#17251E]/20 bg-white/90 px-3 py-2 text-sm"
              />
              <GlassButton size="sm" onClick={handleRequestReset} disabled={busy || !email}>
                {bilingual(lang, 'টোকেন পাঠান', 'Issue Token')}
              </GlassButton>
            </div>
          </div>
          {sandboxIssuedToken && (
            <div className="rounded-xl border border-[#006A4E]/25 bg-[#006A4E]/10 p-2.5 text-xs">
              <GlassBadge tone="green">SANDBOX RESET TOKEN</GlassBadge>
              <p className="mt-1 break-all font-mono text-[11px]">{sandboxIssuedToken}</p>
            </div>
          )}
          <div>
            <label htmlFor="rst-token" className="mb-1 block text-xs font-bold">
              {bilingual(lang, 'ওয়ান-টাইম রিসেট টোকেন', 'One-Time Reset Token')}
            </label>
            <input
              id="rst-token"
              type="text"
              required
              value={resetToken}
              onChange={(e) => setResetToken(e.target.value)}
              className="w-full rounded-xl border border-[#17251E]/20 bg-white/90 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="rst-pw" className="mb-1 block text-xs font-bold">
              {bilingual(lang, 'নতুন পাসওয়ার্ড', 'New Strong Password')}
            </label>
            <input
              id="rst-pw"
              type="password"
              required
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-[#17251E]/20 bg-white/90 px-3 py-2 text-sm"
            />
          </div>
          <GlassButton type="submit" variant="primary" className="w-full" disabled={busy}>
            {bilingual(lang, 'পাসওয়ার্ড পরিবর্তন করুন', 'Confirm Password Reset')}
          </GlassButton>
        </form>
      )}
    </NativeGlassDialog>
  );
};
