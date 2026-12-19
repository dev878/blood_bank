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
        <div className="min-h-dvh bg-white flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white border border-[#E5E5E5] rounded-xl p-6 text-center">
            <div className="h-10 w-10 rounded-full bg-[#F3F4F6] border border-[#E5E5E5] flex items-center justify-center text-[#DC2626] mx-auto mb-3">
              <AlertTriangle className="h-4 w-4" />
            </div>
            <h2 className="font-display text-base font-semibold text-[#1C1D20]">
              Something went wrong
            </h2>
            <p className="mt-1.5 text-xs text-[#6B6E75]">
              {this.state.error?.message || 'An unexpected rendering error occurred.'}
            </p>
            <div className="mt-5 flex justify-center gap-2">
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
