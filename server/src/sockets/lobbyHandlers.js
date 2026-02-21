import { SOCKET_EVENTS } from '@star-race/shared';

function emitError(socket, code, messageHe) {
  socket.emit(SOCKET_EVENTS.SERVER.ERROR, { code, messageHe });
}

export function emitRoomState(io, room) {
  io.to(room.roomCode).emit(SOCKET_EVENTS.SERVER.ROOM_UPDATE, {
    roomState: room.getPublicState(),
  });
}

export function emitHostChanged(io, roomCode, hostPlayerId) {
  if (!roomCode) {
    return;
  }

  io.to(roomCode).emit(SOCKET_EVENTS.SERVER.HOST_CHANGED, {
    roomCode,
    hostPlayerId,
  });
}

function emitRoleAssigned(socket, roomCode, playerId, role) {
  socket.emit(SOCKET_EVENTS.SERVER.ROLE_ASSIGNED, {
    roomCode,
    playerId,
    role,
  });
}

function leaveExistingRoom(io, socket, roomManager) {
  const left = roomManager.leaveRoom(socket.id);
  if (left?.roomCode) {
    socket.leave(left.roomCode);
  }
  if (left?.aborted) {
    io.to(left.aborted.room.roomCode).emit(SOCKET_EVENTS.SERVER.RACE_ABORT, left.aborted.payload);
  }
  if (left?.hostChanged) {
    emitHostChanged(io, left.roomCode, left.newHostPlayerId);
  }
  if (left?.room) {
    emitRoomState(io, left.room);
  }
}

function validName(name) {
  return typeof name === 'string' && name.trim().length > 0;
}

function validPlayerId(playerId) {
  return typeof playerId === 'string' && playerId.trim().length > 0;
}

export function registerLobbyHandlers(io, socket, roomManager) {
  socket.on(SOCKET_EVENTS.CLIENT.ROOM_CREATE, (payload = {}) => {
    const { name, characterId, playerId } = payload;

    if (!validName(name)) {
      emitError(socket, 'INVALID_NAME', 'יש להזין שם שחקן תקין');
      return;
    }

    if (!validPlayerId(playerId)) {
      emitError(socket, 'INVALID_PLAYER_ID', 'מזהה שחקן לא תקין');
      return;
    }

    leaveExistingRoom(io, socket, roomManager);
    const result = roomManager.createRoom(socket.id, { playerId, name, characterId });
    if (!result.ok) {
      emitError(socket, result.code, result.messageHe);
      return;
    }

    socket.join(result.roomCode);

    const roomState = result.room.getPublicState();
    emitRoleAssigned(socket, result.roomCode, playerId, result.role);
    socket.emit(SOCKET_EVENTS.SERVER.ROOM_CREATED, {
      roomCode: result.roomCode,
      you: roomState.players.find((player) => player.playerId === playerId) || {
        playerId,
        role: result.role,
      },
      roomState,
      role: result.role,
      reconnected: false,
    });
  });

  socket.on(SOCKET_EVENTS.CLIENT.ROOM_JOIN, (payload = {}) => {
    const { roomCode, name, characterId, playerId } = payload;

    if (!validName(name)) {
      emitError(socket, 'INVALID_NAME', 'יש להזין שם שחקן תקין');
      return;
    }

    if (!validPlayerId(playerId)) {
      emitError(socket, 'INVALID_PLAYER_ID', 'מזהה שחקן לא תקין');
      return;
    }

    leaveExistingRoom(io, socket, roomManager);
    const result = roomManager.joinRoom(roomCode, socket.id, {
      playerId,
      name,
      characterId,
    });

    if (!result.ok) {
      emitError(socket, result.code, result.messageHe);
      return;
    }

    socket.join(result.roomCode);

    if (result.role === 'PLAYER' && result.reconnected && result.room.phase === 'RACE') {
      roomManager.reconnectPlayerInRace(result.room, playerId);
    }

    const roomState = result.room.getPublicState();
    emitRoleAssigned(socket, result.roomCode, playerId, result.role);
    socket.emit(SOCKET_EVENTS.SERVER.ROOM_JOINED, {
      roomCode: result.roomCode,
      you:
        roomState.players.find((player) => player.playerId === playerId) ||
        roomState.spectators.find((spectator) => spectator.playerId === playerId) || {
          playerId,
          role: result.role,
        },
      roomState,
      role: result.role,
      reconnected: result.reconnected,
    });

    emitRoomState(io, result.room);
  });

  socket.on(SOCKET_EVENTS.CLIENT.PLAYER_READY, (payload = {}) => {
    const result = roomManager.setReady(socket.id, Boolean(payload.ready), payload.playerId);
    if (!result.ok) {
      emitError(socket, result.code, result.messageHe);
      return;
    }

    const room = roomManager.getRoomBySocketId(socket.id);
    if (room) {
      emitRoomState(io, room);
    }
  });

  socket.on(SOCKET_EVENTS.CLIENT.ROOM_LEAVE, () => {
    const left = roomManager.leaveRoom(socket.id);
    if (left?.roomCode) {
      socket.leave(left.roomCode);
    }
    if (left?.aborted) {
      io.to(left.aborted.room.roomCode).emit(SOCKET_EVENTS.SERVER.RACE_ABORT, left.aborted.payload);
    }
    if (left?.hostChanged) {
      emitHostChanged(io, left.roomCode, left.newHostPlayerId);
    }
    if (left?.room) {
      emitRoomState(io, left.room);
    }
  });
}
