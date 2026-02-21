import { SOCKET_EVENTS } from '@star-race/shared';
import { getSocket } from './socketClient.js';

export function createRoom(payload) {
  getSocket().emit(SOCKET_EVENTS.CLIENT.ROOM_CREATE, payload);
}

export function joinRoom(payload) {
  getSocket().emit(SOCKET_EVENTS.CLIENT.ROOM_JOIN, payload);
}

export function setReady(ready, playerId) {
  getSocket().emit(SOCKET_EVENTS.CLIENT.PLAYER_READY, {
    ready: Boolean(ready),
    playerId,
  });
}

export function leaveRoom() {
  getSocket().emit(SOCKET_EVENTS.CLIENT.ROOM_LEAVE, {});
}

export function subscribeLobbyEvents(handlers) {
  const socket = getSocket();

  const onRoomCreated = (payload) => handlers.onRoomCreated?.(payload);
  const onRoomJoined = (payload) => handlers.onRoomJoined?.(payload);
  const onRoleAssigned = (payload) => handlers.onRoleAssigned?.(payload);
  const onRoomUpdate = (payload) => handlers.onRoomUpdate?.(payload);
  const onHostChanged = (payload) => handlers.onHostChanged?.(payload);
  const onError = (payload) => handlers.onError?.(payload);

  socket.on(SOCKET_EVENTS.SERVER.ROOM_CREATED, onRoomCreated);
  socket.on(SOCKET_EVENTS.SERVER.ROOM_JOINED, onRoomJoined);
  socket.on(SOCKET_EVENTS.SERVER.ROLE_ASSIGNED, onRoleAssigned);
  socket.on(SOCKET_EVENTS.SERVER.ROOM_UPDATE, onRoomUpdate);
  socket.on(SOCKET_EVENTS.SERVER.HOST_CHANGED, onHostChanged);
  socket.on(SOCKET_EVENTS.SERVER.ERROR, onError);

  return () => {
    socket.off(SOCKET_EVENTS.SERVER.ROOM_CREATED, onRoomCreated);
    socket.off(SOCKET_EVENTS.SERVER.ROOM_JOINED, onRoomJoined);
    socket.off(SOCKET_EVENTS.SERVER.ROLE_ASSIGNED, onRoleAssigned);
    socket.off(SOCKET_EVENTS.SERVER.ROOM_UPDATE, onRoomUpdate);
    socket.off(SOCKET_EVENTS.SERVER.HOST_CHANGED, onHostChanged);
    socket.off(SOCKET_EVENTS.SERVER.ERROR, onError);
  };
}
