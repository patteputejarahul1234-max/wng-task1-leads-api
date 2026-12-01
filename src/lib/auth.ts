import { timingSafeEqual } from 'node:crypto';
import { getServerEnv } from './env';

export function isAuthorizedApiKey(providedKey: string | null): boolean {
  if (!providedKey) {
    return false;
  }

  const expectedKey = getServerEnv().LEADS_API_KEY;
  const providedBuf = Buffer.from(providedKey, 'utf8');
  const expectedBuf = Buffer.from(expectedKey, 'utf8');

  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }

  return timingSafeEqual(providedBuf, expectedBuf);
}