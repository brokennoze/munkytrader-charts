import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

export interface ErrorBoundaryProps {
  children: ReactNode;
  /** Optional label shown in the fallback header (e.g. "Chart Pane", "Application"). */
  title?: string;
  /** Optional callback invoked when the user clicks Retry. */
  onRetry?: () => void;
  /** If true, fills the full viewport height. */
  fullScreen?: boolean;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

/**
 * Reusable dark-theme React ErrorBoundary with a Retry action.
 * Used around each chart pane and around the top-level V2 application.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(`[ErrorBoundary:${this.props.title ?? 'App'}]`, error, info.componentStack);
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false, error: null });
    this.props.onRetry?.();
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const title = this.props.title ?? 'Something went wrong';
    const message = this.state.error?.message || 'An unexpected rendering error occurred.';

    return (
      <div
        role="alert"
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 12,
          padding: 24,
          width: '100%',
          height: this.props.fullScreen ? '100vh' : '100%',
          minHeight: 160,
          background: '#131722',
          color: '#d1d4dc',
          textAlign: 'center',
        }}
      >
        <AlertTriangle size={28} color="#ef5350" />
        <div style={{ fontSize: 15, fontWeight: 600, color: '#f0f3fa' }}>{title}</div>
        <div
          style={{
            maxWidth: 420,
            fontSize: 12,
            color: '#868d9d',
            lineHeight: 1.5,
            wordBreak: 'break-word',
          }}
        >
          {message}
        </div>
        <button
          type="button"
          onClick={this.handleRetry}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '7px 14px',
            borderRadius: 6,
            border: '1px solid #363a45',
            background: '#2962ff',
            color: '#ffffff',
            fontSize: 13,
            fontWeight: 500,
            cursor: 'pointer',
          }}
        >
          <RotateCcw size={14} />
          Retry
        </button>
      </div>
    );
  }
}
