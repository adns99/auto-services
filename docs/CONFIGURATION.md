# Configuration

All settings live in `.env` (gitignored). Copy `.env.example` and fill it in.

| Variable                     | Required              | Description                                                                                        |
| ---------------------------- | --------------------- | -------------------------------------------------------------------------------------------------- |
| `HEADLESS`                   | no                    | `false` shows the browser. Default `true`.                                                         |
| `ALLOW_REAL_PAYMENTS`        | no                    | Must be `true` for any payment to be submitted. Default `false`.                                   |
| `GMAIL_CLIENT_ID`            | for email-code logins | OAuth client id ([Gmail setup](GMAIL_SETUP.md))                                                    |
| `GMAIL_CLIENT_SECRET`        | for email-code logins | OAuth client secret                                                                                |
| `GMAIL_REFRESH_TOKEN`        | for email-code logins | From `npm run gmail:token`                                                                         |
| `GMAIL_AUTO_RENEW`           | no                    | Sign in again when the token expired. Default: only for runs from a terminal, never in CI          |
| `CARD_<ALIAS>_HOLDER`        | per card              | Name on the card                                                                                   |
| `CARD_<ALIAS>_NUMBER`        | per card              | Card number, spaces allowed                                                                        |
| `CARD_<ALIAS>_EXPIRY_MONTH`  | per card              | `1`-`12`                                                                                           |
| `CARD_<ALIAS>_EXPIRY_YEAR`   | per card              | Four digits                                                                                        |
| `CARD_<ALIAS>_CVV`           | per card              | Security code                                                                                      |
| `CARD_PHONE_NUMBER`          | for ESPH              | Card owner's phone, 8 digits (a +506 prefix is dropped)                                            |
| `ESPH_EMAIL`                 | for ESPH              | Email registered on esph-sa.com                                                                    |
| `ESPH_PASSWORD`              | for ESPH              | Password on esph-sa.com                                                                            |
| `ESPH_USER_ID`               | for ESPH              | Cédula the contracts are looked up by, with or without dashes                                      |
| `ESPH_PAYMENT_METHOD`        | no                    | Default `credit-card`                                                                              |
| `ESPH_CARD`                  | no                    | Card alias to pay ESPH with. Default `MAIN`                                                        |
| `ESPH_CODE_EMAIL_QUERY`      | no                    | Gmail search for the code email. Default `from:info@esph-sa.com subject:"Código de autenticación"` |
| `ESPH_BANK_CODE_EMAIL_QUERY` | no                    | Gmail search for the bank's purchase code. Default: BAC's "Código Verificación de Compra" for ESPH |
| `CASTILLO_USERNAME`          | for Castillo          | Username on pagoscastillo.com                                                                      |
| `CASTILLO_PASSWORD`          | for Castillo          | Password on pagoscastillo.com                                                                      |
| `CASTILLO_PAYMENT_METHOD`    | no                    | Default `credit-card`                                                                              |
| `CASTILLO_CARD`              | no                    | Card alias to pay Castillo with. Default `MAIN`                                                    |
| `PHONE_NUMBER`               | for Claro             | Claro mobile number the bill is looked up by                                                       |
| `CLARO_EMAIL`                | for Claro             | Email entered on the Claro card form for the receipt                                               |
| `CLARO_PAYMENT_METHOD`       | no                    | Default `credit-card`                                                                              |
| `CLARO_CARD`                 | no                    | Card alias to pay Claro with. Default `MAIN`                                                       |
| `CLARO_MAX_TOTAL`            | no                    | Highest Claro total paid without approval. Default `60000`                                         |
| `CLARO_APPROVED_TOTAL`       | no                    | Approves one bill above the limit: set it to that exact total                                      |

A Claro bill above `CLARO_MAX_TOTAL` is never paid on its own: the run stops with `needs-approval` and prints the variable to set. See [Claro](platforms/claro.md).

Add more cards by repeating the `CARD_<ALIAS>_*` block with another alias (for example `CARD_VISA_*`) and pointing a platform at it.
