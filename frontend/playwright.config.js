import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  timeout: 30000,
  use: {
    baseURL: 'http://localhost:5174',
    headless: true,
    viewport: { width: 1280, height: 800 },
  },
  webServer: [
    {
      command: 'node tests/mockServer.cjs',
      port: 3002,
      reuseExistingServer: false,
      env: { MOCK_PORT: '3002' },
    },
    {
      command: 'node ./node_modules/vite/bin/vite.js preview --port 5174',
      port: 5174,
      reuseExistingServer: false,
      env: { VITE_API_PORT: '3002' },
    },
  ],
});
