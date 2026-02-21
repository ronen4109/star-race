import { io } from 'socket.io-client';
import { SOCKET_EVENTS } from '@star-race/shared';

const SERVER_URL = process.env.SERVER_URL || 'http://localhost:3001';

const waitEvent = (socket, event, timeout = 7000) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout:${event}`)), timeout);
    socket.once(event, (data) => {
      clearTimeout(timer);
      resolve(data);
    });
  });

const createClient = () => io(SERVER_URL, { transports: ['websocket'] });

async function main() {
  const hostId = 'smoke-reconnect-host';
  const p2Id = 'smoke-reconnect-p2';

  const host = createClient();
  const p2 = createClient();
  await Promise.all([waitEvent(host, 'connect'), waitEvent(p2, 'connect')]);

  host.emit(SOCKET_EVENTS.CLIENT.ROOM_CREATE, {
    playerId: hostId,
    name: 'מארח',
    characterId: 'noga',
  });
  const created = await waitEvent(host, SOCKET_EVENTS.SERVER.ROOM_CREATED);

  p2.emit(SOCKET_EVENTS.CLIENT.ROOM_JOIN, {
    roomCode: created.roomCode,
    playerId: p2Id,
    name: 'שחקן',
    characterId: 'ziv',
  });
  await waitEvent(p2, SOCKET_EVENTS.SERVER.ROOM_JOINED);

  host.emit(SOCKET_EVENTS.CLIENT.START_RACE, { roomCode: created.roomCode, playerId: hostId });
  await waitEvent(host, SOCKET_EVENTS.SERVER.RACE_START);

  const hostTap = setInterval(() => {
    host.emit(SOCKET_EVENTS.CLIENT.PLAYER_INPUT, {
      roomCode: created.roomCode,
      playerId: hostId,
      input: { type: 'tap', ts: Date.now() },
    });
  }, 120);

  const p2TapBeforeDrop = setInterval(() => {
    p2.emit(SOCKET_EVENTS.CLIENT.PLAYER_INPUT, {
      roomCode: created.roomCode,
      playerId: p2Id,
      input: { type: 'tap', ts: Date.now() },
    });
  }, 120);

  await new Promise((resolve) => setTimeout(resolve, 1000));
  clearInterval(p2TapBeforeDrop);
  p2.disconnect();

  const p2Re = createClient();
  await waitEvent(p2Re, 'connect');
  p2Re.emit(SOCKET_EVENTS.CLIENT.ROOM_JOIN, {
    roomCode: created.roomCode,
    playerId: p2Id,
    name: 'שחקן',
    characterId: 'ziv',
  });
  const rejoin = await waitEvent(p2Re, SOCKET_EVENTS.SERVER.ROOM_JOINED);
  if (rejoin.role !== 'PLAYER') {
    throw new Error('Reconnected player did not regain PLAYER role');
  }

  const p2TapAfterReconnect = setInterval(() => {
    p2Re.emit(SOCKET_EVENTS.CLIENT.PLAYER_INPUT, {
      roomCode: created.roomCode,
      playerId: p2Id,
      input: { type: 'tap', ts: Date.now() },
    });
  }, 120);

  const finish = await waitEvent(host, SOCKET_EVENTS.SERVER.RACE_FINISH, 25000);

  clearInterval(hostTap);
  clearInterval(p2TapAfterReconnect);

  const p2Result = finish.results.find((result) => result.id === p2Id);
  if (!p2Result) {
    throw new Error('Missing reconnected player in final results');
  }

  console.log('SMOKE_RECONNECT_OK', {
    roomCode: created.roomCode,
    p2Place: p2Result.place,
    p2FinishTime: p2Result.finishTime,
  });

  host.disconnect();
  p2Re.disconnect();
}

main().catch((error) => {
  console.error('SMOKE_RECONNECT_FAILED', error.message);
  process.exit(1);
});
