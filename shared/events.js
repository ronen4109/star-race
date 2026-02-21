export const SOCKET_EVENTS = {
  CLIENT: {
    ROOM_CREATE: 'room:create',
    ROOM_JOIN: 'room:join',
    PLAYER_READY: 'player:ready',
    START_RACE: 'race:start',
    PLAYER_INPUT: 'player:input',
    RETURN_TO_LOBBY: 'results:return-lobby',
    REMATCH: 'results:rematch',
    ROOM_LEAVE: 'room:leave',
  },
  SERVER: {
    ROOM_CREATED: 'room:created',
    ROOM_JOINED: 'room:joined',
    ROLE_ASSIGNED: 'role:assigned',
    ROOM_UPDATE: 'room:update',
    HOST_CHANGED: 'host:changed',
    RACE_START: 'race:start',
    RACE_TICK: 'race:tick',
    RACE_FINISH: 'race:finish',
    RACE_ABORT: 'race:abort',
    ERROR: 'error:event',
  },
};

export const EVENT_PAYLOAD_SHAPES = {
  roomCreate: { name: 'string', characterId: 'noga|ziv|yali', playerId: 'string' },
  roomJoin: { roomCode: 'string', name: 'string', characterId: 'noga|ziv|yali', playerId: 'string' },
  playerReady: { ready: 'boolean', playerId: 'string' },
  startRace: { roomCode: 'string', playerId: 'string' },
  playerInput: {
    roomCode: 'string',
    playerId: 'string',
    input: { type: 'tap|boost|brake', pressed: 'boolean?', ts: 'number?' },
  },
  returnToLobby: { roomCode: 'string', playerId: 'string' },
  rematch: { roomCode: 'string', playerId: 'string' },
  roleAssigned: { roomCode: 'string', playerId: 'string', role: 'PLAYER|SPECTATOR' },
  hostChanged: { roomCode: 'string', hostPlayerId: 'string' },
  raceStart: {
    roomCode: 'string',
    startAt: 'number',
    trackId: 'string',
    seed: 'number',
    players: '[{id,name,character,lane}]',
  },
  raceTick: {
    roomCode: 'string',
    t: 'number',
    players: '[{id,progress,speed,finished}]',
  },
  raceFinish: {
    roomCode: 'string',
    results: '[{id,place,finishTime,name,character}]',
  },
  raceAbort: {
    roomCode: 'string',
    reason: 'string',
  },
  errorEvent: { code: 'string', messageHe: 'string' },
};
