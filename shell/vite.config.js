
import { fileURLToPath } from 'node:url'
import { env } from 'node:process'
import react from '@vitejs/plugin-react'
import { federation } from '@module-federation/vite'
import { defineConfig, searchForWorkspaceRoot } from 'vite'

const projectRoot = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
  plugins: [
    react(),
    federation({
      name: 'shell',
      dts: false,
      shareStrategy: 'loaded-first',
      remotes: {
        frontend_react: {
          type: 'module',
          name: 'frontend_react',
          entry: env.TREINAAI_REACT_REMOTE_URL || 'http://localhost:5174/remoteEntry.js',
          shareScope: 'default',
        },
        frontend_vue: {
          type: 'module',
          name: 'frontend_vue',
          entry: env.TREINAAI_VUE_REMOTE_URL || 'http://localhost:5175/remoteEntry.js',
          shareScope: 'default',
        },
      },
      shared: {
        react: { singleton: true },
        'react/': { singleton: true },
        'react-dom': { singleton: true },
        'react-dom/': { singleton: true },
      },
    }),
  ],
  optimizeDeps: {
    include: ['socket.io-client'],
    exclude: ['frontend_react/App', 'frontend_vue/mount'],
  },
  server: {
    port: Number(env.TREINAAI_VITE_PORT || 5173),
    strictPort: true,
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
