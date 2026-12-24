# delulu_desktop

Desktop client for **Delulu**, built with **Tauri v2**, **React 19**, **TypeScript**, and **delulu_shell_lib**.

## Prerequisites

- **Sibling repos:** Clone `delulu_core` and `delulu_shell_lib` alongside `delulu_desktop` in the same parent directory.
- **Node.js** 20+ & **Rust** (stable MSVC toolchain on Windows).
- **WebView2** (Windows).

## Setup

```bash
npm install
```

Optionally copy `.env.example` to `.env.local` if configuring Sentry.

## Development & Build

```bash
npm run tauri dev
npm run tauri build
```

## License

Licensed under the [GNU General Public License v3.0](LICENSE).
