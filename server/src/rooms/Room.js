import { CHARACTERS, MAX_PLAYERS, ROOM_PHASES, USER_ROLES } from '@star-race/shared';

const VALID_CHARACTER_IDS = new Set(CHARACTERS.map((char) => char.id));

export class Room {
  constructor(roomCode) {
    this.roomCode = roomCode;
    this.maxPlayers = MAX_PLAYERS;
    this.phase = ROOM_PHASES.LOBBY;
    this.players = new Map(); // key: playerId
    this.spectators = new Map(); // key: socketId
    this.hostPlayerId = null;
    this.nextJoinOrder = 1;
    this.race = null;
  }

  get hostSocketId() {
    const host = this.hostPlayerId ? this.players.get(this.hostPlayerId) : null;
    return host?.socketId || null;
  }

  getActivePlayersSorted() {
    return Array.from(this.players.values())
      .filter((player) => player.connected)
      .sort((a, b) => a.joinOrder - b.joinOrder);
  }

  getAllPlayersSorted() {
    return Array.from(this.players.values()).sort((a, b) => a.joinOrder - b.joinOrder);
  }

  isCharacterTaken(characterId, ignorePlayerId = null) {
    for (const player of this.players.values()) {
      if (player.playerId !== ignorePlayerId && player.characterId === characterId) {
        return true;
      }
    }
    return false;
  }

  addOrReconnectPlayer({ socketId, playerId, name, characterId }) {
    const normalizedName = (name || '').trim();
    if (!normalizedName) {
      return { ok: false, code: 'INVALID_NAME', messageHe: 'יש להזין שם שחקן' };
    }

    if (!playerId || typeof playerId !== 'string') {
      return { ok: false, code: 'INVALID_PLAYER_ID', messageHe: 'מזהה שחקן חסר או לא חוקי' };
    }

    const existing = this.players.get(playerId);
    if (existing) {
      if (existing.connected && existing.socketId !== socketId) {
        return { ok: false, code: 'PLAYER_ALREADY_CONNECTED', messageHe: 'השחקן כבר מחובר ממכשיר אחר' };
      }

      existing.connected = true;
      existing.socketId = socketId;
      existing.name = existing.name || normalizedName.slice(0, 24);

      return {
        ok: true,
        role: USER_ROLES.PLAYER,
        player: existing,
        reconnected: true,
      };
    }

    if (this.phase !== ROOM_PHASES.LOBBY) {
      return { ok: false, code: 'PLAYER_JOIN_CLOSED', messageHe: 'לא ניתן להצטרף כשחקן בשלב זה' };
    }

    if (!VALID_CHARACTER_IDS.has(characterId)) {
      return { ok: false, code: 'INVALID_CHARACTER', messageHe: 'דמות לא חוקית' };
    }

    if (this.players.size >= this.maxPlayers) {
      return { ok: false, code: 'ROOM_FULL', messageHe: 'החדר מלא (עד 3 שחקנים)' };
    }

    if (this.isCharacterTaken(characterId)) {
      return { ok: false, code: 'CHARACTER_TAKEN', messageHe: 'הדמות כבר תפוסה' };
    }

    const player = {
      id: playerId,
      playerId,
      socketId,
      name: normalizedName.slice(0, 24),
      characterId,
      ready: false,
      connected: true,
      joinOrder: this.nextJoinOrder++,
      role: USER_ROLES.PLAYER,
    };

    this.players.set(playerId, player);

    if (!this.hostPlayerId) {
      this.hostPlayerId = playerId;
    }

    return {
      ok: true,
      role: USER_ROLES.PLAYER,
      player,
      reconnected: false,
    };
  }

  addSpectator({ socketId, playerId, name }) {
    const normalizedName = (name || '').trim() || 'צופה';
    const spectator = {
      id: `spectator-${socketId}`,
      playerId: playerId || null,
      socketId,
      name: normalizedName.slice(0, 24),
      role: USER_ROLES.SPECTATOR,
      connected: true,
      joinedAt: Date.now(),
    };

    this.spectators.set(socketId, spectator);
    return spectator;
  }

  getPlayerBySocketId(socketId) {
    for (const player of this.players.values()) {
      if (player.socketId === socketId) {
        return player;
      }
    }
    return null;
  }

  setReady(playerId, ready) {
    const player = this.players.get(playerId);
    if (!player) {
      return { ok: false, code: 'NOT_IN_ROOM', messageHe: 'השחקן לא נמצא בחדר' };
    }

    player.ready = Boolean(ready);
    return { ok: true };
  }

  promoteHostIfNeeded() {
    const host = this.hostPlayerId ? this.players.get(this.hostPlayerId) : null;
    if (host?.connected) {
      return { changed: false, hostPlayerId: this.hostPlayerId };
    }

    const nextHost = this.getActivePlayersSorted()[0] || null;
    const previous = this.hostPlayerId;
    this.hostPlayerId = nextHost ? nextHost.playerId : null;

    return {
      changed: previous !== this.hostPlayerId,
      hostPlayerId: this.hostPlayerId,
      previousHostPlayerId: previous,
    };
  }

  removeSocket(socketId) {
    if (this.spectators.has(socketId)) {
      this.spectators.delete(socketId);
      return {
        ok: true,
        role: USER_ROLES.SPECTATOR,
        removed: true,
        hostChanged: false,
      };
    }

    const player = this.getPlayerBySocketId(socketId);
    if (!player) {
      return { ok: false, removed: false, hostChanged: false };
    }

    player.connected = false;
    player.socketId = null;
    player.ready = false;

    const hostChange = this.promoteHostIfNeeded();

    return {
      ok: true,
      role: USER_ROLES.PLAYER,
      removed: true,
      player,
      hostChanged: hostChange.changed,
      newHostPlayerId: hostChange.hostPlayerId,
    };
  }

  removePlayerPermanently(playerId) {
    const player = this.players.get(playerId);
    if (!player) {
      return { ok: false, hostChanged: false };
    }

    const wasHost = this.hostPlayerId === playerId;
    this.players.delete(playerId);

    if (wasHost) {
      const hostChange = this.promoteHostIfNeeded();
      return {
        ok: true,
        hostChanged: hostChange.changed,
        newHostPlayerId: hostChange.hostPlayerId,
      };
    }

    return { ok: true, hostChanged: false };
  }

  getPublicState() {
    const players = this.getAllPlayersSorted().map((player) => ({
      id: player.playerId,
      playerId: player.playerId,
      name: player.name,
      characterId: player.characterId,
      ready: player.ready,
      connected: player.connected,
      isHost: this.hostPlayerId === player.playerId,
      role: USER_ROLES.PLAYER,
    }));

    const spectators = Array.from(this.spectators.values()).map((spectator) => ({
      id: spectator.id,
      playerId: spectator.playerId,
      name: spectator.name,
      connected: spectator.connected,
      role: USER_ROLES.SPECTATOR,
    }));

    return {
      roomCode: this.roomCode,
      hostPlayerId: this.hostPlayerId,
      hostSocketId: this.hostSocketId,
      phase: this.phase,
      maxPlayers: this.maxPlayers,
      players,
      spectators,
      playerCount: players.length,
      spectatorCount: spectators.length,
    };
  }
}
