import { expect } from '@playwright/test';
import type { Locator } from '@playwright/test';
import { BasePage } from '@core/BasePage';
import { ESPH_LOGIN_PATH } from '../config';

/**
 * ESPH login (Drupal): email and password, "Obtener código", then the emailed code.
 *
 * The code field and its button get a new random id suffix on every AJAX reply, so they
 * are located by name and class. `#edit-submit` is also the id of the site search button.
 */
export class LoginPage extends BasePage {
  protected readonly path = ESPH_LOGIN_PATH;

  readonly emailInput: Locator = this.page.locator('#edit-name');
  readonly passwordInput: Locator = this.page.locator('#edit-pass');
  readonly getCodeButton: Locator = this.page.locator('input.totp-gc-btn');
  readonly codeSentMessage: Locator = this.page.getByText(
    /se ha enviado un correo electr[oó]nico con el c[oó]digo/i,
  );
  readonly codeInput: Locator = this.page.locator('input[name="totp_code"]');
  readonly submitButton: Locator = this.page.getByRole('button', {
    name: 'Iniciar sesión',
    exact: true,
  });

  protected readyIndicator(): Locator {
    return this.emailInput;
  }

  async enterCredentials(email: string, password: string): Promise<void> {
    // "Obtener código" is enabled by keyup events, which fill() does not send.
    await this.emailInput.pressSequentially(email);
    await this.passwordInput.pressSequentially(password);
    await expect(this.getCodeButton).toBeEnabled();
  }

  /** Clicks "Obtener código" and returns the time it was requested. */
  async requestCode(): Promise<Date> {
    const requestedAt = new Date();
    await this.getCodeButton.click();
    await this.codeSentMessage.waitFor({ timeout: 30_000 });
    return requestedAt;
  }

  async submitCode(code: string): Promise<void> {
    await this.codeInput.fill(code);
    await this.submitButton.click();
  }
}
