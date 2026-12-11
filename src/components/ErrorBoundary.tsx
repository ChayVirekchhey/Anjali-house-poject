import React from 'react';
import { ANJALI_LOGO_PATH } from '../i18n/translations';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string; operationType?: string; path?: string };
        if (parsed.error) {
          friendly = `${parsed.error}${parsed.path ? ` (${parsed.operationType || 'read'} · ${parsed.path})` : ''}`;
        }
      } catch {
        // non-JSON message
      }

      return (
        <div className="min-h-screen bg-[#EEF1EF] dark:bg-[#0E1411] text-[#1A1F1C] dark:text-[#F1F5F2] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-[24px] bg-[#F8F9F8] dark:bg-[#161E1A] border border-black/8 dark:border-white/10 p-6 space-y-4 text-center shadow-sm">
            <img src={ANJALI_LOGO_PATH} alt="Anjali House" className="h-12 w-auto mx-auto object-contain" />
            <h1 className="text-lg font-bold">Anjali House SIMS</h1>
            <p className="text-xs text-[#B93A25] dark:text-red-300 bg-red-50 dark:bg-red-950/40 rounded-2xl p-3 break-words">
              {friendly}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-6 rounded-full bg-[#1A1F1C] dark:bg-white text-white dark:text-[#1A1F1C] text-xs font-semibold"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
