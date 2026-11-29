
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
      name: 'frontend_react',
      dts: false,
      filename: 'remoteEntry.js',
      exposes: {
        './App': './src/App.jsx',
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
    include: ['lucide-react'],
  },
  server: {
    port: Number(env.TREINAAI_VITE_PORT || 5174),
    strictPort: true,
    origin: env.TREINAAI_VITE_ORIGIN || 'http://localhost:5174',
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
