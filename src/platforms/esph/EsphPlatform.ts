import type { Page } from '@playwright/test';
import { maskCard } from '@config/cards';
import { allowRealPayments } from '@config/env';
import { BasePlatform } from '@core/BasePlatform';
import type { PaymentMethod, PaymentMethodType, PaymentResult } from '@core/types';
import { NoEmailError } from '@services/email/EmailCodeProvider';
import type { EmailCodeProvider } from '@services/email/EmailCodeProvider';
import { formatColones } from '@utils/parseAmount';
import {
  ESPH_BANK_CODE_PATTERN,
  ESPH_BASE_URL,
  ESPH_PAYMENT_PATH,
  ESPH_RESULT_PATH,
  loadEsphConfig,
  PLACETOPAY_HOST,
} from './config';
import type { EsphConfig } from './config';
import { BankVerificationPage } from './pages/BankVerificationPage';
import { ContractsPage } from './pages/ContractsPage';
import { InvoicesPage } from './pages/InvoicesPage';
import { LoginPage } from './pages/LoginPage';
import { PlaceToPayPage } from './pages/PlaceToPayPage';
import { ResultPage } from './pages/ResultPage';
import { TermsPage } from './pages/TermsPage';

const CODE_PATTERN = /\b(\d{6})\b/;
/** Long enough to finish a bank verification (3-D Secure) by hand if the code step fails. */
const RESULT_TIMEOUT = 4 * 60_000;

/** Empresa de Servicios Públicos de Heredia (esph-sa.com): water and electricity. */
export class EsphPlatform extends BasePlatform {
  readonly id = 'esph';
  readonly displayName = 'ESPH';
  readonly supportedMethods: readonly PaymentMethodType[] = ['credit-card'];

  readonly loginPage: LoginPage;
  readonly termsPage: TermsPage;
  readonly contractsPage: ContractsPage;
  readonly invoicesPage: InvoicesPage;
  readonly checkoutPage: PlaceToPayPage;
  readonly bankPage: BankVerificationPage;
  readonly resultPage: ResultPage;

  constructor(
    page: Page,
    private readonly codes: EmailCodeProvider,
    private readonly config: EsphConfig = loadEsphConfig(),
    private readonly resultTimeout = RESULT_TIMEOUT,
  ) {
    super(page);
    this.loginPage = new LoginPage(page);
    this.termsPage = new TermsPage(page);
    this.contractsPage = new ContractsPage(page);
    this.invoicesPage = new InvoicesPage(page);
    this.checkoutPage = new PlaceToPayPage(page);
    this.bankPage = new BankVerificationPage(page);
    this.resultPage = new ResultPage(page);
  }

  async login(): Promise<void> {
    await this.loginPage.open();
    await this.loginPage.enterCredentials(this.config.email, this.config.password);
    const requestedAt = await this.loginPage.requestCode();
    const code = await this.codes.waitForCode({
      query: this.config.codeEmailQuery,
      receivedAfter: requestedAt,
      pattern: CODE_PATTERN,
    });
    await this.loginPage.submitCode(code);
    await this.page.waitForURL((url) => url.pathname.startsWith(ESPH_PAYMENT_PATH));
  }

  async pay(method: PaymentMethod): Promise<PaymentResult> {
    this.assertSupports(method);

    await this.termsPage.accept();
    await this.contractsPage.waitUntilLoaded();
    await this.contractsPage.addContractsOf(this.config.userId);
    await this.contractsPage.consultAll();
    if ((await this.invoicesPage.waitForInvoices()) === 'nothing-due') {
      return { platform: this.id, status: 'nothing-due', message: 'No pending ESPH invoices.' };
    }

    const total = await this.invoicesPage.selectAll();
    const amount = formatColones(total);
    await this.invoicesPage.continueToPayment();
    await this.checkoutPage.chooseCard();
    await this.checkoutPage.fillCard(method.card, this.config);

    const charged = await this.checkoutPage.readAmount();
    if (Math.abs(charged - total) >= 0.005) {
      return this.failed(
        amount,
        `PlaceToPay would charge ${formatColones(charged)}, not the ${amount} total. Nothing was paid.`,
      );
    }
    if (!allowRealPayments()) {
      return {
        platform: this.id,
        status: 'dry-run',
        amount,
        message: `Total ${amount}. Form filled with ${maskCard(method.card)}; "Pagar" not pressed (ALLOW_REAL_PAYMENTS is not true).`,
      };
    }

    const paidAt = new Date();
    await this.checkoutPage.pay();
    return this.confirm(amount, total, paidAt);
  }

  /** Only ESPH's own result page decides whether the payment went through. */
  private async confirm(amount: string, total: number, paidAt: Date): Promise<PaymentResult> {
    const wait = await this.waitForResultPage(total, paidAt);
    if (!wait.arrived) {
      return this.failed(
        amount,
        `No result from ESPH within ${String(this.resultTimeout / 1000)} s after "Pagar" (last page: ${new URL(this.page.url()).host}). The payment may still have gone through: check the ESPH email or your card before running again.${wait.bankProblem ? ` Bank verification: ${wait.bankProblem}` : ''}`,
      );
    }
    const result = await this.resultPage.read();
    if (!result.approved) {
      return this.failed(
        amount,
        `ESPH: ${result.title}.${wait.bankProblem ? ` Bank verification: ${wait.bankProblem}` : ''}`,
      );
    }

    let message = `${result.title}${result.authorization ? `, authorization ${result.authorization}` : ''}.`;
    if (result.total !== undefined && Math.abs(result.total - total) >= 0.005) {
      message += ` Warning: ESPH shows ${formatColones(result.total)} paid, not the ${amount} total.`;
      console.warn(`[esph] ${message}`);
    }
    return {
      platform: this.id,
      status: 'paid',
      amount: result.total === undefined ? amount : formatColones(result.total),
      reference: result.authorization,
      message,
    };
  }

  /**
   * Waits for ESPH's result page, handling what can come first: the bank's verification
   * (once) and PlaceToPay's return button. The button is only pressed on PlaceToPay:
   * ESPH's result page has a "Regresar" link of its own.
   */
  private async waitForResultPage(
    total: number,
    paidAt: Date,
  ): Promise<{ arrived: boolean; bankProblem?: string }> {
    const back = this.checkoutPage.returnButton;
    let deadline = Date.now() + this.resultTimeout;
    let bankHandled = false;
    let bankProblem: string | undefined;
    while (Date.now() < deadline) {
      const url = new URL(this.page.url());
      if (url.origin === ESPH_BASE_URL && url.pathname.startsWith(ESPH_RESULT_PATH)) {
        return { arrived: true, bankProblem };
      }
      if (url.host === PLACETOPAY_HOST && (await back.isVisible().catch(() => false))) {
        await back.click({ timeout: 2_000 }).catch(() => undefined);
      } else if (!bankHandled && (await this.bankPage.isShown())) {
        bankHandled = true;
        bankProblem = await this.verifyWithBank(total, paidAt);
        deadline = Date.now() + this.resultTimeout;
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    return { arrived: false, bankProblem };
  }

  /**
   * Gets the bank's code by email and enters it, but only when the email is for ESPH and
   * for this exact amount. Returns the problem instead of throwing: the payment is under
   * way and can still be finished by hand in a visible browser.
   */
  private async verifyWithBank(total: number, paidAt: Date): Promise<string | undefined> {
    try {
      const requestedAt = (await this.bankPage.requestCodeByEmail()) ?? paidAt;
      let code: string;
      try {
        code = await this.waitForBankCode(total, requestedAt);
      } catch (error) {
        // Only a missing email is worth a resend, not one for another purchase.
        if (!(error instanceof NoEmailError)) throw error;
        console.warn('[esph] the bank code did not arrive; asking for another one');
        code = await this.waitForBankCode(total, await this.bankPage.resendCode());
      }
      await this.bankPage.submitCode(code);
      return undefined;
    } catch (error) {
      const problem = error instanceof Error ? error.message : String(error);
      console.warn(`[esph] bank verification needs attention: ${problem}`);
      return problem;
    }
  }

  private waitForBankCode(total: number, receivedAfter: Date): Promise<string> {
    const amount = formatColones(total)
      .replace('₡', '')
      .replace('.', String.raw`\.`);
    return this.codes.waitForCode({
      query: this.config.bankCodeEmailQuery,
      receivedAfter,
      pattern: ESPH_BANK_CODE_PATTERN,
      mustMatch: [/comercio\s*:?\s*ESPH/i, new RegExp(String.raw`(?<![\d,.])${amount}(?!\d)`)],
      timeoutMs: 120_000,
    });
  }

  private failed(amount: string, message: string): PaymentResult {
    console.error(`[esph] ${message}`);
    return { platform: this.id, status: 'failed', amount, message };
  }
}
