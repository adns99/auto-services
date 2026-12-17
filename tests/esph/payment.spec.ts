import { getCard, maskCard } from '@config/cards';
import { hasEnv } from '@config/env';
import { loadEsphConfig } from '@platforms/esph/config';
import { expect, test } from '../fixtures';

test.describe('ESPH water and electricity', () => {
  test.skip(
    !hasEnv(
      'ESPH_EMAIL',
      'ESPH_PASSWORD',
      'ESPH_USER_ID',
      'CARD_PHONE_NUMBER',
      'GMAIL_CLIENT_ID',
      'GMAIL_CLIENT_SECRET',
      'GMAIL_REFRESH_TOKEN',
    ),
    'ESPH and Gmail credentials are not set in .env',
  );

  // One test, not login + payment: every login needs a new emailed code.
  test('logs in and pays the pending invoices by card', async ({ esph }) => {
    // Waiting for the code and for a bank verification can take minutes.
    test.setTimeout(12 * 60_000);
    const card = getCard(loadEsphConfig().cardAlias);
    test.info().annotations.push({ type: 'card', description: maskCard(card) });

    await esph.login();
    const result = await esph.pay({ type: 'credit-card', card });
    test.info().annotations.push({
      type: 'result',
      description: `${result.status}${result.amount ? ` ${result.amount}` : ''}${result.reference ? ` (authorization ${result.reference})` : ''}: ${result.message ?? ''}`,
    });

    // dry-run unless ALLOW_REAL_PAYMENTS=true; nothing-due when there are no pending invoices.
    expect(['paid', 'dry-run', 'nothing-due'], result.message).toContain(result.status);
  });
});
