import { defineConfig } from '@playwright/test'

const port = process.env.E2E_PORT || '3192'
const baseURL = 'http://127.0.0.1:' + port
export default defineConfig({
  testDir: 'test/browser',
  timeout: 85_000,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL,
    channel: process.env.BROWSER_CHANNEL || undefined,
    viewport: { width: 1280, height: 720 },
    screenshot: 'only-on-failure',
    launchOptions: { args: ['--no-proxy-server'] },
  },
  webServer: {
    command: 'node server/main.js',
    env: { HOST: '127.0.0.1', PORT: port, DATA_DIR: '.tmp/e2e-' + process.pid },
    url: baseURL + '/health',
    reuseExistingServer: false,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 3000 },
  },
})
