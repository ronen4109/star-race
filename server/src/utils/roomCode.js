import { ROOM_CODE_LENGTH } from '@star-race/shared';

const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode() {
  let result = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i += 1) {
    result += CHARS[Math.floor(Math.random() * CHARS.length)];
  }
  return result;
}
