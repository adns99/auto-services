import { expect } from '@playwright/test';
import type { Locator } from '@playwright/test';
import { BasePage } from '@core/BasePage';
import { ESPH_PAYMENT_PATH } from '../config';

/** "Consulta de contratos": finds the contracts of a cédula and selects all of them. */
export class ContractsPage extends BasePage {
  protected readonly path = `${ESPH_PAYMENT_PATH}/buscar`;

  readonly byIdRadio: Locator = this.page.locator('#radTipoBusquedaIdentificacion');
  private readonly byContractRadio: Locator = this.page.locator('#radTipoBusquedaContrato');
  /** Empty until the page has fetched the ID types. */
  private readonly idTypes: Locator = this.page.locator('#cboTipoID option');
  readonly idInput: Locator = this.page.locator('#txtIdentificacion');
  readonly addButton: Locator = this.page.locator('#botBuscarIdentificacion');
  readonly contractCheckboxes: Locator = this.page.locator(
    '#ListaContratosConsultar input.chkConsultar',
  );
  readonly selectAllButton: Locator = this.page.locator('#lnkSelectTodos');
  readonly consultButton: Locator = this.page.locator('#botConsultar');

  protected readyIndicator(): Locator {
    return this.byIdRadio;
  }

  async addContractsOf(cedula: string): Promise<void> {
    await this.waitForIdTypes();
    await this.chooseSearchById();
    await this.idInput.fill(cedula);
    await this.addButton.click();
    await this.contractCheckboxes.first().waitFor({ timeout: 30_000 });
  }

  async consultAll(): Promise<void> {
    await this.selectAllButton.click();
    await expect(this.consultButton).toBeEnabled();
    await this.consultButton.click();
  }

  /**
   * "Agregar" does nothing but throw until the ID types have arrived, and their arrival
   * clears the form, so nothing is touched before then. The request can take seconds.
   */
  private async waitForIdTypes(): Promise<void> {
    await expect(this.idTypes, 'ESPH should load the identification types').not.toHaveCount(0, {
      timeout: 60_000,
    });
  }

  /** The page's own scripts reset the search type while loading, hiding the id field again. */
  private async chooseSearchById(): Promise<void> {
    await this.page.waitForLoadState('load');
    await expect(async () => {
      if (!(await this.idInput.isVisible())) {
        await this.byContractRadio.check({ timeout: 2_000 });
        await this.byIdRadio.check({ timeout: 2_000 });
      }
      await this.page.waitForTimeout(500);
      await expect(this.idInput).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 20_000 });
  }
}
