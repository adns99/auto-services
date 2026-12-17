import { expect } from '@playwright/test';
import type { Locator } from '@playwright/test';
import { BasePage } from '@core/BasePage';
import type { CreditCard } from '@core/types';
import { parseAmount } from '@utils/parseAmount';
import { typeLikeHuman } from '@utils/typeInto';

export interface CardOwner {
  /** Cédula, used only when PlaceToPay does not prefill it. */
  userId: string;
  /** 8 local digits: the field adds +506 itself. */
  phone: string;
}

/**
 * PlaceToPay checkout (checkout.placetopay.com), opened by ESPH's "Pagar facturas".
 * The owner's name, surname and cédula come prefilled from the ESPH account.
 * The session expires 10 minutes after it is opened.
 */
export class PlaceToPayPage extends BasePage {
  protected readonly path = '/';

  readonly cardMethodButton: Locator = this.page.getByRole('button', {
    name: /tarjeta de cr[eé]dito/i,
  });
  readonly cardNumberInput: Locator = this.page.locator('#cardNumber');
  readonly expiryInput: Locator = this.page.locator('#date');
  readonly cvvInput: Locator = this.page.locator('#cvv');
  readonly nameInput: Locator = this.page.locator('#name');
  readonly surnameInput: Locator = this.page.locator('#surname');
  readonly documentInput: Locator = this.page.locator('#document');
  readonly phoneInput: Locator = this.page.locator('input[name="user.mobile"]');
  readonly validationError: Locator = this.page
    .getByText(
      /no es un valor v[aá]lido|no coincide con ninguna tarjeta|es (?:obligatorio|requerido)/i,
    )
    .filter({ visible: true })
    .first();
  /** "Guardar mi información con Click to Pay". */
  readonly saveCardSwitch: Locator = this.page.getByRole('switch', { name: /click to pay/i });
  /** "Pagar ₡39.800,00". */
  readonly payButton: Locator = this.page.getByRole('button', { name: /^\s*pagar\s*[₡¢]/i });
  /** Not seen on the live site yet: the way back to ESPH if PlaceToPay shows its own receipt. */
  readonly returnButton: Locator = this.page
    .getByRole('button', { name: /^\s*(?:regresar|volver|finalizar)/i })
    .or(this.page.getByRole('link', { name: /^\s*(?:regresar|volver|finalizar)/i }))
    .first();

  protected readyIndicator(): Locator {
    return this.cardMethodButton;
  }

  async chooseCard(): Promise<void> {
    await this.cardMethodButton.waitFor({ timeout: 60_000 });
    await this.cardMethodButton.click();
    await this.cardNumberInput.waitFor({ timeout: 30_000 });
  }

  async fillCard(card: CreditCard, owner: CardOwner): Promise<void> {
    const [firstName = '', ...surnames] = card.holder.trim().split(/\s+/);
    await this.fillIfEmpty(this.nameInput, firstName);
    await this.fillIfEmpty(this.surnameInput, surnames.join(' '));
    await this.fillIfEmpty(this.documentInput, owner.userId.replace(/\D/g, ''));
    // The phone comes prefilled from the ESPH account, and the field adds +506 itself.
    await typeLikeHuman(this.phoneInput, owner.phone);
    await this.expectDigits(this.phoneInput, `506${owner.phone}`, 'phone');

    const expiry = `${card.expiryMonth}${card.expiryYear.slice(-2)}`;
    await this.typeCardNumber(card.number);
    await typeLikeHuman(this.expiryInput, expiry);
    await this.expectDigits(this.expiryInput, expiry, 'expiry');
    await typeLikeHuman(this.cvvInput, card.cvv);
    await this.expectDigits(this.cvvInput, card.cvv, 'CVV');
    await this.declineClickToPay();
    await this.assertValid();
  }

  /** The amount on the "Pagar" button: what the card would be charged. */
  async readAmount(): Promise<number> {
    return parseAmount(await this.payButton.innerText());
  }

  /** Waits for "Pagar" to be enabled on a form without errors, then clicks it. */
  async pay(): Promise<void> {
    await this.assertValid();
    await this.payButton.click();
  }

  private async assertValid(): Promise<void> {
    await expect(this.validationError, 'the card form should have no errors').toBeHidden();
    await expect(this.payButton).toBeEnabled();
  }

  /**
   * Types the number key by key and waits for PlaceToPay to look the card up. With fill()
   * the lookup never runs and the form says "El número no coincide con ninguna tarjeta válida".
   */
  private async typeCardNumber(number: string): Promise<void> {
    const lookup = this.page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        new URL(response.url()).pathname.endsWith('/information'),
      { timeout: 30_000 },
    );
    const [response] = await Promise.all([lookup, typeLikeHuman(this.cardNumberInput, number)]);
    if (!response.ok()) {
      throw new Error(`PlaceToPay could not look the card up (HTTP ${String(response.status())}).`);
    }
    await this.expectDigits(this.cardNumberInput, number, 'card number');
  }

  /** After the lookup PlaceToPay offers, already switched on, to save the card in Click to Pay. */
  private async declineClickToPay(): Promise<void> {
    try {
      await this.saveCardSwitch.waitFor({ timeout: 5_000 });
    } catch {
      return; // Not offered for this card.
    }
    if ((await this.saveCardSwitch.getAttribute('aria-checked')) === 'true') {
      // With the keyboard: the switch's own label covers it and takes mouse clicks.
      await this.saveCardSwitch.press('Space', { timeout: 5_000 });
    }
    await expect(this.saveCardSwitch).toHaveAttribute('aria-checked', 'false');
  }

  /** Checks a field without printing its value: these are card details. */
  private async expectDigits(input: Locator, expected: string, field: string): Promise<void> {
    await expect
      .poll(async () => (await input.inputValue()).replace(/\D/g, '') === expected, {
        message: `the ${field} field should hold the typed value`,
      })
      .toBe(true);
  }

  private async fillIfEmpty(input: Locator, value: string): Promise<void> {
    if (!(await input.inputValue()).trim()) await input.fill(value);
  }
}
