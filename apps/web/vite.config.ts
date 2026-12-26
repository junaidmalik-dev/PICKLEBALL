import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";

/** The page may talk only to its own origin (docs/PRIVACY.md §4). */
const POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

/** Added to the build only, because the development server needs inline scripts. */
const contentSecurityPolicy: Plugin = {
  name: "content-security-policy",
  apply: "build",
  transformIndexHtml: () => [
    {
      tag: "meta",
      attrs: { "http-equiv": "Content-Security-Policy", content: POLICY },
      injectTo: "head-prepend",
    },
  ],
};

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    contentSecurityPolicy,
    VitePWA({
      registerType: "prompt",
      injectRegister: null,
      workbox: { globPatterns: ["**/*.{js,mjs,css,html,svg,png,woff2}"] },
      manifest: {
        id: "/",
        name: "Pickleball AI",
        short_name: "Pickleball AI",
        description: "A free pickleball scorekeeper that works offline.",
        display: "standalone",
        background_color: "#0d1b2a",
        theme_color: "#0d1b2a",
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
    }),
  ],
  build: { modulePreload: { polyfill: false } },
});
