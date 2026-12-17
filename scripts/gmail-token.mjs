/**
 * Prints a new Gmail refresh token (npm run gmail:token).
 *
 * gmail-getter only reads the OAuth client from credentials.json. When that file is not
 * there, it is created from .env for the sign-in and removed afterwards.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { config } from 'dotenv';

const FILE = 'credentials.json';
config({ quiet: true });

const temporary = !existsSync(FILE);
if (temporary) {
  const { GMAIL_CLIENT_ID: client_id, GMAIL_CLIENT_SECRET: client_secret } = process.env;
  if (!client_id || !client_secret) {
    console.error(
      `Set GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET in .env, or add ${FILE}. See docs/GMAIL_SETUP.md.`,
    );
    process.exit(1);
  }
  const installed = { client_id, client_secret, redirect_uris: ['http://localhost'] };
  writeFileSync(FILE, JSON.stringify({ installed }), { mode: 0o600 });
}

// Ctrl+C stops the sign-in, but this process stays to clean up.
process.on('SIGINT', () => undefined);
try {
  const { status } = spawnSync('get-refresh-token', { stdio: 'inherit', shell: true });
  process.exitCode = status ?? 1;
} finally {
  if (temporary) rmSync(FILE, { force: true });
}
