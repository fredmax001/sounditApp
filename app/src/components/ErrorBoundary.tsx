import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error | null;
}

class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh bg-neutral-50 dark:bg-[#020b00] flex items-center justify-center p-6">
          <div className="bg-white dark:bg-[#0D160D] border border-red-500/30 rounded-xl p-8 max-w-md w-full text-center shadow-lg dark:shadow-none">
            <h1 className="text-2xl font-bold text-red-600 dark:text-red-400 mb-4">Something went wrong</h1>
            <p className="text-gray-600 dark:text-gray-400 mb-6">
              We're sorry, but an unexpected error occurred. Please try refreshing the page or contact support if the problem persists.
            </p>
            {this.state.error?.message && (
              <details className="mb-6 text-left bg-red-50 dark:bg-black/60 rounded-lg p-3 text-xs text-red-700 dark:text-red-300 font-mono overflow-auto max-h-36 border border-red-500/20 dark:border-white/5">
                <summary className="cursor-pointer text-gray-600 dark:text-gray-400 hover:text-[#020b00] dark:hover:text-white font-sans text-xs mb-1">
                  Technical details
                </summary>
                <p className="break-words">{this.state.error.message}</p>
              </details>
            )}
            <div className="flex items-center justify-center gap-3">
              <button
                onClick={() => {
                  this.setState({ hasError: false, error: null });
                  window.location.reload();
                }}
                className="px-6 py-3 bg-[#d3da0c] text-black font-bold rounded-lg hover:bg-[#bbc10b] transition-colors"
              >
                Reload Page
              </button>
              <button
                onClick={() => {
                  window.location.href = '/';
                }}
                className="px-6 py-3 bg-black/5 dark:bg-white/10 text-[#020b00] dark:text-white font-bold rounded-lg hover:bg-black/10 dark:hover:bg-white/20 transition-colors"
              >
                Go Home
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
