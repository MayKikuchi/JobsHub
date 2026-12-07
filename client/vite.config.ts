import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    // Fail loudly if port 3000 is taken instead of silently picking another port.
    strictPort: true,
    // Same-origin in dev: the browser calls /api on :3000 and Vite forwards to FastAPI on :1989.
    proxy: {
      '/api': 'http://localhost:1989',
    },
  },
})
