import { test as base } from '@playwright/test';
import type { EmailCodeProvider } from '@services/email/EmailCodeProvider';
import { envFlag } from '@config/env';
import { GmailCodeProvider } from '@services/email/GmailCodeProvider';
import { ensureGmailToken, SIGN_IN_TIMEOUT } from '@services/email/gmailToken';
import { CastilloPlatform } from '@platforms/castillo/CastilloPlatform';
import { ClaroPlatform } from '@platforms/claro/ClaroPlatform';
import { EsphPlatform } from '@platforms/esph/EsphPlatform';

interface Fixtures {
  codes: EmailCodeProvider;
  esph: EsphPlatform;
  castillo: CastilloPlatform;
  claro: ClaroPlatform;
}

export const test = base.extend<Fixtures>({
  // Checked here, before the platform opens any site: an expired token is renewed first.
  codes: [
    async ({}, use) => {
      await ensureGmailToken({ canSignIn: envFlag('GMAIL_AUTO_RENEW') });
      await use(new GmailCodeProvider());
    },
    // Time to sign in to Google, apart from the test's own limit.
    { timeout: SIGN_IN_TIMEOUT + 60_000 },
  ],
  esph: async ({ codes, page }, use) => {
    await use(new EsphPlatform(page, codes));
  },
  castillo: async ({ page }, use) => {
    await use(new CastilloPlatform(page));
  },
  claro: async ({ page }, use) => {
    await use(new ClaroPlatform(page));
  },
});

export { expect } from '@playwright/test';
