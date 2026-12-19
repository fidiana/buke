import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: 'localhost',
    port: 5173,
    strictPort: true,
    // Routes move to the Python server (8000) one at a time. The rest still go to the old one (8787).
    proxy: {
      '/api': 'http://127.0.0.1:8000',
    },
  },
})
