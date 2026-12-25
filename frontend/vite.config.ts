import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// On GitHub Pages the app lives at https://<user>.github.io/<repo>/ ; the deploy workflow sets BASE_PATH.
const base = process.env.BASE_PATH || '/'

export default defineConfig({
  base,
  build: { target: ['chrome100', 'safari16'] }, // Huawei's own browser can be some versions behind Chrome
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Lock-in', short_name: 'Lock-in', description: 'Notes, recordings, homework and exam plan in one place',
        theme_color: '#f7f5fe', background_color: '#f7f5fe', display: 'standalone', start_url: base, scope: base,
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      // The app itself opens offline; her classes are kept in IndexedDB (src/db.ts).
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png}'], navigateFallback: 'index.html', importScripts: ['push-sw.js'] },
    }),
  ],
})
