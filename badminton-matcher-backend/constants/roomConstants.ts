export const ROOM_ID_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_ID_LENGTH = 6;
export const ROOM_ID_PATTERN = /^[A-Z0-9]{4,12}$/i;
export const HOST_TOKEN_BYTES = 18;
export const MIN_HOST_TOKEN_LENGTH = 12;

export const ROOM_ERRORS = {
  MISSING_STATE: 'Missing state object',
  NOT_FOUND: 'ไม่พบห้องนี้ ห้องถูกปิดแล้ว หรือหมดอายุแล้ว (12 ชม.)',
  NOT_FOUND_CODE: 'ROOM_NOT_FOUND',
  FORBIDDEN: 'ไม่มีสิทธิ์แก้ไขหรือปิดห้องนี้',
  MAX_ROOMS_REACHED: (max: number) =>
    `ขณะนี้เปิดห้องเต็มจำนวนสูงสุดแล้ว (${max} ห้อง) กรุณารอห้องอื่นปิดหรือหมดอายุ`,
  RATE_LIMITED: (max: number) =>
    `คุณเปิดห้องบ่อยเกินไป (จำกัด ${max} ห้องต่อชั่วโมง) กรุณารอสักครู่`,
  MAX_VIEWERS_REACHED: (max: number) =>
    `ห้องนี้มีผู้ชมเต็มจำนวนสูงสุดแล้ว (${max} คน)`,
} as const;
