import type { Locator } from '@playwright/test';
import { BasePage } from '@core/BasePage';
import { ESPH_PAYMENT_PATH } from '../config';

/** "Pago en línea": terms and conditions, shown after every login. */
export class TermsPage extends BasePage {
  protected readonly path = ESPH_PAYMENT_PATH;

  readonly termsCheckbox: Locator = this.page.locator('#chkTerminos');
  readonly continueButton: Locator = this.page.locator('#botSelecIdioma');

  protected readyIndicator(): Locator {
    return this.termsCheckbox;
  }

  async accept(): Promise<void> {
    await this.termsCheckbox.check();
    await this.continueButton.click();
  }
}
