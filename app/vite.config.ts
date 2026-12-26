import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    host: 'localhost',
    port: 5173,
    strictPort: true,
    // Every /api call goes to the Python server (8000).
    proxy: {
      '/api': 'http://127.0.0.1:8000',
    },
  },
})
