import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: 'localhost',
    port: 5173,
    strictPort: true,
    // Every /api call goes to the Python server (8000). Only /api/status exists so far; the others are added step by step.
    proxy: {
      '/api': 'http://127.0.0.1:8000',
    },
  },
})
