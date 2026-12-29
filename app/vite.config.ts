import basicSsl from '@vitejs/plugin-basic-ssl'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// "npm run phone" opens the app to phones on the same Wi-Fi. Phones only allow the microphone over https.
export default defineConfig(({ mode }) => ({
  plugins: [react(), mode === 'phone' && basicSsl()],
  server: {
    host: mode === 'phone' ? '0.0.0.0' : 'localhost',
    port: 5173,
    strictPort: true,
    // Every /api call goes to the Python server (8000).
    proxy: {
      // ws: the live voice connection too.
      '/api': { target: 'http://127.0.0.1:8000', ws: true },
    },
  },
}))
