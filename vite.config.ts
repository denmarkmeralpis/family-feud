/// <reference types="vitest/config" />
import { defineConfig, type Plugin, type PreviewServer, type ViteDevServer } from 'vite';
import react from '@vitejs/plugin-react';
import { createRelay } from './server/relay.ts';

/** Runs the host/display relay inside `vite dev` and `vite preview`, as server/index.ts does in production. */
function relay(): Plugin {
  const attach = ({ httpServer }: ViteDevServer | PreviewServer) => {
    httpServer?.on('upgrade', createRelay().handleUpgrade);
  };
  return { name: 'family-feud-relay', configureServer: attach, configurePreviewServer: attach };
}

// base './' keeps asset paths relative so the build can be hosted from any sub-path.
export default defineConfig({
  base: './',
  plugins: [react(), relay()],
  server: {
    allowedHosts: ['be9e-122-3-22-145.ngrok-free.app']
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'server/**/*.test.ts'],
  },
});
