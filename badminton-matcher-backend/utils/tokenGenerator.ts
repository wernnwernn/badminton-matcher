import crypto from 'node:crypto';
import {
  HOST_TOKEN_BYTES,
  ROOM_ID_CHARS,
  ROOM_ID_LENGTH,
} from '../constants/roomConstants.ts';

export function generateRoomId(): string {
  let id = '';
  const bytes = crypto.randomBytes(ROOM_ID_LENGTH);
  for (let i = 0; i < ROOM_ID_LENGTH; i++) {
    id += ROOM_ID_CHARS[bytes[i] % ROOM_ID_CHARS.length];
  }
  return id;
}

export function generateHostToken(): string {
  return crypto.randomBytes(HOST_TOKEN_BYTES).toString('base64url');
}

export function isValidToken(provided: string | undefined, expected: string): boolean {
  if (!provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
