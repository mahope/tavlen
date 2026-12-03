// Klasse B: browsertests mod den rigtige Worker lokalt (wrangler dev), fx to sider i samme
// rum. Kør med `pnpm e2e:worker`. Specs ligger i e2e-worker/, uden for tests/, fordi gatens e2e
// kører alt under tests/ mod det statiske dist uden Worker.
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e-worker',
  testMatch: /\.spec\.ts$/,
  use: { baseURL: 'http://127.0.0.1:8798', locale: 'da-DK' },
  webServer: {
    command: 'pnpm build && wrangler dev --ip 127.0.0.1 --port 8798 --show-interactive-dev-session=false',
    url: 'http://127.0.0.1:8798',
    reuseExistingServer: false,
    env: { WRANGLER_SEND_METRICS: 'false' },
  },
});
