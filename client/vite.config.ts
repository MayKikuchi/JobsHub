import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    // Fail loudly if port 3000 is taken instead of silently picking another port.
    strictPort: true,
  },
})
