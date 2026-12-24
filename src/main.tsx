import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { invoke, Channel as TauriChannel } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { registerShellTransport } from '@delulu/shell';
import { initProductionGuard } from './utils/productionGuard';
import { initSentry } from './utils/sentry';
import { GlobalTooltip } from './common_comps/tooltip';
import { ErrorBoundary } from './common_comps/ErrorBoundary';
import App from './App';

registerShellTransport({
    invoke,
    listen: (eventName, handler) => listen(eventName, (event) => handler(event.payload as any)),
    createChannel: (onMessage) => {
        const channel = new TauriChannel();
        if (onMessage) {
            channel.onmessage = onMessage as (msg: unknown) => void;
        }
        return channel;
    },
});

initProductionGuard();
initSentry();

createRoot(document.getElementById('root')!).render(
    <StrictMode>
        <ErrorBoundary fallbackTitle="Delulu encountered an error">
            <App />
            <GlobalTooltip />
        </ErrorBoundary>
    </StrictMode>,
);
