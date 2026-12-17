import type { Locator } from '@playwright/test';
import { BasePage } from '@core/BasePage';
import { parseAmount } from '@utils/parseAmount';
import { ESPH_RESULT_PATH } from '../config';

export interface EsphResult {
  approved: boolean;
  title: string;
  /** "Autorización". */
  authorization?: string;
  /** "Total", in colones. */
  total?: number;
}

/**
 * "Resultado de la transacción", where PlaceToPay sends the browser back to:
 * "Transacción aprobada" or "Transacción denegada o cancelada", then Total, Factura
 * and Autorización ("000000" when it was not approved).
 */
export class ResultPage extends BasePage {
  protected readonly path = ESPH_RESULT_PATH;

  readonly outcome: Locator = this.page
    .getByText(/^\s*transacci[oó]n\s+(?:aprobada|denegada|cancelada|rechazada|pendiente)/i)
    .filter({ visible: true })
    .first();

  protected readyIndicator(): Locator {
    return this.outcome;
  }

  async read(): Promise<EsphResult> {
    await this.waitUntilLoaded();
    const title = (await this.outcome.innerText()).trim();
    const text = await this.page.locator('body').innerText();
    const totalText = /\btotal\s*:\s*([^\n]*\d[^\n]*)/i.exec(text)?.[1];
    return {
      approved: /^transacci[oó]n\s+aprobada/i.test(title),
      title,
      authorization: /autorizaci[oó]n\s*:\s*([A-Z0-9-]+)/i.exec(text)?.[1],
      total: totalText ? parseAmount(totalText) : undefined,
    };
  }
}
