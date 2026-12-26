import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";

/** Only the sync page may load Google's script and reach Google (docs/PRIVACY.md §4). */
const google = (page: string, ...sources: string[]) =>
  page === "/sync.html" ? ` ${sources.join(" ")}` : "";

/** Every other page may talk only to its own origin. */
const policy = (page: string) => [
  "default-src 'none'",
  `script-src 'self'${google(page, "https://accounts.google.com/gsi/client")}`,
  `style-src 'self'${google(page, "https://accounts.google.com/gsi/style")}`,
  "font-src 'self'",
  "img-src 'self' data:",
  `connect-src 'self'${google(page, "https://accounts.google.com/gsi/", "https://oauth2.googleapis.com/revoke", "https://sheets.googleapis.com/v4/spreadsheets", "https://sheets.googleapis.com/v4/spreadsheets/")}`,
  `frame-src${google(page, "https://accounts.google.com/gsi/") || " 'none'"}`,
  "manifest-src 'self'",
  "worker-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

/** Added to the build only, because the development server needs inline scripts. */
const contentSecurityPolicy: Plugin = {
  name: "content-security-policy",
  apply: "build",
  transformIndexHtml: (_html, { path }) => [
    {
      tag: "meta",
      attrs: { "http-equiv": "Content-Security-Policy", content: policy(path) },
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
      workbox: {
        globPatterns: ["**/*.{js,mjs,css,html,svg,png,woff2}"],
        // The sync page is a page of its own, with its own policy.
        navigateFallbackDenylist: [/^\/sync/],
      },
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
  build: {
    modulePreload: { polyfill: false },
    rolldownOptions: { input: ["index.html", "sync.html"] },
  },
});
