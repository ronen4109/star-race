import { SOCKET_EVENTS } from '@star-race/shared';
import { getSocket } from './socketClient.js';

export function startRace(roomCode, playerId) {
  getSocket().emit(SOCKET_EVENTS.CLIENT.START_RACE, { roomCode, playerId });
}

export function sendPlayerInput(roomCode, playerId, input) {
  getSocket().emit(SOCKET_EVENTS.CLIENT.PLAYER_INPUT, {
    roomCode,
    playerId,
    input,
  });
}

export function returnToLobby(roomCode, playerId) {
  getSocket().emit(SOCKET_EVENTS.CLIENT.RETURN_TO_LOBBY, { roomCode, playerId });
}

export function rematch(roomCode, playerId) {
  getSocket().emit(SOCKET_EVENTS.CLIENT.REMATCH, { roomCode, playerId });
}

export function subscribeRaceEvents(handlers) {
  const socket = getSocket();

  const onRaceStart = (payload) => handlers.onRaceStart?.(payload);
  const onRaceTick = (payload) => handlers.onRaceTick?.(payload);
  const onRaceFinish = (payload) => handlers.onRaceFinish?.(payload);
  const onRaceAbort = (payload) => handlers.onRaceAbort?.(payload);
  const onError = (payload) => handlers.onError?.(payload);

  socket.on(SOCKET_EVENTS.SERVER.RACE_START, onRaceStart);
  socket.on(SOCKET_EVENTS.SERVER.RACE_TICK, onRaceTick);
  socket.on(SOCKET_EVENTS.SERVER.RACE_FINISH, onRaceFinish);
  socket.on(SOCKET_EVENTS.SERVER.RACE_ABORT, onRaceAbort);
  socket.on(SOCKET_EVENTS.SERVER.ERROR, onError);

  return () => {
    socket.off(SOCKET_EVENTS.SERVER.RACE_START, onRaceStart);
    socket.off(SOCKET_EVENTS.SERVER.RACE_TICK, onRaceTick);
    socket.off(SOCKET_EVENTS.SERVER.RACE_FINISH, onRaceFinish);
    socket.off(SOCKET_EVENTS.SERVER.RACE_ABORT, onRaceAbort);
    socket.off(SOCKET_EVENTS.SERVER.ERROR, onError);
  };
}
