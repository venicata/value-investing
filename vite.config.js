import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  // Proxy вече не е нужен за FMP, защото те поддържат CORS
  server: {
    port: 5173
  }
})
