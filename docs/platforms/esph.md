# ESPH (esph-sa.com)

Water and electricity, paid together through PlaceToPay.

- Login: https://www.esph-sa.com/user/login?destination=/tramites/pago-en-linea
- Account: `ESPH_EMAIL` and `ESPH_PASSWORD`, plus a code emailed on every login
- Contracts: looked up by `ESPH_USER_ID` (cédula)
- Payment method: credit card (`ESPH_CARD` alias), with `CARD_PHONE_NUMBER` as the owner's phone

## Flow

Before the first step, the Gmail token is checked and renewed if it expired ([Gmail setup](../GMAIL_SETUP.md#expired-tokens)).

1. **Login** (`LoginPage`): type the email and password key by key (the site only enables **Obtener código** on key events) and press **Obtener código**.
2. Wait for "Se ha enviado un correo electrónico con el código de autenticación", read the 6-digit code from Gmail (`ESPH_CODE_EMAIL_QUERY`), enter it and press **Iniciar sesión**.
3. **Terms** (`TermsPage`): tick `#chkTerminos` and press **Continuar**.
4. **Contracts** (`ContractsPage`): wait until the page has loaded its identification types (`#cboTipoID`; **Agregar** does nothing before that), choose **Por identificación**, enter the cédula as `9-9999-9999`, press **Agregar**, wait for the contracts, then **Seleccionar todo** and **Consultar**. The page resets the search type while it loads, so that choice is retried.
5. **Invoices** (`InvoicesPage`): select every invoice and wait until **Total a pagar** equals the sum of the rows. With no invoices, `pay()` returns `nothing-due`.
6. Press **Pagar facturas**, which opens PlaceToPay (`checkout.placetopay.com`). The session expires after 10 minutes.
7. **Card form** (`PlaceToPayPage`): choose **Tarjeta de Crédito / Débito / Prepago** and type the phone (8 local digits; the field adds +506), card number, expiry and CVV key by key. PlaceToPay rejects a pasted card number, so the run waits for its card lookup (`/information`). The **Click to Pay** switch that then appears is turned off, so the card is not saved. Name, surname and cédula come prefilled from the ESPH account and are only filled when empty.
8. Check that the amount on the **Pagar** button equals the invoice total. If not, stop with `failed`; nothing is paid.
9. **Dry run**: unless `ALLOW_REAL_PAYMENTS=true`, stop here and return `dry-run`. The PlaceToPay session is left to expire.
10. Press **Pagar**.
11. **Bank verification** (`BankVerificationPage`, BAC in an iframe on `3dss.placetopay.com`): choose E-Mail, press **Continuar**, read the code from Gmail (`ESPH_BANK_CODE_EMAIL_QUERY`) and press **Confirmar Compra**. The code is only used if the email names ESPH and the exact amount. If no email arrives in 2 minutes, press **Reenviar Otro Código** once. The run waits for the page's scripts before each click; clicking too early ends in a bare `Grouped...VALIDATEesNextStep` page.
12. Wait up to 4 more minutes for ESPH's result page, which leaves time to finish by hand in a visible browser.
13. **Result** (`ResultPage`, `/recaudacion/pago-online/respuesta`): "Transacción aprobada" returns `paid` with the **Autorización** number; "Transacción denegada o cancelada" returns `failed`.

If no result arrives in time, the run fails and says the payment may still have gone through. Check for the email "ESPH: Aviso de estado de pago" before running again.

## Running

```bash
npm run test:mock     # offline, against stand-in pages (tests/mock/esphSite.ts)
npm run esph:headed   # visible browser, dry run unless ALLOW_REAL_PAYMENTS=true
```

Every run requests a new login code.

## Status

- Verified live on 2026-12-16 up to the bank's code page, and the result page of a cancelled payment. In the last attempt the bank's email never arrived, so no payment has been completed yet.
- Do not retry many times in a row: every attempt asks the bank for a new code.
- Not seen live yet: entering the code and resending it, what follows, the approved result page (its wording comes from ESPH's payment emails), and the invoice page when nothing is due.
- There is no spending limit for ESPH. The site itself only accepts invoices under ₡250,000.
