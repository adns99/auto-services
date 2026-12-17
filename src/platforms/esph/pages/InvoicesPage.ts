import { expect } from '@playwright/test';
import type { Locator } from '@playwright/test';
import { BasePage } from '@core/BasePage';
import { parseAmount, parseTotal } from '@utils/parseAmount';
import { ESPH_PAYMENT_PATH } from '../config';

/** Not seen on the live site yet: what ESPH shows when every invoice is paid. */
const NOTHING_DUE_TEXT =
  /no\s+(?:tiene|posee|hay|existen|registra|se\s+encontraron)\s+(?:\w+\s+){0,2}(?:facturas?|deudas?|pendientes?)/i;

/** "Consulta de facturas pendientes": selects every invoice and goes to PlaceToPay. */
export class InvoicesPage extends BasePage {
  protected readonly path = `${ESPH_PAYMENT_PATH}/envio`;

  readonly rows: Locator = this.page
    .locator('#edit-invoices tbody tr')
    .filter({ has: this.page.locator('input[name^="invoices["]') });
  readonly selectAllCheckbox: Locator = this.page.locator(
    '#edit-invoices thead input[type="checkbox"]',
  );
  readonly total: Locator = this.page.locator('#total-wrap');
  readonly payButton: Locator = this.page.locator('button[name="pay_invoices"]');
  readonly nothingDue: Locator = this.page
    .getByText(NOTHING_DUE_TEXT)
    .filter({ visible: true })
    .first();

  protected readyIndicator(): Locator {
    return this.rows.first();
  }

  async waitForInvoices(): Promise<'invoices' | 'nothing-due'> {
    await this.rows.first().or(this.nothingDue).first().waitFor({ timeout: 60_000 });
    return (await this.rows.count()) > 0 ? 'invoices' : 'nothing-due';
  }

  /** Selects every invoice and returns the total, once it equals the sum of the rows. */
  async selectAll(): Promise<number> {
    await this.selectAllCheckbox.check();
    const amounts = await this.rows.locator('td', { hasText: /^\s*[¢₡]/ }).allInnerTexts();
    expect(amounts, 'every invoice should show one amount').toHaveLength(await this.rows.count());
    const sum = amounts.reduce((total, text) => total + parseAmount(text), 0);
    // The total starts at ¢0,00 and is updated by AJAX after each selection.
    await expect
      .poll(async () => parseTotal((await this.total.allInnerTexts()).join(' ') || 'Total 0'), {
        message: '"Total a pagar" should equal the sum of the invoices',
        timeout: 20_000,
      })
      .toBeCloseTo(sum, 2);
    return sum;
  }

  async continueToPayment(): Promise<void> {
    await this.payButton.click();
  }
}
