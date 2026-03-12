import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

function normalizeBasePath(basePath: string): string {
  const withLeadingSlash = basePath.startsWith('/') ? basePath : `/${basePath}`
  return withLeadingSlash.endsWith('/') ? withLeadingSlash : `${withLeadingSlash}/`
}

const deployBasePath = normalizeBasePath(process.env.VITE_BASE_PATH ?? '/')

// https://vite.dev/config/
export default defineConfig({
  base: deployBasePath,
  plugins: [react()],
  optimizeDeps: {
    // Prevent Babylon shader dynamic imports from being rewritten into broken dev paths.
    exclude: ['@babylonjs/core'],
  },
})
