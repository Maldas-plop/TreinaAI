
import { fileURLToPath, URL } from 'node:url'
import { env } from 'node:process'

import { defineConfig, searchForWorkspaceRoot } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import { federation } from '@module-federation/vite'

const projectRoot = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
  plugins: [
    vue(),
    vueDevTools(),
    federation({
      name: 'frontend_vue',
      dts: false,
      filename: 'remoteEntry.js',
      exposes: {
        './mount': './src/mount.js',
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  optimizeDeps: {
    include: ['@lucide/vue'],
  },
  server: {
    port: Number(env.TREINAAI_VITE_PORT || 5175),
    strictPort: true,
    origin: env.TREINAAI_VITE_ORIGIN || 'http://localhost:5175',
    fs: {
      allow: [
        searchForWorkspaceRoot(projectRoot),
        fileURLToPath(new URL('../shared/design-system/', import.meta.url)),
        fileURLToPath(new URL('../shared/training/', import.meta.url)),
        fileURLToPath(new URL('../shared/api/', import.meta.url)),
      ],
    },
  },
  build: {
    target: 'chrome89',
  },
})
