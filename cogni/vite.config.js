import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import fs from 'node:fs'

const BUILD_ID = String(Date.now())
const helperVersion = () => { try { return (/VERSION = '([\d.]+)'/.exec(fs.readFileSync('public/dwenlite-agent.mjs', 'utf8')) || [])[1] || '' } catch { return '' } }
// says which page build and which helper version are current, so the app can tell when either is out of date
const versionFile = { name: 'cogni-version', generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ id: BUILD_ID, helper: helperVersion() }) }) } }

export default defineConfig({
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  plugins: [
    react(),
    versionFile,
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'pwa-192x192.png', 'pwa-512x512.png', 'pwa-512x512-maskable.png'],
      manifest: {
        name: 'Dwenlite Cogni',
        short_name: 'Cogni',
        description: 'The AI that does things for you.',
        theme_color: '#0b0b14',
        background_color: '#0b0b14',
        display: 'standalone',
        start_url: '/app',
        share_target: { action: '/share-target', method: 'POST', enctype: 'multipart/form-data', params: { title: 'title', text: 'text', url: 'url', files: [{ name: 'files', accept: ['*/*'] }] } },
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'pwa-512x512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: { maximumFileSizeToCacheInBytes: 5000000, importScripts: ['push-sw.js'], navigateFallbackDenylist: [/^\/get\.ps1/, /^\/install\.sh/, /^\/dwenlite-agent\.mjs/, /^\/installer-files/] },
    })
  ],
})
