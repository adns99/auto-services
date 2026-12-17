import { expect, test } from '@playwright/test';
import { formatCedula, localPhone } from '@utils/costaRica';

test('formatCedula accepts any separators', () => {
  for (const id of ['123456789', '1-23456789', '1-2345-6789', '1 2345 6789']) {
    expect(formatCedula(id)).toBe('1-2345-6789');
  }
  expect(() => formatCedula('1-234')).toThrow(/9 digits/);
});

test('localPhone drops the +506 prefix', () => {
  for (const phone of ['88887777', '8888-7777', '50688887777', '+506 8888 7777']) {
    expect(localPhone(phone)).toBe('88887777');
  }
  expect(() => localPhone('1234')).toThrow(/8 digits/);
});
