import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { cpSync } from 'node:fs'
import { resolve } from 'node:path'

export default defineConfig({
  plugins: [
    vue(),
    {
      name: 'gallery-assets',
      writeBundle() {
        cpSync('../assets', 'dist/assets', { recursive: true })
      },
    },
  ],
  build: {
    assetsDir: 'bundles',
    rollupOptions: {
      input: ['index', 'gallery', 'admin'].map((name) => resolve(name + '.html')),
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5174,
    fs: { allow: ['..'] },
    proxy: { '/api': 'http://127.0.0.1:8080', '/assets': 'http://127.0.0.1:8080' },
  },
})
