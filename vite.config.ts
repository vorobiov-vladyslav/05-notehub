import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { mockNotesPlugin } from './server/mockApi';
export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === 'fixture' ? [mockNotesPlugin()] : [])],
  server: { host: '127.0.0.1' },
  preview: { host: '127.0.0.1' },
  test: { include: ['tests/**/*.test.ts'] },
}));
