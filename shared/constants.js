export const APP_TITLE = 'מרוץ כוכבים';

export const CHARACTER_IDS = {
  NOGA: 'noga',
  ZIV: 'ziv',
  YALI: 'yali',
};

export const CHARACTERS = [
  { id: CHARACTER_IDS.NOGA, nameHe: 'נוגה', color: '#f59e0b' },
  { id: CHARACTER_IDS.ZIV, nameHe: 'זיו', color: '#22c55e' },
  { id: CHARACTER_IDS.YALI, nameHe: 'יהלי', color: '#60a5fa' },
];

export const USER_ROLES = {
  PLAYER: 'PLAYER',
  SPECTATOR: 'SPECTATOR',
};

export const ROOM_PHASES = {
  LOBBY: 'LOBBY',
  RACE: 'RACE',
  RESULTS: 'RESULTS',
};

export const MAX_PLAYERS = 3;
export const ROOM_CODE_LENGTH = 6;

export const RACE_DEFAULTS = {
  FINISH_PROGRESS: 100,
  TICK_RATE_HZ: 20,
  MAX_RACE_TIME_MS: 60_000,
  BASE_PROGRESS_PER_SEC: 12,
  TAP_BURST: 0.15,
  BOOST_BONUS: 0.7,
  BRAKE_PENALTY: 0.6,
  MIN_SPEED_MULTIPLIER: 0,
  MAX_SPEED_MULTIPLIER: 2.2,
  DISCONNECT_DNF_GRACE_MS: 5000,
};

export const NETWORK = {
  SERVER_PORT: 3001,
};
