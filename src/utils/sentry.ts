import * as Sentry from '@sentry/react';
import pkg from '../../package.json';

const SENSITIVE_URL_PARTS = ['/auth/', '/pin', '/api-key', '/account', '/details/', '/player'];

export function scrubSensitiveText(input: string): string {
    return input
        .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
        .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[JWT_REDACTED]')
        .replace(/(api_key|apikey|token|password|secret|pin)\s*[:=]\s*[^\s,&"']+/gi, '$1=[REDACTED]')
        .replace(/([A-Za-z]:\\Users\\)[^\\/\s]+/gi, '$1<USER>')
        .replace(/(\/Users\/|\/home\/)[^/\s]+/g, '$1<USER>');
}

export function initSentry(): void {
    const dsn = import.meta.env.VITE_SENTRY_DSN;
    if (!dsn || typeof dsn !== 'string' || !dsn.trim()) {
        return;
    }

    Sentry.init({
        dsn: dsn.trim(),
        release: `delulu@${pkg.version}`,
        environment: import.meta.env.DEV ? 'development' : 'production',
        tracesSampleRate: import.meta.env.DEV ? 1.0 : 0.1,
        beforeSend(event) {
            delete event.user;
            if (event.request) {
                delete event.request.headers;
                delete event.request.data;
                delete event.request.cookies;
                if (typeof event.request.url === 'string') {
                    event.request.url = scrubSensitiveText(event.request.url);
                }
            }
            if (typeof event.message === 'string') {
                event.message = scrubSensitiveText(event.message);
            }
            if (event.exception?.values) {
                for (const ex of event.exception.values) {
                    if (typeof ex.value === 'string') {
                        ex.value = scrubSensitiveText(ex.value);
                    }
                }
            }
            if (event.breadcrumbs) {
                event.breadcrumbs = event.breadcrumbs.map((b) => ({
                    ...b,
                    message: typeof b.message === 'string' ? scrubSensitiveText(b.message) : b.message,
                }));
            }
            return event;
        },
        beforeBreadcrumb(breadcrumb) {
            const url = String(breadcrumb.data?.url ?? breadcrumb.message ?? '');
            if (SENSITIVE_URL_PARTS.some((part) => url.includes(part))) {
                return null;
            }
            if (typeof breadcrumb.message === 'string') {
                breadcrumb.message = scrubSensitiveText(breadcrumb.message);
            }
            return breadcrumb;
        },
    });
}
