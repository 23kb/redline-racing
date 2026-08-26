import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  // Ship no dev-tuning UI: in production builds, swap leva for a stub that just returns
  // each control's declared default. Dev (`npm run dev`) keeps the real panels.
  resolve: mode === 'production'
    ? { alias: { leva: fileURLToPath(new URL('./src/dev/leva-stub.js', import.meta.url)) } }
    : {},
}))
