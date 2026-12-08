import React from 'react';
import { Inbox } from 'lucide-react';

interface AppCardProps {
  children: React.ReactNode;
  className?: string;
}

export const AppCard: React.FC<AppCardProps> = ({ children, className = '' }) => (
  <div
    className={`rounded-[16px] bg-[#F8F9F8] dark:bg-[#161E1A] border border-black/8 dark:border-white/10 p-4 ${className}`}
  >
    {children}
  </div>
);

interface PillButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'brand';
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
      ? 'bg-[#087A50] text-white hover:bg-[#065E3D]'
      : variant === 'secondary'
        ? 'bg-white dark:bg-[#1D2722] text-[#1A1F1C] dark:text-[#F1F5F2] border border-black/10 dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/5'
        : 'bg-[#1A1F1C] dark:bg-white text-white dark:text-[#1A1F1C] hover:opacity-90';

  return (
    <button
      {...rest}
      className={`min-h-[44px] inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-all disabled:opacity-50 ${styles} ${className}`}
    >
      {children}
    </button>
  );
};

interface StatusBadgeProps {
  status: 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED' | string;
  label: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, label }) => {
  const upper = status.toUpperCase();
  const tone =
    upper === 'PRESENT' || upper === 'APPROVED'
      ? 'bg-[#D6F545] text-[#1A1F1C]'
      : upper === 'ABSENT'
        ? 'bg-[#FEE2E2] dark:bg-red-950/70 text-[#B93A25] dark:text-red-300'
        : upper === 'LATE'
          ? 'bg-[#FEF3C7] dark:bg-amber-950/70 text-[#92400E] dark:text-amber-300'
          : 'bg-[#E4F2EC] dark:bg-emerald-950/70 text-[#087A50] dark:text-emerald-300';

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${tone}`}>
      {label}
    </span>
  );
};

interface SectionHeaderProps {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({ title, actionLabel, onAction }) => (
  <div className="flex items-center justify-between gap-2 mb-2">
    <h2 className="text-sm font-semibold text-[#1A1F1C] dark:text-[#F1F5F2]">{title}</h2>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="min-h-[36px] px-2 text-xs font-semibold text-[#087A50] dark:text-[#34D399] hover:underline"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

interface EmptyStateProps {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({ message, actionLabel, onAction }) => (
  <div className="rounded-[16px] bg-[#F8F9F8] dark:bg-[#161E1A] border border-black/8 dark:border-white/10 p-6 text-center space-y-3">
    <div className="w-10 h-10 rounded-2xl bg-[#E4F2EC] dark:bg-emerald-950/50 text-[#087A50] mx-auto flex items-center justify-center">
      <Inbox className="w-5 h-5" />
    </div>
    <p className="text-xs text-[#5E6B64] dark:text-[#9BA8A1]">{message}</p>
    {actionLabel && onAction && (
      <PillButton type="button" variant="secondary" onClick={onAction}>
        {actionLabel}
      </PillButton>
    )}
  </div>
);
