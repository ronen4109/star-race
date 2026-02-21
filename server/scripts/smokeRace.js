import { io } from 'socket.io-client';
import { SOCKET_EVENTS } from '@star-race/shared';

const SERVER_URL = process.env.SERVER_URL || 'http://localhost:3001';

const waitEvent = (socket, event, timeout = 5000) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout:${event}`)), timeout);
    socket.once(event, (data) => {
      clearTimeout(timer);
      resolve(data);
    });
  });

const createClient = () => io(SERVER_URL, { transports: ['websocket'] });

async function main() {
  const p1 = 'smoke-race-p1';
  const p2 = 'smoke-race-p2';
  const p3 = 'smoke-race-p3';

  const c1 = createClient();
  await waitEvent(c1, 'connect');
  c1.emit(SOCKET_EVENTS.CLIENT.ROOM_CREATE, {
    playerId: p1,
    name: 'אחד',
    characterId: 'noga',
  });
  const created = await waitEvent(c1, SOCKET_EVENTS.SERVER.ROOM_CREATED);

  const c2 = createClient();
  await waitEvent(c2, 'connect');
  c2.emit(SOCKET_EVENTS.CLIENT.ROOM_JOIN, {
    roomCode: created.roomCode,
    playerId: p2,
    name: 'שתיים',
    characterId: 'ziv',
  });
  await waitEvent(c2, SOCKET_EVENTS.SERVER.ROOM_JOINED);

  const c3 = createClient();
  await waitEvent(c3, 'connect');
  c3.emit(SOCKET_EVENTS.CLIENT.ROOM_JOIN, {
    roomCode: created.roomCode,
    playerId: p3,
    name: 'שלוש',
    characterId: 'yali',
  });
  await waitEvent(c3, SOCKET_EVENTS.SERVER.ROOM_JOINED);

  const ticks = [];
  c1.on(SOCKET_EVENTS.SERVER.RACE_TICK, (payload) => ticks.push(payload));

  c1.emit(SOCKET_EVENTS.CLIENT.START_RACE, { roomCode: created.roomCode, playerId: p1 });
  await waitEvent(c1, SOCKET_EVENTS.SERVER.RACE_START);

  const tapInterval = setInterval(() => {
    c1.emit(SOCKET_EVENTS.CLIENT.PLAYER_INPUT, {
      roomCode: created.roomCode,
      playerId: p1,
      input: { type: 'tap', ts: Date.now() },
    });
    c2.emit(SOCKET_EVENTS.CLIENT.PLAYER_INPUT, {
      roomCode: created.roomCode,
      playerId: p2,
      input: { type: 'tap', ts: Date.now() },
    });
    c3.emit(SOCKET_EVENTS.CLIENT.PLAYER_INPUT, {
      roomCode: created.roomCode,
      playerId: p3,
      input: { type: 'tap', ts: Date.now() },
    });
  }, 120);

  const finish = await waitEvent(c1, SOCKET_EVENTS.SERVER.RACE_FINISH, 20000);
  clearInterval(tapInterval);

  if (!Array.isArray(finish.results) || finish.results.length !== 3) {
    throw new Error('invalid results length');
  }

  const ids = new Set(finish.results.map((r) => r.id));
  if (ids.size !== 3) {
    throw new Error('duplicate ids in results');
  }

  if (ticks.length < 3) {
    throw new Error('not enough ticks');
  }

  console.log('SMOKE_RACE_OK', { roomCode: created.roomCode, ticks: ticks.length, results: 3 });

  c1.disconnect();
  c2.disconnect();
  c3.disconnect();
}

main().catch((error) => {
  console.error('SMOKE_RACE_FAILED', error.message);
  process.exit(1);
});
