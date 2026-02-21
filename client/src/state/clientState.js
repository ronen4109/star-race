const PLAYER_ID_KEY = 'star-race-player-id';

function randomId() {
  return `p-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
}

function getOrCreatePlayerId() {
  try {
    const existing = window.localStorage.getItem(PLAYER_ID_KEY);
    if (existing) {
      return existing;
    }

    const created = randomId();
    window.localStorage.setItem(PLAYER_ID_KEY, created);
    return created;
  } catch {
    return randomId();
  }
}

export const clientState = {
  playerId: getOrCreatePlayerId(),
  role: 'PLAYER',
  playerName: '',
  selectedCharacterId: 'noga',
  roomCode: '',
  roomState: null,
  you: null,
  lastError: '',
  raceStart: null,
  raceTick: null,
  raceResults: null,
};

export function clearRoomState() {
  clientState.role = 'PLAYER';
  clientState.roomCode = '';
  clientState.roomState = null;
  clientState.you = null;
  clientState.raceStart = null;
  clientState.raceTick = null;
  clientState.raceResults = null;
}
