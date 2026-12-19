import React from 'react';
import { AlertTriangle } from 'lucide-react';
import Button from './Button';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error('UI ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh bg-[#F8FAFC] flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white border border-[#E2E8F0] rounded-xl p-6 text-center shadow-[var(--shadow-card)]">
            <div className="h-11 w-11 rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center text-[#E11D48] mx-auto mb-3">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h2 className="text-base font-semibold text-[#0F172A]">
              Something went wrong
            </h2>
            <p className="mt-1.5 text-xs text-[#64748B]">
              {this.state.error?.message || 'An unexpected rendering error occurred.'}
            </p>
            <div className="mt-4 flex justify-center gap-2">
              <Button
                variant="primary"
                size="sm"
                onClick={() => window.location.reload()}
              >
                Reload Page
              </Button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
