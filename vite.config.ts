import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// العمل بلا إنترنت في public/sw.js، وبيانات التثبيت على الشاشة الرئيسية في public/manifest.webmanifest.
export default defineConfig({
  plugins: [react()],
  resolve: { dedupe: ['react', 'react-dom'] },
  build: { target: 'es2020' },
});
