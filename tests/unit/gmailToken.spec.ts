import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { saveEnvValue } from '@config/envFile';
import { checkRefreshToken, ensureGmailToken } from '@services/email/gmailToken';
import type { EnsureTokenOptions } from '@services/email/gmailToken';
import { expect, test } from '@playwright/test';

const client = { clientId: 'id', clientSecret: 'secret' };
const answer = (status: number, body: object): typeof fetch => {
  return () => Promise.resolve(new Response(JSON.stringify(body), { status }));
};

/** Fakes where only the token "new" is valid, recording sign-ins and saves. */
function fakes(): { calls: string[]; options: Omit<EnsureTokenOptions, 'canSignIn'> } {
  const calls: string[] = [];
  return {
    calls,
    options: {
      check: (_client, token) => Promise.resolve({ valid: token === 'new' }),
      signIn: () => {
        calls.push('sign-in');
        return Promise.resolve('new');
      },
      save: (name, value) => calls.push(`save ${name}=${value}`),
    },
  };
}

test.describe('Gmail token', () => {
  const names = ['GMAIL_CLIENT_ID', 'GMAIL_CLIENT_SECRET', 'GMAIL_REFRESH_TOKEN'] as const;
  const before = names.map((name) => process.env[name]);

  test.beforeEach(() => {
    process.env.GMAIL_CLIENT_ID = 'id';
    process.env.GMAIL_CLIENT_SECRET = 'secret';
    process.env.GMAIL_REFRESH_TOKEN = 'old';
  });

  test.afterAll(() => {
    names.forEach((name, index) => {
      process.env[name] = before[index] ?? '';
    });
  });

  test('keeps a token that still works', async () => {
    process.env.GMAIL_REFRESH_TOKEN = 'new';
    const { calls, options } = fakes();

    await expect(ensureGmailToken({ ...options, canSignIn: true })).resolves.toBe('valid');
    expect(calls).toEqual([]);
  });

  test('signs in and saves a new token when it expired', async () => {
    const { calls, options } = fakes();

    await expect(ensureGmailToken({ ...options, canSignIn: true })).resolves.toBe('renewed');
    expect(calls).toEqual(['sign-in', 'save GMAIL_REFRESH_TOKEN=new']);
    expect(process.env.GMAIL_REFRESH_TOKEN).toBe('new');
  });

  test('stops without signing in when nobody is there', async () => {
    const { calls, options } = fakes();

    await expect(ensureGmailToken({ ...options, canSignIn: false })).rejects.toThrow(
      /No payment site was opened/,
    );
    expect(calls).toEqual([]);
  });

  test('tells an expired token apart from other refusals', async () => {
    await expect(
      checkRefreshToken(client, 't', answer(200, { refresh_token_expires_in: 60 })),
    ).resolves.toEqual({ valid: true, expiresInSeconds: 60 });
    await expect(
      checkRefreshToken(client, 't', answer(400, { error: 'invalid_grant' })),
    ).resolves.toEqual({ valid: false });
    await expect(
      checkRefreshToken(client, 't', answer(401, { error: 'invalid_client' })),
    ).rejects.toThrow(/invalid_client/);
  });
});

test('saveEnvValue changes only that variable', () => {
  const directory = mkdtempSync(join(tmpdir(), 'env-'));
  const file = join(directory, '.env');
  writeFileSync(file, "# note\nA='1 #x'\nTOKEN=old\nB=2\n");

  saveEnvValue('TOKEN', '1//new-$&', file);
  expect(readFileSync(file, 'utf8')).toBe("# note\nA='1 #x'\nTOKEN=1//new-$&\nB=2\n");
  saveEnvValue('C', '3', file);
  expect(readFileSync(file, 'utf8')).toContain('B=2\nC=3\n');

  rmSync(directory, { recursive: true, force: true });
});
