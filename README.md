# delulu_desktop

Desktop client for **Delulu**, built with **Tauri v2**, **React 19**, **TypeScript**, and **delulu_shell_lib**.

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](LICENSE)
[![Version](https://img.shields.io/badge/version-1.0.0-white.svg)](package.json)

## Features

- **In-Process Core & Player:** Embeds `delulu_core` and `libmpv` (Direct3D 11 underlay on Windows) via `delulu_shell_lib`.
- **Profiles & Cloud Sync:** Local and cloud accounts (Supabase Auth + OAuth), PIN-protected profiles, watchlist, favorites, and watch history.
- **Extensible Addons & Catalogs:** Supports user-installable HTTPS `catalog.json` sources and external addon manifests.
- **Privacy-First Telemetry:** Optional Sentry crash reporting with strict `beforeSend` PII/credential scrubbing.

## Prerequisites

- **Sibling repositories:** Clone `delulu_core` and `delulu_shell_lib` alongside `delulu_desktop` in the same parent folder.
- **Node.js** 20+ & **Rust** (stable MSVC toolchain on Windows).
- **WebView2** (Windows).

## Setup & Development

```bash
npm install
npm run tauri dev
```

## Production Build

```bash
npm run tauri build
```

## Environment Variables (Optional)

Copy `.env.example` to `.env.local` if you want crash reporting:

- `VITE_SENTRY_DSN` — Optional Sentry DSN for frontend & Tauri crash reporting.
- `SENTRY_AUTH_TOKEN` — Optional build-time token for uploading JS source maps on release builds.

## License

Licensed under the [GNU General Public License v3.0](LICENSE).
