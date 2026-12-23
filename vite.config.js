import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { jevProxy } from './server/jevPlugin.mjs'

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), jevProxy(loadEnv(mode, process.cwd(), '').TYPESAFE_API_KEY)],
}))
