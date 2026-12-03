import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const flaskPort = process.env.FLASK_PORT ?? 5001

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': `http://localhost:${flaskPort}`,
    },
  },
})
