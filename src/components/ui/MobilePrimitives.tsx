import React from 'react';
import { AlertCircle, Inbox, RefreshCw, X } from 'lucide-react';

interface AppCardProps {
  children: React.ReactNode;
  className?: string;
}

export const AppCard: React.FC<AppCardProps> = ({ children, className = '' }) => (
  <div
    className={`rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 shadow-[0_2px_10px_rgba(11,21,16,0.04)] dark:shadow-none p-4 ${className}`}
  >
    {children}
  </div>
);

interface PillButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'brand' | 'lime' | 'blue' | 'danger';
  children: React.ReactNode;
}

export const PillButton: React.FC<PillButtonProps> = ({
  variant = 'primary',
  className = '',
  children,
  ...rest
}) => {
  const styles =
    variant === 'brand'
      ? 'bg-[#087A50] text-white hover:bg-[#075638] active:scale-[0.98]'
      : variant === 'lime'
        ? 'bg-[#CFFF35] text-[#202938] hover:brightness-95 active:scale-[0.98]'
        : variant === 'blue'
          ? 'bg-[#1765D8] text-white hover:bg-[#1252B3] active:scale-[0.98]'
          : variant === 'danger'
            ? 'bg-[#B93A25] text-white hover:bg-[#992E1C] active:scale-[0.98]'
            : variant === 'secondary'
              ? 'bg-white dark:bg-[#1C2B22] text-[#202938] dark:text-white border border-[#202938]/10 dark:border-white/15 hover:bg-[#F7F9FC] dark:hover:bg-white/8'
              : 'bg-[#202938] dark:bg-white text-white dark:text-[#202938] hover:opacity-90';

  return (
    <button
      {...rest}
      className={`min-h-[44px] inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-all disabled:opacity-50 whitespace-nowrap ${styles} ${className}`}
    >
      {children}
    </button>
  );
};

interface StatusBadgeProps {
  status: 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED' | 'APPROVED' | 'PENDING' | 'REJECTED' | string;
  label: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, label }) => {
  const upper = status.toUpperCase();
  const tone =
    upper === 'PRESENT' || upper === 'APPROVED' || upper === 'ANSWERED' || upper === 'RESOLVED'
      ? 'bg-[#CFFF35] text-[#202938]'
      : upper === 'ABSENT' || upper === 'REJECTED'
        ? 'bg-[#FEE2E2] dark:bg-red-950/70 text-[#B93A25] dark:text-red-300'
        : upper === 'LATE' || upper === 'PENDING' || upper === 'OPEN'
          ? 'bg-[#FEF3C7] dark:bg-amber-950/70 text-[#92400E] dark:text-amber-300'
          : upper === 'EXCUSED'
            ? 'bg-[#EAF2FF] dark:bg-[#1765D8]/25 text-[#1765D8] dark:text-blue-300'
            : 'bg-[#E8F5EE] dark:bg-[#087A50]/25 text-[#087A50] dark:text-emerald-300';

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${tone}`}>
      {label}
    </span>
  );
};

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({ title, subtitle, actionLabel, onAction }) => (
  <div className="flex items-center justify-between gap-2 mb-2.5">
    <div className="min-w-0">
      <h2 className="text-sm font-bold text-[#202938] dark:text-white tracking-tight truncate">{title}</h2>
      {subtitle && <p className="text-[11px] text-[#64716B] dark:text-[#89958E] truncate mt-0.5">{subtitle}</p>}
    </div>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="min-h-[36px] px-2.5 text-xs font-semibold text-[#087A50] dark:text-[#CFFF35] hover:underline whitespace-nowrap shrink-0"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

interface EmptyStateProps {
  message: string;
  icon?: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({ message, icon, actionLabel, onAction }) => (
  <div className="rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 p-6 text-center space-y-3">
    <div className="w-11 h-11 rounded-2xl bg-[#E8F5EE] dark:bg-[#087A50]/20 text-[#087A50] dark:text-[#CFFF35] mx-auto flex items-center justify-center">
      {icon || <Inbox className="w-5 h-5" />}
    </div>
    <p className="text-xs text-[#64716B] dark:text-[#89958E] max-w-xs mx-auto leading-relaxed">{message}</p>
    {actionLabel && onAction && (
      <PillButton type="button" variant="secondary" onClick={onAction}>
        {actionLabel}
      </PillButton>
    )}
  </div>
);

interface ErrorStateProps {
  message: string;
  retryLabel: string;
  onRetry: () => void;
}

export const ErrorState: React.FC<ErrorStateProps> = ({ message, retryLabel, onRetry }) => (
  <div
    role="alert"
    className="rounded-[20px] bg-white dark:bg-[#16221B] border border-red-500/20 p-6 text-center space-y-3"
  >
    <div className="w-11 h-11 rounded-2xl bg-red-500/12 text-[#B93A25] dark:text-red-400 mx-auto flex items-center justify-center">
      <AlertCircle className="w-5 h-5" />
    </div>
    <p className="text-xs text-[#202938] dark:text-white max-w-xs mx-auto leading-relaxed">{message}</p>
    <PillButton type="button" variant="brand" onClick={onRetry}>
      <RefreshCw className="w-3.5 h-3.5" />
      <span>{retryLabel}</span>
    </PillButton>
  </div>
);

export const SkeletonList: React.FC<{ count?: number; heightClass?: string }> = ({
  count = 3,
  heightClass = 'h-20',
}) => (
  <div className="space-y-3 animate-pulse" aria-busy="true">
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className={`${heightClass} rounded-[20px] bg-white/80 dark:bg-[#16221B] border border-[#202938]/6 dark:border-white/8`}
      />
    ))}
  </div>
);

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  tone?: 'danger' | 'brand';
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  tone = 'danger',
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-sm rounded-[24px] bg-white dark:bg-[#16221B] border border-[#202938]/10 dark:border-white/12 p-5 shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <h3 id="confirm-dialog-title" className="text-base font-bold text-[#202938] dark:text-white">
            {title}
          </h3>
          <button
            type="button"
            onClick={onCancel}
            aria-label={cancelLabel}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full text-[#89958E] hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-xs text-[#64716B] dark:text-[#89958E] leading-relaxed">{message}</p>
        <div className="flex items-center justify-end gap-2 pt-1">
          <PillButton type="button" variant="secondary" onClick={onCancel}>
            {cancelLabel}
          </PillButton>
          <PillButton type="button" variant={tone === 'danger' ? 'danger' : 'brand'} onClick={onConfirm}>
            {confirmLabel}
          </PillButton>
        </div>
      </div>
    </div>
  );
};
