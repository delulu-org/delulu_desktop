import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { sentryVitePlugin } from "@sentry/vite-plugin";
import path from "node:path";
import pkg from "./package.json" with { type: "json" };

// @ts-expect-error process is a nodejs global
const host = process.env.TAURI_DEV_HOST;
const hasSentryAuth = Boolean(process.env.SENTRY_AUTH_TOKEN);

// https://vite.dev/config/
export default defineConfig(async () => ({
  base: "./",
  plugins: [
    react(),
    ...(hasSentryAuth
      ? [
          sentryVitePlugin({
            org: "delulu-7s",
            project: "delulu-desktop",
            authToken: process.env.SENTRY_AUTH_TOKEN,
            release: { name: `delulu@${pkg.version}` },
            sourcemaps: { filesToDeleteAfterUpload: ["dist/**/*.map"] },
          }),
        ]
      : []),
  ],
  resolve: {
    alias: {
      "@delulu/shell": path.resolve(__dirname, "../delulu_shell_lib/bindings"),
      "@tauri-apps/api": path.resolve(__dirname, "node_modules/@tauri-apps/api"),
      "@": path.resolve(__dirname, "./src"),
    },
  },

  build: {
    minify: 'terser' as const,
    terserOptions: {
      compress: {
        drop_console: true,
        drop_debugger: true,
      },
      mangle: {
        toplevel: true,
      },
    },
    sourcemap: hasSentryAuth ? ('hidden' as const) : false,
    rollupOptions: {
      output: {
        manualChunks: {
          "vendor-react": ["react", "react-dom", "react-router-dom"],
          "vendor-tauri": ["@tauri-apps/api", "@tauri-apps/plugin-shell"],
          "vendor-motion": ["framer-motion"],
        },
      },
    },
  },

  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
}));
