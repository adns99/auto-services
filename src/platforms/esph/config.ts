import { optionalEnv, requireEnv } from '@config/env';
import { formatCedula, localPhone } from '@utils/costaRica';

export const ESPH_BASE_URL = 'https://www.esph-sa.com';
export const ESPH_PAYMENT_PATH = '/tramites/pago-en-linea';
export const ESPH_LOGIN_PATH = `/user/login?destination=${ESPH_PAYMENT_PATH}`;
export const ESPH_RESULT_PATH = '/recaudacion/pago-online/respuesta';
export const PLACETOPAY_HOST = 'checkout.placetopay.com';
/** Narrow on purpose: ESPH also emails payment notices and replies with other numbers in them. */
export const ESPH_DEFAULT_CODE_QUERY = 'from:info@esph-sa.com subject:"Código de autenticación"';

/** BAC's card verification email for a purchase at ESPH. */
export const ESPH_DEFAULT_BANK_CODE_QUERY =
  'from:notificacionesotp_cri@baccredomatic.com subject:"Código Verificación de Compra" ESPH';

/**
 * "Código de Confirmación: 123456". gmail-getter garbles accents in the body ("ConfirmaciC3n"),
 * so any one to three characters stand in for the "ó".
 */
export const ESPH_BANK_CODE_PATTERN = /confirmaci\S{1,3}n\s*:\s*(\d{4,8})\b/i;

export interface EsphConfig {
  email: string;
  password: string;
  /** Cédula the contracts are looked up by, as "9-9999-9999". */
  userId: string;
  /** Phone for the PlaceToPay card form, 8 local digits without +506. */
  phone: string;
  codeEmailQuery: string;
  bankCodeEmailQuery: string;
  paymentMethod: string;
  cardAlias: string;
}

export function loadEsphConfig(): EsphConfig {
  return {
    email: requireEnv('ESPH_EMAIL'),
    password: requireEnv('ESPH_PASSWORD'),
    userId: formatCedula(requireEnv('ESPH_USER_ID')),
    phone: localPhone(requireEnv('CARD_PHONE_NUMBER')),
    codeEmailQuery: optionalEnv('ESPH_CODE_EMAIL_QUERY', ESPH_DEFAULT_CODE_QUERY),
    bankCodeEmailQuery: optionalEnv('ESPH_BANK_CODE_EMAIL_QUERY', ESPH_DEFAULT_BANK_CODE_QUERY),
    paymentMethod: optionalEnv('ESPH_PAYMENT_METHOD', 'credit-card'),
    cardAlias: optionalEnv('ESPH_CARD', 'MAIN'),
  };
}
