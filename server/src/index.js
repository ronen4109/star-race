import http from 'node:http';
import { Server } from 'socket.io';
import { APP_TITLE, NETWORK, SOCKET_EVENTS } from '@star-race/shared';
import { RoomManager } from './rooms/RoomManager.js';
import {
  emitHostChanged,
  emitRoomState,
  registerLobbyHandlers,
} from './sockets/lobbyHandlers.js';
import { registerRaceHandlers } from './sockets/raceHandlers.js';

const port = Number(process.env.PORT || NETWORK.SERVER_PORT || 3001);
const roomManager = new RoomManager();

const httpServer = http.createServer((req, res) => {
  const body = {
    status: 'ok',
    messageHe: `${APP_TITLE} - שרת פעיל`,
  };

  res.writeHead(200, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(JSON.stringify(body));
});

const io = new Server(httpServer, {
  cors: {
    origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
    methods: ['GET', 'POST'],
  },
});

io.on('connection', (socket) => {
  console.log(`חיבור חדש: ${socket.id}`);

  registerLobbyHandlers(io, socket, roomManager);
  registerRaceHandlers(io, socket, roomManager);

  socket.on('disconnect', (reason) => {
    console.log(`התנתקות: ${socket.id} (${reason})`);
    const left = roomManager.leaveRoom(socket.id);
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
});

httpServer.listen(port, () => {
  console.log(`${APP_TITLE} - שרת מאזין על פורט ${port}`);
});
