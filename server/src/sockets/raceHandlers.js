import { SOCKET_EVENTS } from '@star-race/shared';
import { emitRoomState } from './lobbyHandlers.js';

function emitError(socket, code, messageHe) {
  socket.emit(SOCKET_EVENTS.SERVER.ERROR, { code, messageHe });
}

function startRaceLoop(io, roomManager, room, raceStartPayload) {
  io.to(room.roomCode).emit(SOCKET_EVENTS.SERVER.RACE_START, raceStartPayload);
  emitRoomState(io, room);

  const delayMs = Math.max(0, raceStartPayload.startAt - Date.now());
  const startHandle = setTimeout(() => {
    const intervalMs = room.race?.tickIntervalMs || 50;
    const timerHandle = setInterval(() => {
      const tickResult = roomManager.tickRace(room.roomCode, Date.now());
      if (!tickResult?.ok) {
        clearInterval(timerHandle);
        const aborted = roomManager.abortRace(room.roomCode, 'RACE_STATE_INVALID');
        if (aborted) {
          io.to(aborted.room.roomCode).emit(SOCKET_EVENTS.SERVER.RACE_ABORT, aborted.payload);
          emitRoomState(io, aborted.room);
        }
        return;
      }

      io.to(room.roomCode).emit(SOCKET_EVENTS.SERVER.RACE_TICK, tickResult.tickPayload);

      if (tickResult.finished) {
        clearInterval(timerHandle);
        io.to(room.roomCode).emit(SOCKET_EVENTS.SERVER.RACE_FINISH, tickResult.finishPayload);
        emitRoomState(io, room);
      }
    }, intervalMs);

    roomManager.setRaceTimers(room.roomCode, null, timerHandle);
  }, delayMs);

  roomManager.setRaceTimers(room.roomCode, startHandle, null);
}

export function registerRaceHandlers(io, socket, roomManager) {
  socket.on(SOCKET_EVENTS.CLIENT.START_RACE, (payload = {}) => {
    const result = roomManager.startRace(payload.roomCode, socket.id, payload.playerId);
    if (!result.ok) {
      emitError(socket, result.code, result.messageHe);
      return;
    }

    startRaceLoop(io, roomManager, result.room, result.raceStartPayload);
  });

  socket.on(SOCKET_EVENTS.CLIENT.PLAYER_INPUT, (payload = {}) => {
    const result = roomManager.applyPlayerInput(
      socket.id,
      payload.roomCode,
      payload.playerId,
      payload.input
    );
    if (!result.ok) {
      emitError(socket, result.code, result.messageHe);
    }
  });

  socket.on(SOCKET_EVENTS.CLIENT.RETURN_TO_LOBBY, (payload = {}) => {
    const result = roomManager.returnToLobby(payload.roomCode, socket.id, payload.playerId);
    if (!result.ok) {
      emitError(socket, result.code, result.messageHe);
      return;
    }

    emitRoomState(io, result.room);
  });

  socket.on(SOCKET_EVENTS.CLIENT.REMATCH, (payload = {}) => {
    const result = roomManager.rematch(payload.roomCode, socket.id, payload.playerId);
    if (!result.ok) {
      emitError(socket, result.code, result.messageHe);
      return;
    }

    startRaceLoop(io, roomManager, result.room, result.raceStartPayload);
  });
}
