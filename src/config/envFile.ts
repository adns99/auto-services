import { existsSync, readFileSync, writeFileSync } from 'node:fs';

/** Sets one variable in an env file, leaving every other line as it was. */
export function saveEnvValue(name: string, value: string, file = '.env'): void {
  const text = existsSync(file) ? readFileSync(file, 'utf8') : '';
  const existing = new RegExp(`^${name}=.*$`, 'gm');
  const line = `${name}=${value}`;
  const next = existing.test(text)
    ? text.replace(existing, () => line)
    : `${text}${text === '' || text.endsWith('\n') ? '' : '\n'}${line}\n`;
  writeFileSync(file, next, { mode: 0o600 });
}
