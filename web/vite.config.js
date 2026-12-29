import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { NOMBRE_APP, NOMBRE_CORTO } from './src/nombreApp.js'

export default defineConfig({
  plugins: [
    react(),
    { name: 'nombre-app', transformIndexHtml: (html) => html.replaceAll('%NOMBRE_APP%', NOMBRE_APP) },
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      registerType: 'autoUpdate',
      includeAssets: ['icons/icon-192.png', 'icons/icon-512.png'],
      manifest: {
        name: NOMBRE_APP,
        short_name: NOMBRE_CORTO,
        description: 'Gestión de tareas y hábitos',
        theme_color: '#F6F4EF',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: 'icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg}'],
      },
    }),
  ],
  build: {
    outDir: 'dist',
    // Una sola hoja: el orden de los estilos no depende de qué módulo se abra primero
    cssCodeSplit: false,
  },
})
