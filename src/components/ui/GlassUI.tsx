import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

export const GlassCard: React.FC<
  React.HTMLAttributes<HTMLDivElement> & { strong?: boolean }
> = ({ strong = false, className, children, ...rest }) => (
  <div
    className={cn(
      strong ? 'glass-surface-strong' : 'glass-surface',
      'p-5 ds-transition',
      className
    )}
    {...rest}
  >
    {children}
  </div>
);

type ButtonVariant = 'primary' | 'glass' | 'danger' | 'ghost';

export const GlassButton: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: ButtonVariant;
    size?: 'sm' | 'md' | 'lg';
  }
> = ({ variant = 'glass', size = 'md', className, type = 'button', children, ...rest }) => {
  const variantClasses: Record<ButtonVariant, string> = {
    primary:
      'bg-[#006A4E] text-white border border-[#00563F] hover:bg-[#00563F] shadow-glassSm',
    glass:
      'glass-pill text-[#17251E] hover:bg-white/90',
    danger:
      'bg-[#E63950] text-white border border-[#C82339] hover:bg-[#C82339] shadow-glassSm',
    ghost:
      'bg-transparent text-[#17251E] border border-transparent hover:bg-white/50',
  };

  const sizeClasses: Record<'sm' | 'md' | 'lg', string> = {
    sm: 'px-3 py-2 text-sm min-h-[40px]',
    md: 'px-4 py-2.5 text-sm font-semibold min-h-[44px]',
    lg: 'px-5 py-3 text-base font-semibold min-h-[48px]',
  };

  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-[14px] ds-transition disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.99]',
        variantClasses[variant],
        sizeClasses[size],
        className
      )}
      {...rest}
    >
      {children}
    </button>
  );
};

export type BadgeTone = 'neutral' | 'green' | 'amber' | 'red' | 'crimson';

export const GlassBadge: React.FC<{
  tone?: BadgeTone;
  className?: string;
  children: React.ReactNode;
}> = ({ tone = 'neutral', className, children }) => {
  const tones: Record<BadgeTone, string> = {
    neutral: 'bg-white/75 text-[#17251E] border-[#17251E]/15',
    green: 'bg-[#DCFCE7] text-[#14532D] border-[#15803D]/25',
    amber: 'bg-[#FEF3C7] text-[#78350F] border-[#B45309]/25',
    red: 'bg-[#FEE2E2] text-[#7F1D1D] border-[#DC2626]/25',
    crimson: 'bg-[#E63950]/12 text-[#9F1239] border-[#E63950]/30',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-tight',
        tones[tone],
        className
      )}
    >
      {children}
    </span>
  );
};

export const SkeletonBlock: React.FC<{ className?: string }> = ({ className }) => (
  <div className={cn('ds-skeleton h-4 w-full', className)} aria-hidden="true" />
);

export const NativeGlassDialog: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  titleId: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, titleId, children }) => {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={() => onClose()}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="glass-surface-strong w-[min(94vw,520px)] p-6 text-[#17251E] backdrop:bg-[#17251E]/35"
      style={{ overscrollBehavior: 'contain' }}
    >
      <div className="flex items-start justify-between gap-4 border-b border-[#17251E]/10 pb-3">
        <h1 id={titleId} className="text-lg font-bold text-[#17251E]">
          {title}
        </h1>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/60 bg-white/70 text-[#17251E] hover:bg-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-4">{children}</div>
    </dialog>
  );
};
