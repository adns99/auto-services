import type { Page } from '@playwright/test';
import {
  ESPH_BASE_URL,
  ESPH_PAYMENT_PATH,
  ESPH_RESULT_PATH,
  PLACETOPAY_HOST,
} from '@platforms/esph/config';

export interface EsphMockOptions {
  pending?: boolean;
  /** Amount PlaceToPay asks for; the invoices add up to ¢39.800,00. */
  checkoutTotal?: string;
  /** What happens after "Pagar". `receipt`: PlaceToPay shows a page with a return button. */
  afterPay?: 'approved' | 'receipt' | 'denied' | 'nothing' | 'bank' | 'bank-resend';
}

/**
 * Small stand-ins for the esph-sa.com pages and the PlaceToPay checkout, with the ids
 * and quirks seen on the live sites (2026-12-16). They are not copies of the real sites.
 */
const page = (body: string): string => `<!doctype html><html><body>
<form onsubmit="return false"><button id="edit-submit" type="submit" aria-label="Buscar"></button></form>
${body}</body></html>`;

const LOGIN = page(`
<form id="login" onsubmit="return false">
  <input id="edit-name" name="name" /><input id="edit-pass" name="pass" type="password" />
  <div id="totp"><input id="edit-totp-code" name="totp_code" disabled />
  <input id="edit-get-code-button" type="submit" class="btn totp-gc-btn" value="Obtener código" disabled /></div>
  <button id="edit-submit" type="submit">Iniciar sesión</button>
</form>
<script>
  const name = document.getElementById('edit-name'), pass = document.getElementById('edit-pass');
  // Like Drupal states: only key events enable the button.
  document.addEventListener('keyup', () => {
    document.querySelector('.totp-gc-btn').disabled = !(name.value && pass.value);
  });
  document.querySelector('.totp-gc-btn').onclick = () => {
    document.getElementById('totp').innerHTML =
      '<input id="edit-totp-code--Ab1" name="totp_code" />' +
      '<input id="edit-get-code-button--Cd2" type="submit" class="btn totp-gc-btn" value="Obtener código" />' +
      '<div class="alert alert-primary">Se ha enviado un correo electrónico con el código de autenticación.</div>';
  };
  document.querySelector('#login button').onclick = () => {
    if (pass.value === 'secret' && document.querySelector('[name=totp_code]').value === '482913')
      location.href = '${ESPH_PAYMENT_PATH}';
  };
</script>`);

const TERMS = page(`
<input type="checkbox" id="chkTerminos" /><button id="botSelecIdioma" disabled>Continuar</button>
<script>
  const go = document.getElementById('botSelecIdioma');
  document.getElementById('chkTerminos').onchange = (e) => { go.disabled = !e.target.checked; };
  go.onclick = () => { location.href = '${ESPH_PAYMENT_PATH}/buscar'; };
</script>`);

const CONTRACTS = page(`
<input type="radio" name="TipoBusqueda" id="radTipoBusquedaContrato" checked />
<input type="radio" name="TipoBusqueda" id="radTipoBusquedaIdentificacion" />
<div id="byId" hidden><select id="cboTipoID"></select><input id="txtIdentificacion" /><button id="botBuscarIdentificacion">Agregar</button></div>
<table id="ListaContratosConsultar"><tbody></tbody></table>
<button id="lnkSelectTodos">Seleccionar todo</button><button id="botConsultar" disabled>Consultar</button>
<script>
  const $ = (id) => document.getElementById(id);
  const byId = $('byId');
  $('radTipoBusquedaIdentificacion').onchange = () => { byId.hidden = false; };
  $('radTipoBusquedaContrato').onchange = () => { byId.hidden = true; };
  // The live page asks for the ID types after loading, which can take seconds. Until they
  // arrive "Agregar" throws, and their arrival clears the field and hides the panel.
  let types;
  setTimeout(() => {
    types = ['CÉDULA DE IDENTIDAD'];
    $('cboTipoID').add(new Option(types[0]));
    $('txtIdentificacion').value = '';
    byId.hidden = true;
  }, 2500);
  $('botBuscarIdentificacion').onclick = () => {
    if (!types[0]) return;
    if ($('txtIdentificacion').value !== '1-2345-6789') return;
    $('ListaContratosConsultar').tBodies[0].innerHTML = ['100001', '100002'].map((n) =>
      '<tr><td><input type="checkbox" class="chkConsultar" /></td><td>' + n + '</td></tr>').join('');
  };
  $('lnkSelectTodos').onclick = () => {
    const all = [...document.querySelectorAll('.chkConsultar')];
    all.forEach((box) => { box.checked = true; });
    $('botConsultar').disabled = !all.length;
  };
  $('botConsultar').onclick = () => { location.href = '${ESPH_PAYMENT_PATH}/envio'; };
</script>`);

const INVOICES = page(`
<table id="edit-invoices">
  <thead><tr><th><input type="checkbox" title="Seleccionar todas las filas de esta tabla" /></th><th>Total</th></tr></thead>
  <tbody>
    <tr><td><input type="checkbox" name="invoices[1]" /></td><td>202612</td><td>¢28.800,00</td></tr>
    <tr><td><input type="checkbox" name="invoices[2]" /></td><td>202612</td><td>¢11.000,00</td></tr>
  </tbody>
</table>
<div id="total-wrap">Total a pagar: ¢0,00</div>
<button id="edit-submit" name="pay_invoices">Pagar facturas</button>
<script>
  document.querySelector('thead input').onchange = () => {
    document.querySelectorAll('tbody input').forEach((box) => { box.checked = true; });
    setTimeout(() => { document.getElementById('total-wrap').textContent = 'Total a pagar: ¢39.800,00'; }, 400);
  };
  document.querySelector('[name=pay_invoices]').onclick = () => {
    location.href = 'https://${PLACETOPAY_HOST}/spa/session/1/abc';
  };
</script>`);

const CHECKOUT = `<!doctype html><html><body>
<button id="method" type="button">Tarjeta de Crédito / Débito / Prepago</button>
<form id="card" hidden onsubmit="return false">
  <input id="cardNumber" /><input id="date" placeholder="Mes / Año" /><input id="cvv" type="password" maxlength="3" />
  <input id="name" value="Nombre" /><input id="surname" value="Apellido" /><input id="document" />
  <input name="user.mobile" type="tel" value="+50611112222" />
  <p id="card-error" hidden>El número no coincide con ninguna tarjeta válida</p>
  <div id="c2p" hidden style="position: relative"><div style="position: absolute; inset: 0; z-index: 1"></div><button id="save" type="button" role="switch" aria-checked="true" aria-label="Guardar mi información con Click to Pay"></button></div>
  <p id="phone-error">El número de teléfono no es un valor válido</p>
  <button id="pay" type="submit">Pagar ₡CHECKOUT_TOTAL</button>
</form>
<button type="button">No deseo continuar</button>
<section id="receipt" hidden><button type="button" id="back">Regresar al comercio</button></section>
<script>
  const $ = (id) => document.getElementById(id);
  const afterPay = 'AFTER_PAY';
  const result = () => { location.href = '${ESPH_BASE_URL}${ESPH_RESULT_PATH}'; };
  const phone = document.querySelector('[name="user.mobile"]');
  // The live field adds the country prefix to whatever is typed, and undoes a change
  // that did not come from the keyboard.
  let typed = false;
  let last = phone.value;
  phone.onkeydown = () => { typed = true; };
  phone.oninput = () => {
    if (!typed) { phone.value = last; return; }
    const digits = phone.value.replace(/\\D/g, '');
    phone.value = digits ? '+506' + digits.replace(/^506/, '') : '';
    last = phone.value;
    $('phone-error').hidden = /^\\+506\\d{8}$/.test(phone.value);
  };
  // Like the live form: a pasted number is rejected, a typed one is looked up.
  let cardKeys = 0;
  $('cardNumber').onkeydown = (e) => { if (/^\\d$/.test(e.key)) cardKeys++; };
  $('cardNumber').oninput = async (e) => {
    const digits = e.target.value.replace(/\\D/g, '');
    e.target.value = digits.replace(/(.{4})(?=.)/g, '$1 ');
    $('card-error').hidden = cardKeys === digits.length;
    if (digits.length === 16 && cardKeys === 16) {
      await fetch('/api/v4/session/1/abc/information', { method: 'POST' });
      $('c2p').hidden = false;
    }
  };
  $('date').oninput = (e) => {
    const digits = e.target.value.replace(/\\D/g, '');
    e.target.value = digits.length > 2 ? digits.slice(0, 2) + '/' + digits.slice(2) : digits;
  };
  $('save').onclick = () => { $('save').setAttribute('aria-checked', String($('save').getAttribute('aria-checked') !== 'true')); };
  $('method').onclick = () => { $('method').hidden = true; $('card').hidden = false; };
  $('back').onclick = result;
  $('pay').onclick = () => {
    window.reportPay();
    if (afterPay === 'nothing') return;
    if (afterPay.startsWith('bank')) { location.href = 'https://3dss.placetopay.com/challenge'; return; }
    if (afterPay === 'receipt') { $('card').hidden = true; $('receipt').hidden = false; } else result();
  };
</script></body></html>`;

const BANK = `<!doctype html><html><body>
<form id="choose" action="/raw">
  <input type="radio" name="m" id="m1" checked /><label for="m1">XX@GMAIL.COM E-Mail</label>
  <input type="radio" name="m" id="m2" /><label for="m2">WhatsApp</label>
  <button type="submit" id="ContinueButton">Continuar</button>
</form>
<script>
  // Like the live page: clicked before this runs, the form is submitted natively to a dead end.
  setTimeout(() => { document.getElementById('ContinueButton').onclick = (event) => {
    event.preventDefault();
    document.body.innerHTML = '<input id="code" type="text" /><button type="button" id="resend">Reenviar Otro Código</button>' +
      '<button type="submit" id="confirm">Confirmar Compra</button>';
    let resent = !NEEDS_RESEND;
    document.getElementById('resend').onclick = () => { resent = true; };
    document.getElementById('confirm').onclick = () => {
      if (resent && document.getElementById('code').value === '654321')
        top.location.href = '${ESPH_BASE_URL}${ESPH_RESULT_PATH}';
    };
  }; }, 1500);
</script></body></html>`;

const result = (approved: boolean): string =>
  page(`
<h1>Resultado de la transacción</h1>
<p>${approved ? 'Transacción aprobada' : 'Transacción denegada o cancelada'}</p>
<p>Total: ₡ 39800.00</p><p>Factura: 123456</p><p>Autorización: ${approved ? '383983' : '000000'}</p>
<a href="${ESPH_PAYMENT_PATH}/buscar">Regresar a selección de contratos</a>`);

/** Serves the mock sites and returns a counter of "Pagar" clicks. */
export async function mockEsphSite(
  target: Page,
  { pending = true, checkoutTotal = '39.800,00', afterPay = 'approved' }: EsphMockOptions = {},
): Promise<{ payClicks: () => number }> {
  let clicks = 0;
  await target.exposeFunction('reportPay', () => {
    clicks++;
  });
  const pages: Record<string, string> = {
    '/user/login': LOGIN,
    [ESPH_PAYMENT_PATH]: TERMS,
    [`${ESPH_PAYMENT_PATH}/buscar`]: CONTRACTS,
    [`${ESPH_PAYMENT_PATH}/envio`]: pending ? INVOICES : page('<p>No hay facturas pendientes</p>'),
    [ESPH_RESULT_PATH]: result(afterPay !== 'denied'),
  };
  const contentType = 'text/html; charset=utf-8';
  await target.route(`${ESPH_BASE_URL}/**`, (route) => {
    const body = pages[new URL(route.request().url()).pathname];
    return body === undefined
      ? route.fulfill({ status: 404, body: '' })
      : route.fulfill({ contentType, body });
  });
  await target.route(`https://${PLACETOPAY_HOST}/**`, (route) =>
    route.fulfill({
      contentType,
      body: CHECKOUT.replace('CHECKOUT_TOTAL', checkoutTotal).replace('AFTER_PAY', afterPay),
    }),
  );
  const bankPages: Record<string, string> = {
    '/acs': BANK.replace('NEEDS_RESEND', String(afterPay === 'bank-resend')),
    '/raw': 'GroupedVALIDATEesNextStep',
  };
  await target.route('https://3dss.placetopay.com/**', (route) =>
    route.fulfill({
      contentType,
      body:
        bankPages[new URL(route.request().url()).pathname] ??
        '<!doctype html><html><body><iframe src="/acs"></iframe></body></html>',
    }),
  );
  return { payClicks: () => clicks };
}
