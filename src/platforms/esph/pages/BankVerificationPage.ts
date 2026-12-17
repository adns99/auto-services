import type { Frame, Locator } from '@playwright/test';
import { BasePage } from '@core/BasePage';

const CODE_INPUT =
  'input:not([type="hidden"]):not([type="radio"]):not([type="checkbox"]):not([type="submit"]):not([type="button"])';
/** Time for the bank page's scripts to take over its buttons after it loads. */
const SETTLE_MS = 3_000;
const SUBMIT_TEXT = /^\s*(?:continuar|enviar|verificar|confirmar|validar|aceptar)/i;

/**
 * The bank's card verification (3-D Secure), shown by BAC in an iframe after "Pagar":
 * first "Elija el medio preferido" (E-Mail is preselected) and "Continuar", then the code,
 * "Confirmar Compra" and "Reenviar Otro Código".
 */
export class BankVerificationPage extends BasePage {
  protected readonly path = '/';

  protected readyIndicator(): Locator {
    return this.page.locator('iframe').first();
  }

  async isShown(): Promise<boolean> {
    return (await this.findFrame('#ContinueButton')) !== undefined;
  }

  /** Asks for the code by email. Returns when it was requested, or undefined if there was no choice. */
  async requestCodeByEmail(): Promise<Date | undefined> {
    const frame = await this.findFrame('#ContinueButton');
    if (frame) await this.settle(frame);
    const email = frame?.getByRole('radio', { name: /e-?mail|correo/i });
    if (!frame || !email || (await email.count()) === 0) return undefined;
    if (!(await email.first().isChecked())) await email.first().check({ force: true });
    const requestedAt = new Date();
    await frame.locator('#ContinueButton').click({ timeout: 10_000 });
    return requestedAt;
  }

  /** Presses "Reenviar Otro Código" and returns when. */
  async resendCode(): Promise<Date> {
    const frame = await this.waitForFrame(CODE_INPUT);
    await this.settle(frame);
    const requestedAt = new Date();
    await frame.getByRole('button', { name: /reenviar/i }).click({ timeout: 10_000 });
    return requestedAt;
  }

  async submitCode(code: string): Promise<void> {
    const frame = await this.waitForFrame(CODE_INPUT);
    await this.settle(frame);
    const input = frame.locator(CODE_INPUT).filter({ visible: true }).first();
    await input.click({ timeout: 10_000 });
    await input.pressSequentially(code, { delay: 120 });
    await frame
      .locator('#ContinueButton')
      .or(frame.getByRole('button', { name: SUBMIT_TEXT }))
      .filter({ visible: true })
      .first()
      .click({ timeout: 10_000 });
  }

  /**
   * Clicking before the page's scripts are ready submits the form natively, and the bank
   * answers with a bare "Grouped...VALIDATEesNextStep" page that cannot continue.
   */
  private async settle(frame: Frame): Promise<void> {
    await frame.waitForLoadState('load', { timeout: 20_000 });
    await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
  }

  private async findFrame(selector: string): Promise<Frame | undefined> {
    for (const frame of this.page.frames()) {
      if (frame === this.page.mainFrame()) continue;
      const matches = frame.locator(selector).filter({ visible: true });
      // A frame can navigate or disappear while it is being checked.
      if ((await matches.count().catch(() => 0)) > 0) return frame;
    }
    return undefined;
  }

  private async waitForFrame(selector: string): Promise<Frame> {
    const deadline = Date.now() + 20_000;
    while (Date.now() < deadline) {
      const frame = await this.findFrame(selector);
      if (frame) return frame;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    throw new Error(`The bank page has no code field. It shows: ${await this.describe()}`);
  }

  /** Buttons and fields on the bank page, without their values. */
  private async describe(): Promise<string> {
    const controls = await Promise.all(
      this.page.frames().map((frame) =>
        frame
          .locator('button, input:not([type="hidden"])')
          .evaluateAll((elements) =>
            elements.map(
              (e) =>
                `${e.tagName.toLowerCase()}#${e.id}[${e.getAttribute('type') ?? ''}] ${e.textContent.trim()}`,
            ),
          )
          .catch(() => []),
      ),
    );
    return controls.flat().join('; ');
  }
}
