/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' keeps asset paths relative so the build can be hosted from any sub-path.
export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    allowedHosts: ['be9e-122-3-22-145.ngrok-free.app']
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
