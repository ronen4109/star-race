import { RACE_DEFAULTS, ROOM_PHASES, USER_ROLES } from '@star-race/shared';
import { Room } from './Room.js';
import { generateRoomCode } from '../utils/roomCode.js';

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function round2(value) {
  return Math.round(value * 100) / 100;
}

function sessionFor(roomCode, playerId, role) {
  return { roomCode, playerId, role };
}

export class RoomManager {
  constructor() {
    this.roomsByCode = new Map();
    this.socketSessions = new Map(); // socketId -> {roomCode, playerId, role}
  }

  createRoom(socketId, { playerId, name, characterId }) {
    this.leaveRoom(socketId);

    let roomCode = generateRoomCode();
    while (this.roomsByCode.has(roomCode)) {
      roomCode = generateRoomCode();
    }

    const room = new Room(roomCode);
    const add = room.addOrReconnectPlayer({ socketId, playerId, name, characterId });
    if (!add.ok) {
      return add;
    }

    this.roomsByCode.set(roomCode, room);
    this.socketSessions.set(socketId, sessionFor(roomCode, playerId, USER_ROLES.PLAYER));

    return {
      ok: true,
      room,
      roomCode,
      role: USER_ROLES.PLAYER,
      player: add.player,
      reconnected: false,
    };
  }

  joinRoom(roomCode, socketId, payload) {
    this.leaveRoom(socketId);

    const normalizedCode = (roomCode || '').trim().toUpperCase();
    const room = this.roomsByCode.get(normalizedCode);
    if (!room) {
      return { ok: false, code: 'ROOM_NOT_FOUND', messageHe: 'החדר לא נמצא' };
    }

    const { playerId, name, characterId } = payload;

    const reconnectAttempt = room.addOrReconnectPlayer({ socketId, playerId, name, characterId });
    if (reconnectAttempt.ok) {
      this.socketSessions.set(socketId, sessionFor(normalizedCode, playerId, USER_ROLES.PLAYER));
      return {
        ok: true,
        room,
        roomCode: normalizedCode,
        role: USER_ROLES.PLAYER,
        player: reconnectAttempt.player,
        reconnected: reconnectAttempt.reconnected,
      };
    }

    if (
      room.phase === ROOM_PHASES.RACE &&
      reconnectAttempt.code === 'PLAYER_JOIN_CLOSED'
    ) {
      const spectator = room.addSpectator({ socketId, playerId, name });
      this.socketSessions.set(socketId, sessionFor(normalizedCode, playerId || spectator.id, USER_ROLES.SPECTATOR));
      return {
        ok: true,
        room,
        roomCode: normalizedCode,
        role: USER_ROLES.SPECTATOR,
        spectator,
        reconnected: false,
      };
    }

    return reconnectAttempt;
  }

  getRoomByCode(roomCode) {
    return this.roomsByCode.get((roomCode || '').trim().toUpperCase()) || null;
  }

  getSession(socketId) {
    return this.socketSessions.get(socketId) || null;
  }

  getRoomBySocketId(socketId) {
    const session = this.getSession(socketId);
    if (!session) {
      return null;
    }
    return this.roomsByCode.get(session.roomCode) || null;
  }

  setReady(socketId, ready, playerId) {
    const session = this.getSession(socketId);
    if (!session) {
      return { ok: false, code: 'ROOM_NOT_FOUND', messageHe: 'לא נמצא חדר פעיל' };
    }

    if (session.role !== USER_ROLES.PLAYER) {
      return { ok: false, code: 'SPECTATOR_FORBIDDEN', messageHe: 'צופה לא יכול לשנות מצב מוכנות' };
    }

    if (session.playerId !== playerId) {
      return { ok: false, code: 'PLAYER_ID_MISMATCH', messageHe: 'מזהה שחקן לא תואם לחיבור' };
    }

    const room = this.getRoomByCode(session.roomCode);
    if (!room) {
      return { ok: false, code: 'ROOM_NOT_FOUND', messageHe: 'לא נמצא חדר פעיל' };
    }

    if (room.phase !== ROOM_PHASES.LOBBY) {
      return { ok: false, code: 'NOT_IN_LOBBY', messageHe: 'ניתן לשנות מוכנות רק בלובי' };
    }

    return room.setReady(session.playerId, ready);
  }

  _buildRace(room) {
    const now = Date.now();
    const startAt = now + 500;

    const players = room.getActivePlayersSorted();
    const playersState = new Map(); // key: playerId

    const racePlayers = players.map((player, index) => {
      playersState.set(player.playerId, {
        id: player.playerId,
        playerId: player.playerId,
        name: player.name,
        character: player.characterId,
        lane: index,
        progress: 0,
        speed: RACE_DEFAULTS.BASE_PROGRESS_PER_SEC,
        finished: false,
        finishTime: null,
        disconnected: false,
        dnfLocked: false,
        disconnectedAt: null,
        lastInput: {
          boost: false,
          brake: false,
          tapBurst: 0,
        },
      });

      return {
        id: player.playerId,
        name: player.name,
        character: player.characterId,
        lane: index,
      };
    });

    room.phase = ROOM_PHASES.RACE;
    room.race = {
      trackId: 'track-main',
      seed: Math.floor(Math.random() * 1_000_000),
      startAt,
      tickRateHz: RACE_DEFAULTS.TICK_RATE_HZ,
      tickIntervalMs: Math.floor(1000 / RACE_DEFAULTS.TICK_RATE_HZ),
      started: false,
      t0: startAt,
      lastTickAt: startAt,
      maxRaceTimeMs: RACE_DEFAULTS.MAX_RACE_TIME_MS,
      playersState,
      timerHandle: null,
      startHandle: null,
      results: null,
    };

    return {
      room,
      raceStartPayload: {
        roomCode: room.roomCode,
        startAt,
        trackId: room.race.trackId,
        seed: room.race.seed,
        players: racePlayers,
      },
    };
  }

  startRace(roomCode, socketId, playerId) {
    const session = this.getSession(socketId);
    const room = this.getRoomByCode(roomCode);
    if (!room || !session || session.roomCode !== room.roomCode) {
      return { ok: false, code: 'ROOM_NOT_FOUND', messageHe: 'החדר לא נמצא' };
    }

    if (session.role !== USER_ROLES.PLAYER) {
      return { ok: false, code: 'SPECTATOR_FORBIDDEN', messageHe: 'צופה לא יכול להתחיל מרוץ' };
    }

    if (session.playerId !== playerId) {
      return { ok: false, code: 'PLAYER_ID_MISMATCH', messageHe: 'מזהה שחקן לא תואם לחיבור' };
    }

    if (room.hostPlayerId !== session.playerId) {
      return { ok: false, code: 'NOT_HOST', messageHe: 'רק המארח יכול להתחיל מרוץ' };
    }

    if (room.phase !== ROOM_PHASES.LOBBY) {
      return { ok: false, code: 'RACE_ALREADY_ACTIVE', messageHe: 'מרוץ כבר פעיל או הסתיים' };
    }

    const activePlayers = room.getActivePlayersSorted();
    if (activePlayers.length < 1) {
      return { ok: false, code: 'NOT_ENOUGH_PLAYERS', messageHe: 'נדרש לפחות שחקן אחד מחובר' };
    }

    this.clearRaceSession(room);
    const built = this._buildRace(room);

    return {
      ok: true,
      room,
      raceStartPayload: built.raceStartPayload,
    };
  }

  returnToLobby(roomCode, socketId, playerId) {
    const session = this.getSession(socketId);
    const room = this.getRoomByCode(roomCode);
    if (!room || !session || session.roomCode !== room.roomCode) {
      return { ok: false, code: 'ROOM_NOT_FOUND', messageHe: 'החדר לא נמצא' };
    }

    if (session.playerId !== playerId) {
      return { ok: false, code: 'PLAYER_ID_MISMATCH', messageHe: 'מזהה שחקן לא תואם לחיבור' };
    }

    if (room.phase !== ROOM_PHASES.RESULTS) {
      return { ok: false, code: 'NOT_IN_RESULTS', messageHe: 'ניתן לחזור ללובי רק אחרי סיום מרוץ' };
    }

    this.clearRaceSession(room);
    room.phase = ROOM_PHASES.LOBBY;
    room.players.forEach((player) => {
      player.ready = false;
    });

    return { ok: true, room };
  }

  rematch(roomCode, socketId, playerId) {
    const session = this.getSession(socketId);
    const room = this.getRoomByCode(roomCode);
    if (!room || !session || session.roomCode !== room.roomCode) {
      return { ok: false, code: 'ROOM_NOT_FOUND', messageHe: 'החדר לא נמצא' };
    }

    if (session.role !== USER_ROLES.PLAYER) {
      return { ok: false, code: 'SPECTATOR_FORBIDDEN', messageHe: 'צופה לא יכול להתחיל משחק חוזר' };
    }

    if (session.playerId !== playerId) {
      return { ok: false, code: 'PLAYER_ID_MISMATCH', messageHe: 'מזהה שחקן לא תואם לחיבור' };
    }

    if (room.hostPlayerId !== session.playerId) {
      return { ok: false, code: 'NOT_HOST', messageHe: 'רק המארח יכול להתחיל משחק חוזר' };
    }

    if (room.phase !== ROOM_PHASES.RESULTS) {
      return { ok: false, code: 'NOT_IN_RESULTS', messageHe: 'ניתן להתחיל משחק חוזר רק אחרי סיום מרוץ' };
    }

    this.clearRaceSession(room);
    room.phase = ROOM_PHASES.LOBBY;
    return this.startRace(roomCode, socketId, playerId);
  }

  setRaceTimers(roomCode, startHandle, timerHandle) {
    const room = this.getRoomByCode(roomCode);
    if (!room?.race) {
      return;
    }
    room.race.startHandle = startHandle;
    room.race.timerHandle = timerHandle;
  }

  clearRaceTimers(room) {
    if (!room?.race) {
      return;
    }

    if (room.race.startHandle) {
      clearTimeout(room.race.startHandle);
      room.race.startHandle = null;
    }

    if (room.race.timerHandle) {
      clearInterval(room.race.timerHandle);
      room.race.timerHandle = null;
    }
  }

  clearRaceSession(room) {
    if (!room) {
      return;
    }
    this.clearRaceTimers(room);
    room.race = null;
  }

  applyPlayerInput(socketId, roomCode, playerId, input = {}) {
    const session = this.getSession(socketId);
    const room = this.getRoomByCode(roomCode);
    if (!room || !session || session.roomCode !== room.roomCode) {
      return { ok: false, code: 'ROOM_NOT_FOUND', messageHe: 'החדר לא נמצא' };
    }

    if (session.role !== USER_ROLES.PLAYER) {
      return { ok: false, code: 'SPECTATOR_FORBIDDEN', messageHe: 'צופה לא יכול לשלוח קלט' };
    }

    if (session.playerId !== playerId) {
      return { ok: false, code: 'PLAYER_ID_MISMATCH', messageHe: 'מזהה שחקן לא תואם לחיבור' };
    }

    if (room.phase !== ROOM_PHASES.RACE || !room.race) {
      return { ok: false, code: 'RACE_NOT_ACTIVE', messageHe: 'אין מרוץ פעיל כרגע' };
    }

    const state = room.race.playersState.get(session.playerId);
    if (!state || state.finished || state.dnfLocked || state.disconnected) {
      return { ok: true };
    }

    if (!input?.type) {
      return { ok: true };
    }

    if (input.type === 'tap') {
      state.lastInput.tapBurst = clamp(
        state.lastInput.tapBurst + RACE_DEFAULTS.TAP_BURST,
        0,
        RACE_DEFAULTS.TAP_BURST * 2
      );
    }

    if (input.type === 'boost') {
      state.lastInput.boost = Boolean(input.pressed);
    }

    if (input.type === 'brake') {
      state.lastInput.brake = Boolean(input.pressed);
    }

    return { ok: true };
  }

  reconnectPlayerInRace(room, playerId) {
    if (!room?.race) {
      return;
    }

    const state = room.race.playersState.get(playerId);
    if (!state || state.finished || state.dnfLocked) {
      return;
    }

    state.disconnected = false;
    state.disconnectedAt = null;
  }

  markPlayerDisconnected(socketId, room) {
    if (!room?.race) {
      return;
    }

    const session = this.getSession(socketId);
    if (!session || session.role !== USER_ROLES.PLAYER) {
      return;
    }

    const state = room.race.playersState.get(session.playerId);
    if (!state || state.finished || state.dnfLocked) {
      return;
    }

    state.disconnected = true;
    state.disconnectedAt = Date.now();
    state.speed = 0;
    state.lastInput.boost = false;
    state.lastInput.brake = false;
  }

  tickRace(roomCode, now = Date.now()) {
    const room = this.getRoomByCode(roomCode);
    if (!room || room.phase !== ROOM_PHASES.RACE || !room.race) {
      return { ok: false, reason: 'NO_ACTIVE_RACE' };
    }

    const race = room.race;
    if (!race.started) {
      race.started = true;
      race.lastTickAt = now;
    }

    const dt = clamp((now - race.lastTickAt) / 1000, 0, 0.25);
    race.lastTickAt = now;

    for (const state of race.playersState.values()) {
      if (state.finished) {
        continue;
      }

      if (state.disconnected) {
        if (
          state.disconnectedAt &&
          now - state.disconnectedAt >= RACE_DEFAULTS.DISCONNECT_DNF_GRACE_MS
        ) {
          state.finished = true;
          state.finishTime = null;
          state.dnfLocked = true;
        }
        continue;
      }

      let speedMultiplier = 1;
      if (state.lastInput.boost) {
        speedMultiplier += RACE_DEFAULTS.BOOST_BONUS;
      }
      if (state.lastInput.brake) {
        speedMultiplier -= RACE_DEFAULTS.BRAKE_PENALTY;
      }
      speedMultiplier = clamp(
        speedMultiplier,
        RACE_DEFAULTS.MIN_SPEED_MULTIPLIER,
        RACE_DEFAULTS.MAX_SPEED_MULTIPLIER
      );

      const speed = RACE_DEFAULTS.BASE_PROGRESS_PER_SEC * speedMultiplier;
      let deltaProgress = speed * dt;

      if (state.lastInput.tapBurst > 0) {
        deltaProgress += state.lastInput.tapBurst;
        state.lastInput.tapBurst = 0;
      }

      state.speed = speed;
      state.progress = clamp(state.progress + deltaProgress, 0, RACE_DEFAULTS.FINISH_PROGRESS);

      if (state.progress >= RACE_DEFAULTS.FINISH_PROGRESS) {
        state.finished = true;
        state.finishTime = now - race.t0;
      }
    }

    const playersTick = Array.from(race.playersState.values()).map((state) => ({
      id: state.playerId,
      progress: round2(state.progress),
      speed: round2(state.speed),
      finished: state.finished,
    }));

    const allFinished = Array.from(race.playersState.values()).every((state) => state.finished);
    const timedOut = now - race.t0 >= race.maxRaceTimeMs;

    if (!allFinished && !timedOut) {
      return {
        ok: true,
        room,
        finished: false,
        tickPayload: {
          roomCode: room.roomCode,
          t: now,
          players: playersTick,
        },
      };
    }

    const results = this.buildResults(room);
    race.results = results;
    room.phase = ROOM_PHASES.RESULTS;
    this.clearRaceTimers(room);

    return {
      ok: true,
      room,
      finished: true,
      tickPayload: {
        roomCode: room.roomCode,
        t: now,
        players: playersTick,
      },
      finishPayload: {
        roomCode: room.roomCode,
        results,
      },
    };
  }

  buildResults(room) {
    if (!room?.race) {
      return [];
    }

    const list = Array.from(room.race.playersState.values()).map((state) => ({
      id: state.playerId,
      name: state.name,
      character: state.character,
      finishTime: Number.isFinite(state.finishTime) ? state.finishTime : null,
      progress: state.progress,
    }));

    list.sort((a, b) => {
      const aFinished = Number.isFinite(a.finishTime);
      const bFinished = Number.isFinite(b.finishTime);
      if (aFinished && bFinished) {
        return a.finishTime - b.finishTime;
      }
      if (aFinished) {
        return -1;
      }
      if (bFinished) {
        return 1;
      }
      return b.progress - a.progress;
    });

    return list.map((item, index) => ({
      id: item.id,
      place: index + 1,
      finishTime: item.finishTime,
      name: item.name,
      character: item.character,
    }));
  }

  abortRace(roomCode, reason = 'ABORTED') {
    const room = this.getRoomByCode(roomCode);
    if (!room || !room.race || room.phase !== ROOM_PHASES.RACE) {
      return null;
    }

    this.clearRaceTimers(room);
    room.phase = ROOM_PHASES.RESULTS;

    return {
      room,
      payload: {
        roomCode: room.roomCode,
        reason,
      },
    };
  }

  leaveRoom(socketId) {
    const session = this.getSession(socketId);
    if (!session) {
      return null;
    }

    const room = this.getRoomByCode(session.roomCode);
    this.socketSessions.delete(socketId);

    if (!room) {
      return null;
    }

    if (session.role === USER_ROLES.PLAYER && room.phase === ROOM_PHASES.RACE) {
      this.markPlayerDisconnected(socketId, room);
    }

    const removed = room.removeSocket(socketId);

    const allPlayersDisconnected =
      room.phase === ROOM_PHASES.RACE &&
      room.getAllPlayersSorted().length > 0 &&
      room.getAllPlayersSorted().every((player) => !player.connected);

    let aborted = null;
    if (allPlayersDisconnected) {
      aborted = this.abortRace(room.roomCode, 'ALL_PLAYERS_DISCONNECTED');
    }

    const roomHasAnyone = room.getAllPlayersSorted().length > 0 || room.spectators.size > 0;
    if (!roomHasAnyone) {
      this.clearRaceSession(room);
      this.roomsByCode.delete(room.roomCode);
      return {
        roomCode: room.roomCode,
        room: null,
        deleted: true,
      };
    }

    return {
      roomCode: room.roomCode,
      room,
      deleted: false,
      hostChanged: Boolean(removed?.hostChanged),
      newHostPlayerId: removed?.newHostPlayerId || null,
      aborted,
    };
  }
}
