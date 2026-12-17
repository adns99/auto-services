import type { CreditCardPayment, PaymentResult } from '@core/types';
import { ESPH_BASE_URL } from '@platforms/esph/config';
import type { EsphConfig } from '@platforms/esph/config';
import { EsphPlatform } from '@platforms/esph/EsphPlatform';
import { NoEmailError } from '@services/email/EmailCodeProvider';
import type { EmailCodeProvider } from '@services/email/EmailCodeProvider';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { mockEsphSite } from './esphSite';

const config: EsphConfig = {
  email: 'me@example.com',
  password: 'secret',
  userId: '1-2345-6789',
  phone: '88887777',
  codeEmailQuery: 'from:test',
  bankCodeEmailQuery: 'from:bank',
  paymentMethod: 'credit-card',
  cardAlias: 'TEST',
};
const method: CreditCardPayment = {
  type: 'credit-card',
  card: {
    alias: 'TEST',
    holder: 'NOMBRE APELLIDO',
    number: '4111111111111111',
    expiryMonth: '07',
    expiryYear: '2030',
    cvv: '123',
  },
};
/** How many bank emails never arrive in the current test. */
let lostBankEmails = 0;
const codes: EmailCodeProvider = {
  waitForCode: ({ query, mustMatch = [] }) => {
    if (query !== config.bankCodeEmailQuery) return Promise.resolve('482913');
    if (lostBankEmails-- > 0) return Promise.reject(new NoEmailError('no email'));
    const email =
      'Comercio: ESPH S.A -SW Colon Monto: CRC 39,800.00 Código de Confirmación: 654321';
    return mustMatch.length === 2 && mustMatch.every((expected) => expected.test(email))
      ? Promise.resolve('654321')
      : Promise.reject(new Error('wrong purchase'));
  },
};

async function run(page: Page, resultTimeout?: number): Promise<[EsphPlatform, PaymentResult]> {
  const esph = new EsphPlatform(page, codes, config, resultTimeout);
  await esph.login();
  return [esph, await esph.pay(method)];
}

test.use({ baseURL: ESPH_BASE_URL });

test.describe('ESPH flow against a mock site', () => {
  test.beforeEach(() => {
    process.env.ALLOW_REAL_PAYMENTS = 'true';
  });

  test.afterEach(() => {
    delete process.env.ALLOW_REAL_PAYMENTS;
    lostBankEmails = 0;
  });

  test('dry run logs in, fills the card form and never presses Pagar', async ({ page }) => {
    process.env.ALLOW_REAL_PAYMENTS = 'false';
    const site = await mockEsphSite(page);
    const [esph, result] = await run(page);

    expect(result).toMatchObject({ status: 'dry-run', amount: '₡39,800.00' });
    await expect(esph.checkoutPage.cardNumberInput).toHaveValue('4111 1111 1111 1111');
    await expect(esph.checkoutPage.expiryInput).toHaveValue('07/30');
    await expect(esph.checkoutPage.cvvInput).toHaveValue('123');
    await expect(esph.checkoutPage.phoneInput).toHaveValue('+50688887777');
    await expect(esph.checkoutPage.nameInput).toHaveValue('Nombre');
    await expect(esph.checkoutPage.documentInput).toHaveValue('123456789');
    await expect(esph.checkoutPage.saveCardSwitch).toHaveAttribute('aria-checked', 'false');
    expect(site.payClicks()).toBe(0);
  });

  for (const afterPay of ['approved', 'receipt', 'bank'] as const) {
    test(`pays and reads the ESPH result (${afterPay})`, async ({ page }) => {
      const site = await mockEsphSite(page, { afterPay });
      const [, result] = await run(page);

      expect(result).toMatchObject({
        status: 'paid',
        amount: '₡39,800.00',
        reference: '383983',
        message: 'Transacción aprobada, authorization 383983.',
      });
      expect(site.payClicks()).toBe(1);
    });
  }

  test('asks the bank for another code when the first email never arrives', async ({ page }) => {
    lostBankEmails = 1;
    // This mock only accepts the code after "Reenviar Otro Código" was pressed.
    const site = await mockEsphSite(page, { afterPay: 'bank-resend' });
    const [, result] = await run(page);

    expect(result.status).toBe('paid');
    expect(site.payClicks()).toBe(1);
  });

  test('reports a denied payment', async ({ page }) => {
    await mockEsphSite(page, { afterPay: 'denied' });
    const [, result] = await run(page);

    expect(result.status).toBe('failed');
    expect(result.message).toContain('Transacción denegada o cancelada');
  });

  test('warns to check before rerunning when no result arrives', async ({ page }) => {
    const site = await mockEsphSite(page, { afterPay: 'nothing' });
    const [, result] = await run(page, 1_500);

    expect(result.status).toBe('failed');
    expect(result.message).toContain('may still have gone through');
    expect(site.payClicks()).toBe(1);
  });

  test('stops when PlaceToPay asks for a different amount', async ({ page }) => {
    const site = await mockEsphSite(page, { checkoutTotal: '50.000,00' });
    const [, result] = await run(page);

    expect(result.status).toBe('failed');
    expect(result.message).toContain('would charge ₡50,000.00, not the ₡39,800.00 total');
    expect(site.payClicks()).toBe(0);
  });

  test('returns nothing-due when there are no invoices', async ({ page }) => {
    await mockEsphSite(page, { pending: false });
    const [, result] = await run(page);

    expect(result.status).toBe('nothing-due');
  });
});
