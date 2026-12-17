import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { authenticate } from '@google-cloud/local-auth';
import { requireEnv } from '@config/env';
import { saveEnvValue } from '@config/envFile';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';
const ONE_DAY_SECONDS = 24 * 60 * 60;
export const SIGN_IN_TIMEOUT = 5 * 60_000;

export interface OAuthClient {
  clientId: string;
  clientSecret: string;
}

export type TokenCheck = { valid: true; expiresInSeconds?: number } | { valid: false };

export interface EnsureTokenOptions {
  /** Whether someone is there to sign in to Google. */
  canSignIn: boolean;
  check?: typeof checkRefreshToken;
  signIn?: typeof signInWithGoogle;
  save?: typeof saveEnvValue;
}

/**
 * Asks Google whether the refresh token still works. `valid: false` means it expired or
 * was revoked, which signing in again fixes. Any other refusal throws.
 */
export async function checkRefreshToken(
  client: OAuthClient,
  refreshToken: string,
  request: typeof fetch = fetch,
): Promise<TokenCheck> {
  const response = await request(TOKEN_URL, {
    method: 'POST',
    signal: AbortSignal.timeout(15_000),
    body: new URLSearchParams({
      client_id: client.clientId,
      client_secret: client.clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  const body = (await response.json()) as {
    error?: string;
    error_description?: string;
    refresh_token_expires_in?: number;
  };
  if (response.ok) return { valid: true, expiresInSeconds: body.refresh_token_expires_in };
  if (body.error === 'invalid_grant') return { valid: false };
  throw new Error(
    `Google refused the Gmail login (${body.error ?? `HTTP ${String(response.status)}`}: ${body.error_description ?? 'no details'}). Check the GMAIL_* values in .env.`,
  );
}

/** Opens Google's sign-in in the default browser and returns the new refresh token. */
export async function signInWithGoogle(client: OAuthClient): Promise<string> {
  // The sign-in helper only reads the client from a file, so it gets a temporary one.
  const directory = await mkdtemp(join(tmpdir(), 'gmail-sign-in-'));
  const keyfilePath = join(directory, 'client.json');
  let timer: NodeJS.Timeout | undefined;
  try {
    const installed = {
      client_id: client.clientId,
      client_secret: client.clientSecret,
      redirect_uris: ['http://localhost'],
    };
    await writeFile(keyfilePath, JSON.stringify({ installed }), { mode: 0o600 });
    const tooLate = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        reject(new Error('Nobody finished the Google sign-in in time.'));
      }, SIGN_IN_TIMEOUT);
    });
    const session = await Promise.race([authenticate({ scopes: [SCOPE], keyfilePath }), tooLate]);
    const token = session.credentials.refresh_token;
    if (!token) throw new Error('Google did not return a refresh token.');
    return token;
  } finally {
    clearTimeout(timer);
    await rm(directory, { recursive: true, force: true });
  }
}

/**
 * Makes sure the Gmail refresh token works before a run needs an emailed code. An expired
 * one is renewed by signing in, and saved to .env; with nobody there to sign in, this
 * throws so the run stops before it opens a payment site. Never logs the token.
 */
export async function ensureGmailToken({
  canSignIn,
  check = checkRefreshToken,
  signIn = signInWithGoogle,
  save = saveEnvValue,
}: EnsureTokenOptions): Promise<'valid' | 'renewed'> {
  const client = {
    clientId: requireEnv('GMAIL_CLIENT_ID'),
    clientSecret: requireEnv('GMAIL_CLIENT_SECRET'),
  };
  const current = await check(client, requireEnv('GMAIL_REFRESH_TOKEN'));
  if (current.valid) {
    const left = current.expiresInSeconds;
    if (left !== undefined && left < ONE_DAY_SECONDS) {
      console.warn(`[gmail] the token expires in ${String(Math.floor(left / 3600))} hours.`);
    }
    return 'valid';
  }

  if (!canSignIn) {
    throw new Error(
      'The Gmail token has expired or was revoked, and nobody can sign in during this run. Run "npm run gmail:token" and set GMAIL_REFRESH_TOKEN. No payment site was opened.',
    );
  }
  console.warn(
    `[gmail] the token has expired. Sign in to Google in the browser window that opens, with the account that receives the codes (waiting up to ${String(SIGN_IN_TIMEOUT / 60_000)} minutes).`,
  );
  const token = await signIn(client);
  if (!(await check(client, token)).valid) {
    throw new Error('Google did not accept the new Gmail token.');
  }
  save('GMAIL_REFRESH_TOKEN', token);
  process.env.GMAIL_REFRESH_TOKEN = token;
  console.info('[gmail] new token saved to .env; carrying on with the run.');
  return 'renewed';
}
