import { Component, type ErrorInfo, type ReactNode } from 'react';
import * as Sentry from '@sentry/react';

interface ErrorBoundaryProps {
    children: ReactNode;
    fallbackTitle?: string;
    resetKey?: string | number;
    onReset?: () => void;
    onGoHome?: () => void;
}

interface ErrorBoundaryState {
    hasError: boolean;
    message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
    state: ErrorBoundaryState = { hasError: false, message: '' };

    static getDerivedStateFromError(error: Error): ErrorBoundaryState {
        return {
            hasError: true,
            message: error?.message || 'An unexpected rendering error occurred.',
        };
    }

    componentDidCatch(error: Error, info: ErrorInfo): void {
        console.error('[ErrorBoundary]', error, info.componentStack);
        Sentry.captureException(error, {
            contexts: {
                react: {
                    componentStack: info.componentStack ?? '',
                },
            },
        });
    }

    componentDidUpdate(prevProps: ErrorBoundaryProps): void {
        if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
            this.setState({ hasError: false, message: '' });
        }
    }

    private handleRetry = () => {
        this.setState({ hasError: false, message: '' });
        this.props.onReset?.();
    };

    render() {
        if (!this.state.hasError) {
            return this.props.children;
        }

        return (
            <div
                style={{
                    minHeight: '60vh',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '32px 24px',
                    textAlign: 'center',
                    color: '#ffffff',
                    background: 'var(--color-bg-primary, #0a0a10)',
                    gap: '12px',
                }}
            >
                <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 600 }}>
                    {this.props.fallbackTitle ?? 'Something went wrong'}
                </h2>
                <p
                    style={{
                        margin: 0,
                        maxWidth: '420px',
                        fontSize: '13px',
                        color: 'rgba(255, 255, 255, 0.6)',
                    }}
                >
                    {this.state.message}
                </p>
                <div style={{ display: 'flex', gap: '10px', marginTop: '8px' }}>
                    <button
                        type="button"
                        onClick={this.handleRetry}
                        style={{
                            padding: '8px 18px',
                            borderRadius: '8px',
                            border: 'none',
                            background: '#ffffff',
                            color: '#0a0a10',
                            fontWeight: 600,
                            fontSize: '13px',
                            cursor: 'pointer',
                        }}
                    >
                        Try Again
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            this.setState({ hasError: false, message: '' });
                            if (this.props.onGoHome) {
                                this.props.onGoHome();
                            } else {
                                window.location.assign('/');
                            }
                        }}
                        style={{
                            padding: '8px 18px',
                            borderRadius: '8px',
                            border: '1px solid rgba(255, 255, 255, 0.18)',
                            background: 'rgba(255, 255, 255, 0.06)',
                            color: '#ffffff',
                            fontWeight: 500,
                            fontSize: '13px',
                            cursor: 'pointer',
                        }}
                    >
                        Go Home
                    </button>
                </div>
            </div>
        );
    }
}
