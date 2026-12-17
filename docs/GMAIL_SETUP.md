# Gmail setup (reading login codes)

The automation reads codes through the Gmail API with [gmail-getter](https://www.npmjs.com/package/gmail-getter). It only needs read access to your inbox.

1. In [Google Cloud Console](https://console.cloud.google.com/) create a project.
2. Enable the [Gmail API](https://console.cloud.google.com/apis/library/gmail.googleapis.com).
3. Configure the OAuth consent screen and add your Gmail address as a test user.
4. In [Credentials](https://console.cloud.google.com/apis/credentials) create an **OAuth client ID** of type **Desktop app** and copy its client id and client secret. Leave **Use this client for an AI-powered agent** off: this is a normal script.
5. Put them in `.env` as `GMAIL_CLIENT_ID` and `GMAIL_CLIENT_SECRET`.
6. Run `npm run gmail:token`, sign in, and put the refresh token it prints in `.env` as `GMAIL_REFRESH_TOKEN`. No `credentials.json` is needed: the command creates it from `.env` and removes it when it finishes.

## Expired tokens

Before a run that needs an emailed code opens any site, it checks the token:

- **Works**: the run goes on. A warning shows if it expires within 24 hours.
- **Expired or revoked, run from a terminal**: Google's sign-in opens in your browser. Sign in with the account that receives the codes; the new token is saved to `.env` and the run continues. It waits 5 minutes.
- **Expired or revoked, unattended** (CI, a scheduler, no terminal): the run stops before opening a payment site. Run `npm run gmail:token` and update `GMAIL_REFRESH_TOKEN`.
- **Any other refusal** (such as a wrong client secret): the run stops with Google's message.

`GMAIL_AUTO_RENEW=true` or `false` overrides the terminal check. To try the renewal without paying:

```bash
ALLOW_REAL_PAYMENTS=false GMAIL_REFRESH_TOKEN=expired npm run esph:headed
```

Notes:

- While the consent screen is in "Testing" mode Google expires refresh tokens after about 7 days. See [Expired tokens](#expired-tokens). Publishing the app avoids the expiry, but Google then requires a homepage URL and a privacy policy URL on the Branding page. Create a new token after publishing.
- Each platform sets its own search query (for ESPH, `ESPH_CODE_EMAIL_QUERY`). Keep it narrow, with `subject:`, so other emails from the same sender are not read as codes.
