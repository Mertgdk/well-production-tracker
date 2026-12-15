import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Geliştirmede API :5256'da çalışır ve Vite /api isteklerini ona yönlendirir;
// böylece tarayıcı tek bir kaynakla konuşur (Docker'daki nginx ile aynı).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': process.env.VITE_API_PROXY ?? 'http://localhost:5256',
      '/swagger': process.env.VITE_API_PROXY ?? 'http://localhost:5256',
    },
  },
  build: {
    // Mantine çekirdeği tek başına ~500 kB (gzip 180 kB); sayfalar, grafikler ve haritalar ayrı parçalara bölündü.
    chunkSizeWarningLimit: 700,
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
})
